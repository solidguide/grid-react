// Checks what `npm publish` would ship: only dist, skills, README, LICENSE and package.json, and no copy of the grid's code.
import { execFileSync } from "node:child_process"
import { readFile } from "node:fs/promises"
import path from "node:path"
import process from "node:process"

const packageRoot = process.cwd()
const result = JSON.parse(execFileSync("npm", ["pack", "--dry-run", "--json"], { cwd: packageRoot, encoding: "utf8" }))
// npm 10 returns an array, npm 12 an object keyed by package name.
const pack = Array.isArray(result) ? result[0] : Object.values(result)[0]
const files = pack.files.map((file) => file.path)
const problems = []

const allowed = (file) => /^(dist|skills)\//.test(file) || ["README.md", "LICENSE", "package.json"].includes(file)
for (const file of files.filter((entry) => !allowed(entry))) {
  problems.push(`unexpected file in the package: ${file}`)
}
for (const required of ["dist/index.js", "dist/index.cjs", "dist/index.d.ts", "LICENSE", "README.md", "skills/react-grid/SKILL.md"]) {
  if (!files.includes(required)) {
    problems.push(`missing from the package: ${required}`)
  }
}

for (const file of files.filter((entry) => /^dist\/.*\.(c?js)$/.test(entry))) {
  const code = await readFile(path.join(packageRoot, file), "utf8")
  if (!code.startsWith('"use client";')) {
    problems.push(`${file} must start with "use client"`)
  }
  // Markers from the grid's own source: finding one means the grid was bundled instead of imported.
  if (/sg-grid__body-viewport|__renderHeaderCell|class Grid\b/.test(code)) {
    problems.push(`${file} contains @solidguide/grid code; it must stay an external import`)
  }
}

if (problems.length > 0) {
  console.error(`Pack check failed:\n${problems.map((problem) => `- ${problem}`).join("\n")}`)
  process.exit(1)
}
console.log(`Verified ${files.length} files in the npm package.`)
