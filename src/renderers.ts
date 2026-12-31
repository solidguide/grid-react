import { createElement, type ComponentType, type ReactNode } from "react"
import { flushSync } from "react-dom"
import { createRoot, type Root } from "react-dom/client"
import type { CellRenderContext, CellRenderer, ColumnDef, HeaderRenderContext } from "@solidguide/grid"

export interface ReactRendererOptions {
  /** Wraps each rendered component. Cells and headers are separate React roots, so re-provide app context here. */
  wrap?: (node: ReactNode) => ReactNode
}

const UNMOUNT = Symbol("unmount")
const pending = new Map<Root, ReactNode | typeof UNMOUNT>()
let flushQueued = false
let rootCount = 0

// Pooled cells show another row after each scroll step, so all roots render in one batch before the browser paints.
// A microtask also keeps flushSync out of React's own render and commit phases.
function schedule(root: Root, node: ReactNode | typeof UNMOUNT) {
  pending.set(root, node)
  if (!flushQueued) {
    flushQueued = true
    queueMicrotask(flush)
  }
}

function flush() {
  flushQueued = false
  const batch = [...pending]
  pending.clear()
  try {
    flushSync(() => {
      for (const [root, node] of batch) {
        if (node !== UNMOUNT) {
          root.render(node)
        }
      }
    })
  } finally {
    for (const [root, node] of batch) {
      if (node === UNMOUNT) {
        root.unmount()
      }
    }
  }
}

// Separate roots would otherwise generate the same useId values.
const createCellRoot = (element: HTMLElement) => createRoot(element, { identifierPrefix: `sg${(rootCount += 1)}-` })

const sameCellContext = <Row>(a: CellRenderContext<Row>, b: CellRenderContext<Row>) =>
  a.row === b.row &&
  a.rowId === b.rowId &&
  a.rowIndex === b.rowIndex &&
  a.column === b.column &&
  Object.is(a.value, b.value) &&
  a.text === b.text

/** Renders a React component in every body cell of a column. It receives the cell context as props. */
export function reactCellRenderer<Row>(
  Component: ComponentType<CellRenderContext<Row>>,
  options: ReactRendererOptions = {}
): CellRenderer<Row> {
  const { wrap } = options
  return {
    mount(element) {
      const root = createCellRoot(element)
      let last: CellRenderContext<Row> | null = null
      return {
        update(context) {
          if (last && sameCellContext(last, context)) {
            return
          }
          last = context
          const node = createElement(Component, context)
          schedule(root, wrap ? wrap(node) : node)
        },
        destroy() {
          schedule(root, UNMOUNT)
        }
      }
    }
  }
}

/** Renders a React component in a column header, next to the grid's sort icon and filter button. */
export function reactHeader<Row>(
  Component: ComponentType<HeaderRenderContext<Row>>,
  options: ReactRendererOptions = {}
): NonNullable<ColumnDef<Row>["setHeader"]> {
  const { wrap } = options
  return ({ element, ...context }) => {
    const root = createCellRoot(element)
    const node = createElement(Component, context)
    schedule(root, wrap ? wrap(node) : node)
    return () => schedule(root, UNMOUNT)
  }
}
