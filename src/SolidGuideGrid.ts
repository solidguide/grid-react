import {
  createElement,
  forwardRef,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  type CSSProperties,
  type ForwardedRef,
  type ReactElement,
  type Ref
} from "react"
import { createGrid, type GridEventName, type GridInstance, type GridOptions } from "@solidguide/grid"

export type SolidGuideGridProps<Row> = GridOptions<Row> & {
  /** Class of the container `div`. The grid fills it, so give it a height. `className` goes on the grid itself. */
  containerClassName?: string
  /** Style of the container `div`. */
  style?: CSSProperties
  /** `id` of the container `div`. */
  id?: string
}

/** Every grid method except `destroy`: the component owns the grid's lifecycle. */
export type SolidGuideGridRef<Row> = Omit<GridInstance<Row>, "destroy">

type Listener = (event: unknown) => void
type OptionRecord = Record<string, unknown>
type GridHost<Row> = ReturnType<typeof createGridHost<Row>>

const EVENT_PROPS = {
  ready: "onReady",
  selectionChange: "onSelectionChange",
  sortChange: "onSortChange",
  filterChange: "onFilterChange",
  change: "onChange",
  error: "onError"
} as const satisfies Record<GridEventName<unknown>, keyof GridOptions<unknown>>

// Options with a grid setter, plus callbacks; every other option recreates the grid.
const LIVE_OPTIONS = new Set<string>(["data", "theme", "sort", "filters", ...Object.values(EVENT_PROPS)])

const isPlainObject = (value: unknown): value is OptionRecord => {
  if (value === null || typeof value !== "object") {
    return false
  }
  const prototype: unknown = Object.getPrototypeOf(value)
  return prototype === Object.prototype || prototype === null
}

// Arrays and plain objects compare by content, so inline option literals don't recreate the grid.
function sameValue(a: unknown, b: unknown, ignoreFunctions = false): boolean {
  if (Object.is(a, b)) {
    return true
  }
  if (ignoreFunctions && typeof a === "function" && typeof b === "function") {
    return true
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((value, index) => sameValue(value, b[index], ignoreFunctions))
  }
  if (isPlainObject(a) && isPlainObject(b)) {
    const keys = Object.keys(a)
    return (
      keys.length === Object.keys(b).length &&
      keys.every((key) => Object.prototype.hasOwnProperty.call(b, key) && sameValue(a[key], b[key], ignoreFunctions))
    )
  }
  return false
}

function isDevelopment() {
  try {
    return process.env.NODE_ENV !== "production"
  } catch {
    return true
  }
}

function createGridHost<Row>() {
  let grid: GridInstance<Row> | null = null
  let alive = false
  let applied: GridOptions<Row> | null = null
  let latest: GridOptions<Row> | null = null
  let warned = false
  const listeners = new Map<string, Set<Listener>>()

  const callbacks = Object.fromEntries(
    Object.entries(EVENT_PROPS).map(([eventName, prop]) => [
      prop,
      (event: unknown) => {
        ;(latest?.[prop] as Listener | undefined)?.(event)
        listeners.get(eventName)?.forEach((listener) => listener(event))
      }
    ])
  )

  const current = () => grid as GridInstance<Row>

  const create = (container: HTMLElement, options: GridOptions<Row>) => {
    alive = false
    grid = createGrid(container, { ...options, ...callbacks })
    alive = true
  }

  const handle: SolidGuideGridRef<Row> = {
    setData: (rows) => current().setData(rows),
    updateData: (updates) => current().updateData(updates),
    addRow: (row) => current().addRow(row),
    addRows: (rows) => current().addRows(rows),
    removeRow: (rowId) => current().removeRow(rowId),
    removeRows: (rowIds) => current().removeRows(rowIds),
    setSort: (sort) => current().setSort(sort),
    setFilters: (filters) => current().setFilters(filters),
    refresh: () => current().refresh(),
    setTheme: (theme) => current().setTheme(theme),
    getState: () => current().getState(),
    getSelectedRows: () => current().getSelectedRows(),
    getChangedRows: () => current().getChangedRows(),
    // Subscriptions live in the component, so they survive when the grid is recreated.
    on: (eventName, handler) => {
      let set = listeners.get(eventName)
      if (!set) {
        set = new Set()
        listeners.set(eventName, set)
      }
      const listener = handler as Listener
      set.add(listener)
      return () => {
        set.delete(listener)
      }
    }
  }

  const recreate = (container: HTMLElement, prev: GridOptions<Row>, next: GridOptions<Row>) => {
    const state = current().getState()
    current().destroy()

    const columnIds = new Set(next.columns.map((column) => column.id))
    const known = <Entry extends { columnId: string }>(entries: Entry[]) =>
      entries.filter((entry) => columnIds.has(entry.columnId))

    create(container, {
      ...next,
      sort: sameValue(prev.sort, next.sort) ? known(state.sort).slice(0, next.multiSort ? undefined : 1) : next.sort,
      filters: sameValue(prev.filters, next.filters) ? known(state.filters) : next.filters,
      theme: prev.theme === next.theme ? state.theme : next.theme
    })
  }

  const sync = (container: HTMLElement, next: GridOptions<Row>) => {
    latest = next
    const prev = applied
    applied = next

    if (!alive || !prev) {
      create(container, next)
      return
    }

    const prevRecord = prev as unknown as OptionRecord
    const nextRecord = next as unknown as OptionRecord
    const changed = [...new Set([...Object.keys(prev), ...Object.keys(next)])].filter(
      (key) => !LIVE_OPTIONS.has(key) && !sameValue(prevRecord[key], nextRecord[key])
    )
    if (changed.length > 0) {
      if (!warned && isDevelopment() && changed.every((key) => sameValue(prevRecord[key], nextRecord[key], true))) {
        warned = true
        console.warn("[sg-grid-react] GRID_RECREATED_BY_NEW_FUNCTIONS", { options: changed })
      }
      recreate(container, prev, next)
      return
    }

    const grid = current()
    if (prev.data !== next.data) {
      grid.setData(next.data)
    }
    if (next.theme !== undefined && prev.theme !== next.theme) {
      grid.setTheme(next.theme)
    }
    if (next.sort !== undefined && !sameValue(prev.sort, next.sort)) {
      grid.setSort(next.sort)
    }
    if (next.filters !== undefined && !sameValue(prev.filters, next.filters)) {
      grid.setFilters(next.filters)
    }
  }

  const destroy = () => {
    grid?.destroy()
    alive = false
    applied = null
  }

  return { handle, sync, destroy }
}

const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect

function SolidGuideGridComponent<Row>(props: SolidGuideGridProps<Row>, ref: ForwardedRef<SolidGuideGridRef<Row>>) {
  const { containerClassName, style, id, ...options } = props
  const container = useRef<HTMLDivElement>(null)
  const hostRef = useRef<GridHost<Row> | null>(null)
  hostRef.current ??= createGridHost<Row>()
  const host = hostRef.current

  // Layout effects run in order: the grid exists before the ref is attached, and before the browser paints.
  useIsomorphicLayoutEffect(() => {
    host.sync(container.current as HTMLDivElement, options)
  })
  useIsomorphicLayoutEffect(() => () => host.destroy(), [])
  useImperativeHandle(ref, () => host.handle, [])

  return createElement("div", { ref: container, id, className: containerClassName, style })
}

const ForwardedSolidGuideGrid = forwardRef(SolidGuideGridComponent)
ForwardedSolidGuideGrid.displayName = "SolidGuideGrid"

/** SolidGuide Grid as a React component. Props are the grid options; the ref gives the grid's methods. */
export const SolidGuideGrid = ForwardedSolidGuideGrid as <Row>(
  props: SolidGuideGridProps<Row> & { ref?: Ref<SolidGuideGridRef<Row>> }
) => ReactElement | null
