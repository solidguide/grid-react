import { createContext, createRef, useContext, useEffect, useId } from "react"
import { describe, expect, it } from "vitest"
import type { CellRenderContext, ColumnDef, HeaderRenderContext } from "@solidguide/grid"
import { reactCellRenderer, reactHeader, SolidGuideGrid, type SolidGuideGridRef } from "../src"
import { cell, flush, header, makeOrders, render, scrollTo, unmount, type Order } from "./helpers"

const base = { worker: "off", rowId: "id", rowHeight: 20, overscan: 2 } as const

const liveViews = () => document.querySelectorAll(".sg-grid__cell-content").length

function lifecycleCounter() {
  const counts = { mount: 0, unmount: 0 }
  const useCounted = () =>
    useEffect(() => {
      counts.mount += 1
      return () => {
        counts.unmount += 1
      }
    }, [])
  return { counts, useCounted }
}

describe("reactCellRenderer", () => {
  it("renders the component with the cell context as props", async () => {
    const seen: CellRenderContext<Order>[] = []
    function Status(props: CellRenderContext<Order>) {
      seen.push(props)
      return <b className="status">{props.text}</b>
    }
    const columns: ColumnDef<Order>[] = [
      { id: "status", field: "status", title: "Status", valueFormatter: ({ value }) => String(value).toUpperCase(), cellRenderer: reactCellRenderer(Status) }
    ]

    await render(<SolidGuideGrid {...base} columns={columns} data={makeOrders(2)} />)

    expect(cell(1, "status").querySelector(".status")?.textContent).toBe("PAID")
    expect(seen).toContainEqual(
      expect.objectContaining({
        rowId: 1,
        rowIndex: 0,
        value: "paid",
        text: "PAID",
        row: expect.objectContaining({ id: 1 }),
        column: expect.objectContaining({ id: "status" })
      })
    )
  })

  it("updates mounted components while scrolling instead of remounting them", async () => {
    const { counts, useCounted } = lifecycleCounter()
    function Amount({ value }: CellRenderContext<Order>) {
      useCounted()
      return <span className="amount">{String(value)}</span>
    }
    const columns: ColumnDef<Order>[] = [
      { id: "customer", field: "customer" },
      { id: "amount", field: "amount", cellRenderer: reactCellRenderer(Amount) }
    ]
    await render(<SolidGuideGrid {...base} columns={columns} data={makeOrders(200)} />)
    const mounted = counts.mount
    const pooledCell = cell(1, "amount")

    await flush(() => scrollTo(1020))

    const rowId = Number(pooledCell.id.split("-")[3])
    expect(rowId).toBeGreaterThan(1)
    expect(pooledCell.querySelector(".amount")?.textContent).toBe(String(rowId * 10))
    expect(counts).toEqual({ mount: mounted, unmount: 0 })
  })

  it("renders scrolled cells in a microtask, before the browser can paint", async () => {
    function Amount({ value }: CellRenderContext<Order>) {
      return <span className="amount">{String(value)}</span>
    }
    const columns: ColumnDef<Order>[] = [{ id: "amount", field: "amount", cellRenderer: reactCellRenderer(Amount) }]
    await render(<SolidGuideGrid {...base} columns={columns} data={makeOrders(200)} />)
    const pooledCell = cell(1, "amount")
    const actEnvironment = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }

    actEnvironment.IS_REACT_ACT_ENVIRONMENT = false
    try {
      scrollTo(1020)
      await Promise.resolve()
    } finally {
      actEnvironment.IS_REACT_ACT_ENVIRONMENT = true
    }

    const rowId = Number(pooledCell.id.split("-")[3])
    expect(rowId).toBeGreaterThan(1)
    expect(pooledCell.querySelector(".amount")?.textContent).toBe(String(rowId * 10))
  })

  it("unmounts the roots of cells the grid discards", async () => {
    const { counts, useCounted } = lifecycleCounter()
    function Status({ text }: CellRenderContext<Order>) {
      useCounted()
      return <i>{text}</i>
    }
    const ref = createRef<SolidGuideGridRef<Order>>()
    const columns: ColumnDef<Order>[] = [{ id: "status", field: "status", cellRenderer: reactCellRenderer(Status) }]
    await render(<SolidGuideGrid {...base} ref={ref} columns={columns} data={makeOrders(40)} />)
    expect(counts.mount - counts.unmount).toBe(liveViews())

    await flush(() => ref.current?.setData(makeOrders(5)))
    expect(counts.unmount).toBeGreaterThan(0)
    expect(counts.mount - counts.unmount).toBe(liveViews())

    await unmount()
    expect(counts.mount - counts.unmount).toBe(0)
  })

  it("provides app context through wrap", async () => {
    const Currency = createContext("USD")
    function Amount({ value }: CellRenderContext<Order>) {
      return <span className="amount">{`${useContext(Currency)} ${String(value)}`}</span>
    }
    const renderer = reactCellRenderer(Amount, { wrap: (node) => <Currency.Provider value="EUR">{node}</Currency.Provider> })
    const columns: ColumnDef<Order>[] = [{ id: "amount", field: "amount", cellRenderer: renderer }]

    await render(<SolidGuideGrid {...base} columns={columns} data={makeOrders(2)} />)

    expect(cell(1, "amount").textContent).toBe("EUR 10")
  })

  it("gives every cell root its own useId values", async () => {
    function Labelled() {
      return <span className="labelled" id={useId()} />
    }
    const columns: ColumnDef<Order>[] = [{ id: "status", field: "status", cellRenderer: reactCellRenderer(Labelled) }]

    await render(<SolidGuideGrid {...base} columns={columns} data={makeOrders(4)} />)

    const ids = Array.from(document.querySelectorAll(".labelled"), (node) => node.id)
    expect(ids.length).toBeGreaterThan(1)
    expect(new Set(ids).size).toBe(ids.length)
  })
})

describe("reactHeader", () => {
  it("mounts header components with the header context and unmounts them when headers rebuild", async () => {
    const { counts, useCounted } = lifecycleCounter()
    function Title({ column, sortDirection }: HeaderRenderContext<Order>) {
      useCounted()
      return <em className="title">{`${column.title ?? column.id} ${sortDirection ?? "none"}`}</em>
    }
    const ref = createRef<SolidGuideGridRef<Order>>()
    const columns: ColumnDef<Order>[] = [{ id: "amount", field: "amount", title: "Amount", setHeader: reactHeader(Title) }]
    await render(<SolidGuideGrid {...base} ref={ref} columns={columns} data={makeOrders(3)} />)

    expect(header("amount").querySelector(".title")?.textContent).toBe("Amount none")
    expect(counts.mount - counts.unmount).toBe(1)

    await flush(() => ref.current?.setSort([{ columnId: "amount", direction: "asc" }]))
    expect(header("amount").querySelector(".title")?.textContent).toBe("Amount asc")
    expect(counts.unmount).toBeGreaterThan(0)
    expect(counts.mount - counts.unmount).toBe(1)

    await unmount()
    expect(counts.mount - counts.unmount).toBe(0)
  })
})
