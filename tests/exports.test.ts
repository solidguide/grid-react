import { describe, expect, it } from "vitest"
import * as core from "@solidguide/grid"
import * as wrapper from "../src"

describe("exports", () => {
  it("re-exports every runtime export of @solidguide/grid", () => {
    const exported = wrapper as Record<string, unknown>
    for (const [name, value] of Object.entries(core)) {
      expect(exported[name], name).toBe(value)
    }
    expect(Object.keys(wrapper).sort()).toEqual([...Object.keys(core), "SolidGuideGrid", "reactCellRenderer", "reactHeader"].sort())
  })
})
