---
name: react-grid
description: Use when rendering a @solidguide/grid data grid in a React or Next.js app with @solidguide/grid-react - the SolidGuideGrid component, its props and ref, controlled sort and filters, React components in cells and headers with reactCellRenderer and reactHeader, or a grid that loses selection or scroll position on every render.
metadata:
  library: "@solidguide/grid-react"
---

# SolidGuide Grid in React

`@solidguide/grid-react` is a thin React component around `@solidguide/grid`. Props are the grid options, the ref gives the grid's methods, and React components can render cells and headers. It also re-exports the grid's whole API and types, so import everything from `@solidguide/grid-react`.

## Quick start

```sh
npm install @solidguide/grid @solidguide/grid-react
```

```tsx
import { SolidGuideGrid, type ColumnDef } from "@solidguide/grid-react"
import "@solidguide/grid/styles.css"

type Order = { id: number; customer: string; amount: number }

// Outside the component, so every render passes the same columns.
const columns: ColumnDef<Order>[] = [
  { id: "customer", field: "customer", title: "Customer" },
  { id: "amount", field: "amount", title: "Amount" }
]

export function Orders({ orders }: { orders: Order[] }) {
  return <SolidGuideGrid rowId="id" columns={columns} data={orders} style={{ height: 400 }} />
}
```

## Rules

- **The container needs a height.** `style`, `containerClassName`, and `id` go on the container `div`; the grid fills it. `className` is the grid option and goes on the `.sg-grid` root.
- **Import `@solidguide/grid/styles.css` once.** The wrapper doesn't import it.
- **How prop changes apply:**
  - `data`: a new array (by reference) calls `setData()`, which replaces all rows and clears tracked changes.
  - `theme`: calls `setTheme()`.
  - `sort`, `filters`: call `setSort()` / `setFilters()` when their content changes. Same content in a new array does nothing, so a header sort the user picked stays.
  - `onReady`, `onSelectionChange`, `onSortChange`, `onFilterChange`, `onChange`, `onError`: nothing; the latest function is called.
  - Every other option (`columns`, `rowId`, `rowHeight`, `multiSort`, `clipboard`, ...): the grid is destroyed and created again.
- **Options compare by content:** arrays and plain objects are compared value by value, so inline `selection={{ copyHeaders: true }}` is fine. Functions compare by identity.
- **Recreating keeps** the `data` prop, sort, filters (minus entries for removed columns, and extra sort entries when `multiSort` is off), theme, and `ref.on()` subscriptions. It loses selection, scroll position, tracked changes, column widths and pins changed by the user, and row edits that aren't in your `data` prop.
- **Keep functions stable.** A `valueFormatter`, `valueGetter`, or `cellRenderer` written inline in the component is new on every render and recreates the grid. Define columns outside the component or in `useMemo`. In development the wrapper warns once with `[sg-grid-react] GRID_RECREATED_BY_NEW_FUNCTIONS`.
- **The ref** (`SolidGuideGridRef<Row>`) has every grid method except `destroy`; the component owns the lifecycle. It's `null` before the grid is created and after unmount, and stays the same object when the grid is recreated.
- **Ref methods don't change your `data` prop.** After `updateData()`, `addRows()`, `removeRows()`, or user edits, passing a new `data` array replaces those rows. Update your state from `onChange`, or save with `getChangedRows()`.
- **Event payloads** are the grid's (see the `events` docs). Don't call `event.grid.destroy()`.
- **Errors** from invalid options are thrown as `GridError` during commit; an error boundary catches them.
- **License:** call `initializeGridLicense("key")` once at app start. The wrapper adds no license logic.

## Controlled sort

```tsx
import { useState } from "react"
import { SolidGuideGrid, type ColumnDef, type SortState } from "@solidguide/grid-react"

type Order = { id: number; customer: string; amount: number }
declare const columns: ColumnDef<Order>[]
declare const orders: Order[]

export function SortedOrders() {
  const [sort, setSort] = useState<SortState<Order>[]>([{ columnId: "amount", direction: "desc" }])
  return (
    <SolidGuideGrid
      rowId="id"
      columns={columns}
      data={orders}
      sort={sort}
      onSortChange={(event) => setSort(event.sort)}
      style={{ height: 400 }}
    />
  )
}
```

## Ref methods

```tsx
import { useRef } from "react"
import { SolidGuideGrid, type ColumnDef, type SolidGuideGridRef } from "@solidguide/grid-react"

type Order = { id: number; customer: string; amount: number }
declare const columns: ColumnDef<Order>[]
declare const orders: Order[]

export function EditableOrders({ onSave }: { onSave: (rows: Order[]) => void }) {
  const grid = useRef<SolidGuideGridRef<Order>>(null)
  const save = () => onSave(grid.current?.getChangedRows().map((change) => change.row) ?? [])

  return (
    <>
      <button onClick={save}>Save</button>
      <SolidGuideGrid ref={grid} rowId="id" columns={columns} data={orders} style={{ height: 400 }} />
    </>
  )
}
```

## React components in cells and headers

```tsx
import { reactCellRenderer, reactHeader, type CellRenderContext, type ColumnDef, type HeaderRenderContext } from "@solidguide/grid-react"

type Order = { id: number; status: "paid" | "pending" }

function StatusPill({ row }: CellRenderContext<Order>) {
  return <span className={`pill pill--${row.status}`}>{row.status}</span>
}

function StatusHeader({ column, isFiltered }: HeaderRenderContext<Order>) {
  return <strong>{`${column.title ?? column.id}${isFiltered ? " (filtered)" : ""}`}</strong>
}

export const columns: ColumnDef<Order>[] = [
  { id: "status", field: "status", title: "Status", cellRenderer: reactCellRenderer(StatusPill), setHeader: reactHeader(StatusHeader) }
]
```

- **Cell props** are the `CellRenderContext`: `row`, `rowId`, `rowIndex`, `value` (raw), `text` (`valueFormatter` output), and `column`. Sorting, filtering, copying, and totals keep using the raw value.
- **One React root per pooled cell.** Scrolling passes new props to the same component instance, so don't keep per-row state in it; render an inner component with `key={rowId}` if state must reset per row.
- **It re-renders only when** the cell's `row`, `value`, `text`, `rowId`, `rowIndex`, or `column` changes. Read anything else from React state or a store hook inside the component.
- **Renders are batched** and flushed synchronously in a microtask, so scrolled cells never show the previous row.
- **Roots unmount** when the grid discards cells (hidden, pinned, or moved columns, `setData()`, recreation, unmount).
- **Separate roots don't see your providers.** Re-provide what they need with `wrap`: `reactCellRenderer(StatusPill, { wrap: (node) => <Theme.Provider value="dark">{node}</Theme.Provider> })`. `wrap` is fixed when you create the renderer; read changing values from a store.
- **Headers** remount whenever the grid rebuilds the header row, for example after a sort or filter change.
- **Never render HTML from row data** with `dangerouslySetInnerHTML`.

## Next.js and Vite

- **Next.js App Router:** the package is marked `"use client"`, but Server Components can't pass functions (`valueFormatter`, `cellRenderer`, `on*` handlers) to it. Put the grid in your own `"use client"` component that defines the columns, and pass it data from the server. The server renders the empty container; the grid appears after hydration.
- **Vite:** add `optimizeDeps: { exclude: ["@solidguide/grid"] }` to `vite.config.ts`, or the dev server can't find the grid's sort and filter worker. Don't exclude `@solidguide/grid-react`: the page is then blank with "does not provide an export named 'flushSync'".

## Wrong / Right

```tsx expect-error
import { useRef } from "react"
import type { SolidGuideGridRef } from "@solidguide/grid-react"

type Order = { id: number }

export function useCleanup() {
  const grid = useRef<SolidGuideGridRef<Order>>(null)
  // Wrong: the component owns the grid; unmount it instead.
  return () => grid.current?.destroy()
}
```

```tsx no-check
// Wrong: columns and their formatter are new on every render, so every render recreates the grid.
function Orders({ orders }: { orders: Order[] }) {
  return <SolidGuideGrid columns={[{ id: "amount", field: "amount", valueFormatter: ({ value }) => `$${value}` }]} data={orders} />
}

// Right: create them once.
const columns: ColumnDef<Order>[] = [{ id: "amount", field: "amount", valueFormatter: ({ value }) => `$${value}` }]
function Orders({ orders }: { orders: Order[] }) {
  return <SolidGuideGrid columns={columns} data={orders} />
}
```

## API discovery

Inspect `node_modules/@solidguide/grid-react/dist/` for the installed version: `SolidGuideGrid`, `SolidGuideGridProps`, and `SolidGuideGridRef` in `SolidGuideGrid.d.ts`; `reactCellRenderer`, `reactHeader`, and `ReactRendererOptions` in `renderers.d.ts`. Grid types such as `GridOptions`, `ColumnDef`, `GridInstance`, `CellRenderContext`, and `HeaderRenderContext` are in `node_modules/@solidguide/grid/dist/index.d.ts`, and the grid's own skills are in `node_modules/@solidguide/grid/skills/`.

## More

- [React docs](https://solidguide.net/docs/grid/v1/react.md)
- [Grid options](https://solidguide.net/docs/grid/v1/options.md)
- [Events](https://solidguide.net/docs/grid/v1/events.md)
- [Callback context](https://solidguide.net/docs/grid/v1/context.md)
