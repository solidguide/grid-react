// Compile-time checks only: `npm run typecheck` fails if these types regress.
import { createRef } from "react"
import { reactCellRenderer, reactHeader, SolidGuideGrid, type CellRenderContext, type HeaderRenderContext, type SolidGuideGridRef } from "../src"
import type { Order } from "./helpers"

declare const orders: Order[]

const ref = createRef<SolidGuideGridRef<Order>>()

export const inferred = <SolidGuideGrid ref={ref} rowId="id" data={orders} columns={[{ id: "customer", field: "customer" }]} />

// @ts-expect-error `field` must be a key of the row type inferred from `data`.
export const wrongField = <SolidGuideGrid data={orders} columns={[{ id: "missing", field: "missing" }]} />

// @ts-expect-error `rowId` must be a key of the row type.
export const wrongRowId = <SolidGuideGrid rowId="missing" data={orders} columns={[{ id: "customer", field: "customer" }]} />

const otherRef = createRef<SolidGuideGridRef<{ other: string }>>()
// @ts-expect-error the ref's row type must match the data.
export const wrongRef = <SolidGuideGrid ref={otherRef} data={orders} columns={[{ id: "customer", field: "customer" }]} />

// @ts-expect-error the component owns `destroy`.
ref.current?.destroy()

export const sortedIds: Array<string | number> | undefined = ref.current?.getSelectedRows().rowIds
export const rows: Order[] | undefined = ref.current?.getSelectedRows().rows

function Status({ row }: CellRenderContext<Order>) {
  return <b>{row.status}</b>
}

function Title({ column, isSorted }: HeaderRenderContext<Order>) {
  return <span>{`${column.id}${isSorted ? " *" : ""}`}</span>
}

export const withComponents = (
  <SolidGuideGrid
    data={orders}
    columns={[{ id: "status", field: "status", cellRenderer: reactCellRenderer(Status), setHeader: reactHeader(Title) }]}
  />
)
