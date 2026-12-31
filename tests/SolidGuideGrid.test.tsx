import { Component, StrictMode, createRef, type ReactNode } from "react"
import { describe, expect, it, vi } from "vitest"
import type { ColumnDef } from "@solidguide/grid"
import { SolidGuideGrid, type SolidGuideGridRef } from "../src"
import { cell, gridRoot, header, makeOrders, render, unmount, type Order } from "./helpers"

const columns: ColumnDef<Order>[] = [
  { id: "customer", field: "customer", title: "Customer" },
  { id: "status", field: "status", title: "Status" },
  { id: "amount", field: "amount", title: "Amount" }
]

const base = { worker: "off", rowId: "id", rowHeight: 20, overscan: 2 } as const

const GRID_METHODS = [
  "setData",
  "updateData",
  "addRow",
  "addRows",
  "removeRow",
  "removeRows",
  "setSort",
  "setFilters",
  "refresh",
  "setTheme",
  "getState",
  "getSelectedRows",
  "getChangedRows",
  "on"
]

class Boundary extends Component<{ children: ReactNode; onError: (error: unknown) => void }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error: unknown) {
    this.props.onError(error)
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

describe("SolidGuideGrid lifecycle", () => {
  it("creates the grid in its container on mount and destroys it on unmount", async () => {
    await render(
      <SolidGuideGrid
        {...base}
        id="orders"
        containerClassName="orders-grid"
        style={{ height: 300 }}
        className="custom-grid"
        columns={columns}
        data={makeOrders(3)}
      />
    )

    const container = document.getElementById("orders") as HTMLElement
    expect(container.className).toBe("orders-grid")
    expect(container.style.height).toBe("300px")
    expect(container.firstElementChild).toBe(gridRoot())
    expect(gridRoot()?.classList.contains("custom-grid")).toBe(true)
    expect(cell(1, "customer").textContent).toBe("Customer 1")

    await unmount()
    expect(container.childElementCount).toBe(0)
    expect(gridRoot()).toBeNull()
  })

  it("leaves one grid and one ready event under StrictMode", async () => {
    const onReady = vi.fn()
    await render(
      <StrictMode>
        <SolidGuideGrid {...base} columns={columns} data={makeOrders(3)} onReady={onReady} />
      </StrictMode>
    )

    expect(document.querySelectorAll(".sg-grid")).toHaveLength(1)
    expect(onReady).toHaveBeenCalledTimes(1)
  })

  it("exposes every grid method except destroy through the ref, and null after unmount", async () => {
    const seen: Array<SolidGuideGridRef<Order> | null> = []
    const ref = (value: SolidGuideGridRef<Order> | null) => {
      seen.push(value)
    }
    await render(<SolidGuideGrid {...base} ref={ref} columns={columns} data={makeOrders(3)} />)

    const grid = seen.at(-1)
    if (!grid) {
      throw new Error("Expected the ref to be set")
    }
    expect(Object.keys(grid).sort()).toEqual([...GRID_METHODS].sort())
    expect("destroy" in grid).toBe(false)

    grid.addRows(makeOrders(2, 10))
    grid.addRow({ id: 20, customer: "New", status: "paid", amount: 1 })
    expect(grid.getState().rowCount).toBe(6)
    grid.removeRow(20)
    grid.removeRows([10, 11])
    expect(grid.getState().rowCount).toBe(3)

    grid.updateData([{ rowId: 1, changes: { amount: 5 } }])
    expect(grid.getChangedRows()).toEqual([expect.objectContaining({ rowId: 1, changes: { amount: 5 } })])

    grid.setSort([{ columnId: "amount", direction: "desc" }])
    grid.setFilters([{ columnId: "status", operator: "equals", value: "paid" }])
    grid.setTheme("dark")
    grid.refresh()
    expect(grid.getState()).toMatchObject({
      sort: [{ columnId: "amount", direction: "desc" }],
      filters: [{ columnId: "status", operator: "equals", value: "paid" }],
      theme: "dark"
    })
    expect(gridRoot()?.dataset.theme).toBe("dark")
    expect(grid.getSelectedRows().count).toBe(0)

    grid.setData(makeOrders(1))
    expect(grid.getState().rowCount).toBe(1)

    await unmount()
    expect(seen.at(-1)).toBeNull()
  })

  it("lets an error boundary catch invalid options", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    const onError = vi.fn()
    await render(
      <Boundary onError={onError}>
        <SolidGuideGrid {...base} columns={[]} data={makeOrders(1)} />
      </Boundary>
    )

    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ code: "COLUMNS_REQUIRED" }))
  })
})

describe("SolidGuideGrid props", () => {
  it("passes a new data array to setData without recreating the grid", async () => {
    await render(<SolidGuideGrid {...base} columns={columns} data={makeOrders(3)} />)
    const root = gridRoot()

    await render(<SolidGuideGrid {...base} columns={columns} data={makeOrders(5)} />)

    expect(gridRoot()).toBe(root)
    expect(cell(5, "customer").textContent).toBe("Customer 5")
  })

  it("applies theme, sort and filters in place and ignores values that didn't change", async () => {
    const data = makeOrders(4)
    const onSortChange = vi.fn()
    const onFilterChange = vi.fn()
    const view = (props: Partial<Parameters<typeof SolidGuideGrid<Order>>[0]>) => (
      <SolidGuideGrid {...base} columns={columns} data={data} onSortChange={onSortChange} onFilterChange={onFilterChange} {...props} />
    )

    await render(view({ theme: "light", sort: [{ columnId: "amount", direction: "asc" }] }))
    const root = gridRoot()

    await render(view({ theme: "dark", sort: [{ columnId: "amount", direction: "asc" }] }))
    expect(root?.dataset.theme).toBe("dark")
    expect(onSortChange).not.toHaveBeenCalled()

    await render(
      view({
        theme: "dark",
        sort: [{ columnId: "amount", direction: "desc" }],
        filters: [{ columnId: "status", operator: "equals", value: "paid" }]
      })
    )
    expect(onSortChange).toHaveBeenCalledTimes(1)
    expect(onSortChange).toHaveBeenCalledWith(expect.objectContaining({ sort: [{ columnId: "amount", direction: "desc" }] }))
    expect(onFilterChange).toHaveBeenCalledTimes(1)
    expect(onFilterChange).toHaveBeenCalledWith(
      expect.objectContaining({ filters: [{ columnId: "status", operator: "equals", value: "paid" }] })
    )
    expect(gridRoot()).toBe(root)
  })

  it("keeps a sort the user picked when the parent re-renders with the same sort prop", async () => {
    const data = makeOrders(4)
    const ref = createRef<SolidGuideGridRef<Order>>()
    const view = () => (
      <SolidGuideGrid {...base} ref={ref} columns={columns} data={data} sort={[{ columnId: "amount", direction: "asc" }]} />
    )
    await render(view())

    ref.current?.setSort([{ columnId: "customer", direction: "desc" }])
    await render(view())

    expect(ref.current?.getState().sort).toEqual([{ columnId: "customer", direction: "desc" }])
  })

  it("recreates the grid for new columns and keeps data, sort, filters and theme", async () => {
    const data = makeOrders(4)
    const ref = createRef<SolidGuideGridRef<Order>>()
    await render(<SolidGuideGrid {...base} ref={ref} columns={columns} data={data} />)
    ref.current?.setSort([{ columnId: "amount", direction: "desc" }])
    ref.current?.setFilters([{ columnId: "status", operator: "equals", value: "paid" }])
    ref.current?.setTheme("dark")
    const root = gridRoot()

    await render(<SolidGuideGrid {...base} ref={ref} columns={[...columns, { id: "id", field: "id", title: "Id" }]} data={data} />)

    expect(gridRoot()).not.toBe(root)
    expect(document.querySelectorAll(".sg-grid")).toHaveLength(1)
    expect(header("id").textContent).toContain("Id")
    expect(ref.current?.getState()).toMatchObject({
      rowCount: 4,
      sort: [{ columnId: "amount", direction: "desc" }],
      filters: [{ columnId: "status", operator: "equals", value: "paid" }],
      theme: "dark"
    })
  })

  it("drops carried sort and filters that no longer fit the new options", async () => {
    const data = makeOrders(4)
    const ref = createRef<SolidGuideGridRef<Order>>()
    await render(<SolidGuideGrid {...base} ref={ref} multiSort columns={columns} data={data} />)
    ref.current?.setSort([
      { columnId: "amount", direction: "desc" },
      { columnId: "customer", direction: "asc" }
    ])
    ref.current?.setFilters([{ columnId: "status", operator: "equals", value: "paid" }])

    await render(<SolidGuideGrid {...base} ref={ref} columns={columns.filter((column) => column.id !== "status")} data={data} />)

    expect(ref.current?.getState()).toMatchObject({ sort: [{ columnId: "amount", direction: "desc" }], filters: [] })
  })

  it("doesn't recreate the grid for inline option literals with the same content", async () => {
    const data = makeOrders(3)
    const view = () => (
      <SolidGuideGrid
        {...base}
        columns={[{ id: "customer", field: "customer", title: "Customer", width: 120 }]}
        selection={{ copyHeaders: true }}
        a11y={{ ariaLabel: "Orders" }}
        data={data}
      />
    )
    await render(view())
    const root = gridRoot()

    await render(view())

    expect(gridRoot()).toBe(root)
  })

  it("warns once in development when only new function identities recreate the grid", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    const data = makeOrders(3)
    const view = (title: string) => (
      <SolidGuideGrid {...base} columns={[{ id: "amount", field: "amount", title, valueFormatter: ({ value }) => `$${String(value)}` }]} data={data} />
    )

    await render(view("Amount"))
    await render(view("Total"))
    expect(warn).not.toHaveBeenCalled()

    const root = gridRoot()
    await render(view("Total"))
    await render(view("Total"))

    expect(gridRoot()).not.toBe(root)
    expect(warn).toHaveBeenCalledTimes(1)
    expect(warn).toHaveBeenCalledWith("[sg-grid-react] GRID_RECREATED_BY_NEW_FUNCTIONS", { options: ["columns"] })
  })
})

describe("SolidGuideGrid events", () => {
  it("passes each grid event to its on* prop", async () => {
    const ref = createRef<SolidGuideGridRef<Order>>()
    const handlers = {
      onReady: vi.fn(),
      onSelectionChange: vi.fn(),
      onSortChange: vi.fn(),
      onFilterChange: vi.fn(),
      onChange: vi.fn(),
      onError: vi.fn()
    }
    const broken: ColumnDef<Order> = {
      id: "broken",
      field: "customer",
      cellRenderer: {
        mount: () => {
          throw new Error("boom")
        }
      }
    }
    await render(<SolidGuideGrid {...base} ref={ref} columns={[...columns, broken]} data={makeOrders(3)} {...handlers} />)

    expect(handlers.onReady).toHaveBeenCalledWith(expect.objectContaining({ state: expect.objectContaining({ rowCount: 3 }) }))
    expect(handlers.onError).toHaveBeenCalledWith(expect.objectContaining({ code: "CELL_RENDERER_ERROR", details: { columnId: "broken" } }))

    cell(1, "customer").dispatchEvent(new MouseEvent("click", { bubbles: true }))
    expect(handlers.onSelectionChange).toHaveBeenCalledWith(
      expect.objectContaining({ activeCell: { rowId: 1, columnId: "customer" } })
    )

    ref.current?.setSort([{ columnId: "amount", direction: "asc" }])
    ref.current?.setFilters([{ columnId: "status", operator: "equals", value: "paid" }])
    ref.current?.updateData([{ rowId: 1, changes: { amount: 5 } }])
    expect(handlers.onSortChange).toHaveBeenCalledWith(expect.objectContaining({ sort: [{ columnId: "amount", direction: "asc" }] }))
    expect(handlers.onFilterChange).toHaveBeenCalledWith(
      expect.objectContaining({ filters: [{ columnId: "status", operator: "equals", value: "paid" }] })
    )
    expect(handlers.onChange).toHaveBeenCalledWith(expect.objectContaining({ rowId: 1, type: "updateData" }))
  })

  it("calls the latest handler without recreating the grid", async () => {
    const data = makeOrders(3)
    const ref = createRef<SolidGuideGridRef<Order>>()
    const first = vi.fn()
    const second = vi.fn()
    await render(<SolidGuideGrid {...base} ref={ref} columns={columns} data={data} onSortChange={first} />)
    const root = gridRoot()

    await render(<SolidGuideGrid {...base} ref={ref} columns={columns} data={data} onSortChange={second} />)
    ref.current?.setSort([{ columnId: "amount", direction: "asc" }])

    expect(gridRoot()).toBe(root)
    expect(first).not.toHaveBeenCalled()
    expect(second).toHaveBeenCalledTimes(1)
  })

  it("keeps ref.on subscriptions when the grid is recreated", async () => {
    const data = makeOrders(3)
    const ref = createRef<SolidGuideGridRef<Order>>()
    const listener = vi.fn()
    await render(<SolidGuideGrid {...base} ref={ref} columns={columns} data={data} />)
    const off = ref.current?.on("sortChange", listener)

    await render(<SolidGuideGrid {...base} ref={ref} columns={columns.slice(1)} data={data} />)
    ref.current?.setSort([{ columnId: "amount", direction: "asc" }])
    expect(listener).toHaveBeenCalledTimes(1)

    off?.()
    ref.current?.setSort([])
    expect(listener).toHaveBeenCalledTimes(1)
  })
})
