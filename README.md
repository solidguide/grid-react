# @solidguide/grid-react

React component for [SolidGuide Grid](https://solidguide.net), a fast TypeScript data grid with virtualized rows, sorting and filtering in a Web Worker, pinned columns, range selection, clipboard, and inline editing.

## Install

```sh
npm install @solidguide/grid @solidguide/grid-react
```

Works with React 18 and 19.

## Usage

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

- **Props** are the [grid options](https://solidguide.net/docs/grid/v1/options), plus `containerClassName`, `style`, and `id` for the container `div`. Give the container a height.
- **`data`, `theme`, `sort`, and `filters`** update the grid in place. Any other changed option recreates the grid, so keep `columns` stable (outside the component or in `useMemo`).
- **The ref** (`SolidGuideGridRef<Row>`) gives every grid method except `destroy`: `setData`, `updateData`, `addRows`, `removeRows`, `setSort`, `setFilters`, `getState`, `getChangedRows`, `on`, and more.
- **`on*` props** (`onReady`, `onSelectionChange`, `onSortChange`, `onFilterChange`, `onChange`, `onError`) always call the latest function.
- **React components in cells and headers:** `cellRenderer: reactCellRenderer(StatusPill)` and `setHeader: reactHeader(StatusHeader)`. Pass `{ wrap }` to re-provide app context.
- **Everything from `@solidguide/grid`** (`createGrid`, `initializeGridLicense`, `GridError`, and all types) is re-exported.

With Vite, add `optimizeDeps: { exclude: ["@solidguide/grid"] }` to `vite.config.ts` so the dev server finds the grid's sort and filter worker. Don't exclude `@solidguide/grid-react`. In the Next.js App Router, render the grid from your own `"use client"` component, because Server Components can't pass functions such as `valueFormatter` or `onChange`.

Full guide: [React docs](https://solidguide.net/docs/grid/v1/react).

## AI coding agents

The package includes an [Agent Skill](https://agentskills.io/) in `node_modules/@solidguide/grid-react/skills/react-grid/`. Point your agent at it, together with the grid's skills in `node_modules/@solidguide/grid/skills/`.

## License

MIT for this package; see [LICENSE](./LICENSE). The MIT license covers only `@solidguide/grid-react`, not `@solidguide/grid`, and grants no rights to the SolidGuide name or logo. `@solidguide/grid` itself is commercial software under the [SolidGuide Grid License Agreement](https://solidguide.net/license): evaluation and local development are free, and production use needs a license from [solidguide.net/pricing](https://solidguide.net/pricing).
