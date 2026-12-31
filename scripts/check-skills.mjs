import { readdir, readFile, stat } from "node:fs/promises"
import path from "node:path"
import process from "node:process"
import ts from "typescript"

const packageRoot = process.cwd()
const pkg = JSON.parse(await readFile(path.join(packageRoot, "package.json"), "utf8"))
const skillsRoot = path.join(packageRoot, "skills")
const problems = []
const report = (file, message) => problems.push(`${path.relative(packageRoot, file)}: ${message}`)

const ALLOWED_KEYS = new Set(["name", "description", "license", "compatibility", "metadata", "allowed-tools"])
const CHECKED_LANGS = new Set(["ts", "typescript", "tsx", "js", "javascript", "jsx"])
const MAX_LINES = 500

const exists = async (file) => stat(file).then(() => true, () => false)

const listFiles = async (dir) => {
  const entries = await readdir(dir, { withFileTypes: true })
  const nested = await Promise.all(
    entries.map((entry) => (entry.isDirectory() ? listFiles(path.join(dir, entry.name)) : [path.join(dir, entry.name)]))
  )
  return nested.flat()
}

const unquote = (value) => {
  const trimmed = value.trim()
  return /^(["']).*\1$/.test(trimmed) ? trimmed.slice(1, -1) : trimmed
}

const parseFrontmatter = (file, text) => {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(text)
  if (!match) {
    report(file, "missing YAML frontmatter")
    return null
  }
  const data = {}
  let mapKey = null
  for (const line of match[1].split(/\r?\n/)) {
    if (!line.trim()) continue
    const nested = /^\s+([\w-]+):\s*(.*)$/.exec(line)
    if (nested && mapKey) {
      data[mapKey][nested[1]] = unquote(nested[2])
      continue
    }
    const top = /^([\w-]+):\s*(.*)$/.exec(line)
    if (!top) {
      report(file, `unsupported frontmatter line: ${line}`)
      continue
    }
    mapKey = top[2].trim() ? null : top[1]
    data[top[1]] = mapKey ? {} : unquote(top[2])
  }
  return data
}

const readFences = (text) => {
  const fences = []
  const lines = text.split("\n")
  let open = null
  lines.forEach((line, index) => {
    if (!open) {
      const start = /^\s*(`{3,}|~{3,})\s*(.*)$/.exec(line)
      if (start) open = { marker: start[1], info: start[2].trim().split(/\s+/).filter(Boolean), line: index + 1, body: [] }
      return
    }
    if (new RegExp(`^\\s*${open.marker[0]}{${open.marker.length},}\\s*$`).test(line)) {
      fences.push({ lang: (open.info[0] ?? "").toLowerCase(), flags: open.info.slice(1), line: open.line, code: open.body.join("\n") })
      open = null
      return
    }
    open.body.push(line)
  })
  return fences
}

const readLinks = (text) => {
  const links = []
  let inFence = false
  for (const line of text.split("\n")) {
    if (/^\s*(```|~~~)/.test(line)) {
      inFence = !inFence
      continue
    }
    if (inFence) continue
    for (const match of line.replace(/`[^`]*`/g, "").matchAll(/\]\(([^)\s]+)\)/g)) links.push(match[1])
  }
  return links
}

const isExternal = (href) => /^(https?:|mailto:|tel:|#)/.test(href)
const examples = []

const checkMarkdownFile = async (file, skillDir) => {
  const text = await readFile(file, "utf8")
  if (text.split("\n").length > MAX_LINES) report(file, `has more than ${MAX_LINES} lines`)
  for (const href of readLinks(text)) {
    if (isExternal(href)) continue
    const target = path.resolve(path.dirname(file), href.split("#")[0])
    if (!target.startsWith(skillDir + path.sep)) report(file, `link leaves the skill folder: ${href}`)
    else if (!(await exists(target))) report(file, `link target not found: ${href}`)
  }
  for (const fence of readFences(text)) {
    if (!CHECKED_LANGS.has(fence.lang) || fence.flags.includes("no-check")) continue
    examples.push({ file, ...fence, expectError: fence.flags.includes("expect-error") })
  }
  return text
}

const checkSkill = async (skillDir) => {
  const name = path.basename(skillDir)
  const skillFile = path.join(skillDir, "SKILL.md")
  if (!(await exists(skillFile))) {
    report(skillDir, "missing SKILL.md")
    return
  }
  const text = await checkMarkdownFile(skillFile, skillDir)
  const data = parseFrontmatter(skillFile, text)
  if (data) {
    for (const key of Object.keys(data)) {
      if (!ALLOWED_KEYS.has(key)) report(skillFile, `unsupported frontmatter key "${key}"`)
    }
    if (data.name !== name) report(skillFile, `name "${data.name ?? ""}" must match the folder name "${name}"`)
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name) || name.length > 64) {
      report(skillFile, "folder name must use lowercase letters, numbers and single hyphens, 64 characters at most")
    }
    const description = typeof data.description === "string" ? data.description : ""
    if (!description.startsWith("Use when")) report(skillFile, 'description must start with "Use when"')
    if (description.length > 1024) report(skillFile, "description is longer than 1024 characters")
    if (!description.includes("@solidguide/grid")) report(skillFile, "description must name @solidguide/grid")
    if (!/^## API discovery$/m.test(text)) report(skillFile, 'missing an "## API discovery" section pointing at the installed declarations')
    if (data.metadata !== undefined && (typeof data.metadata !== "object" || Object.values(data.metadata).some((value) => typeof value !== "string"))) {
      report(skillFile, "metadata must be a map of strings")
    }
  }

  const referencesDir = path.join(skillDir, "references")
  if (await exists(referencesDir)) {
    const linked = new Set(readLinks(text).filter((href) => !isExternal(href)).map((href) => path.resolve(skillDir, href.split("#")[0])))
    for (const file of (await listFiles(referencesDir)).filter((entry) => entry.endsWith(".md"))) {
      const referenceText = await checkMarkdownFile(file, skillDir)
      if (referenceText.startsWith("---")) report(file, "reference files must not have frontmatter")
      if (!linked.has(file)) report(file, "is not linked directly from SKILL.md")
    }
  }
}

const checkPackaging = async () => {
  const packageFile = path.join(packageRoot, "package.json")
  if (!pkg.files?.includes("skills")) report(packageFile, '"files" must include "skills"')
  if (!pkg.keywords?.includes("tanstack-intent")) report(packageFile, '"keywords" must include "tanstack-intent"')
}

const typecheckExamples = () => {
  if (examples.length === 0) return
  const virtualRoot = path.join(packageRoot, ".skill-examples")
  const virtualFiles = new Map()
  virtualFiles.set(path.join(virtualRoot, "globals.d.ts"), 'declare module "*.css"\n')
  examples.forEach((example, index) => {
    const extension = { typescript: "ts", javascript: "js" }[example.lang] ?? example.lang
    const fileName = path.join(virtualRoot, `${path.basename(path.dirname(example.file))}-${index}.${extension}`)
    example.virtualFile = fileName
    virtualFiles.set(fileName, `${example.code}\nexport {}\n`)
  })

  const options = {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    lib: ["lib.es2022.d.ts", "lib.dom.d.ts", "lib.dom.iterable.d.ts"],
    strict: true,
    noEmit: true,
    skipLibCheck: true,
    allowJs: true,
    checkJs: true,
    jsx: pkg.peerDependencies?.react ? ts.JsxEmit.ReactJSX : ts.JsxEmit.Preserve,
    types: ["vite/client"],
    baseUrl: packageRoot,
    paths: { [pkg.name]: ["./src/index.ts"] }
  }
  const host = ts.createCompilerHost(options)
  const { fileExists, readFile: hostReadFile, getSourceFile } = host
  host.fileExists = (file) => virtualFiles.has(path.resolve(file)) || fileExists(file)
  host.readFile = (file) => virtualFiles.get(path.resolve(file)) ?? hostReadFile(file)
  host.getSourceFile = (file, languageVersion, onError, shouldCreate) => {
    const source = virtualFiles.get(path.resolve(file))
    return source === undefined
      ? getSourceFile(file, languageVersion, onError, shouldCreate)
      : ts.createSourceFile(file, source, languageVersion, true)
  }

  const program = ts.createProgram([...virtualFiles.keys()], options, host)
  for (const diagnostic of program.getGlobalDiagnostics()) {
    problems.push(`TypeScript: ${ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n")}`)
  }
  for (const example of examples) {
    const diagnostics = ts.getPreEmitDiagnostics(program, program.getSourceFile(example.virtualFile))
    if (example.expectError && diagnostics.length === 0) {
      report(example.file, `line ${example.line}: "expect-error" example compiles without errors`)
    }
    if (example.expectError && process.argv.includes("--verbose")) {
      for (const diagnostic of diagnostics) {
        console.log(`${path.relative(packageRoot, example.file)}:${example.line} expected TS${diagnostic.code} ${ts.flattenDiagnosticMessageText(diagnostic.messageText, " ")}`)
      }
    }
    if (!example.expectError) {
      for (const diagnostic of diagnostics) {
        const line = diagnostic.file ? diagnostic.file.getLineAndCharacterOfPosition(diagnostic.start ?? 0).line : 0
        report(example.file, `line ${example.line + 1 + line}: TS${diagnostic.code} ${ts.flattenDiagnosticMessageText(diagnostic.messageText, " ")}`)
      }
    }
  }
}

if (!(await exists(skillsRoot))) {
  console.error(`No skills directory found at ${skillsRoot}.`)
  process.exit(1)
}

const skillDirs = (await readdir(skillsRoot, { withFileTypes: true }))
  .filter((entry) => entry.isDirectory())
  .map((entry) => path.join(skillsRoot, entry.name))

for (const skillDir of skillDirs) await checkSkill(skillDir)
await checkPackaging()
typecheckExamples()

if (problems.length > 0) {
  console.error(`Skill check failed with ${problems.length} problem(s):\n${problems.map((problem) => `- ${problem}`).join("\n")}`)
  process.exit(1)
}
console.log(`Checked ${skillDirs.length} skills and ${examples.length} code examples.`)