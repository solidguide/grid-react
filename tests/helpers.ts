import { act, type ReactNode } from "react"
import { createRoot, type Root } from "react-dom/client"

export type Order = { id: number; customer: string; status: "paid" | "pending"; amount: number }

export const makeOrders = (count: number, start = 1): Order[] =>
  Array.from({ length: count }, (_value, index) => ({
    id: start + index,
    customer: `Customer ${start + index}`,
    status: index % 2 === 0 ? "paid" : "pending",
    amount: (start + index) * 10
  }))

let root: Root | null = null

export async function render(node: ReactNode) {
  if (!root) {
    const host = document.createElement("div")
    host.id = "react-root"
    document.body.append(host)
    root = createRoot(host)
  }
  const current = root
  await act(async () => current.render(node))
}

export async function unmount() {
  const current = root
  root = null
  if (current) {
    await act(async () => current.unmount())
  }
}

export async function cleanup() {
  await unmount()
  // The SSR test runs without a DOM.
  if (typeof document !== "undefined") {
    document.body.innerHTML = ""
  }
}

export async function flush(callback: () => void = () => {}) {
  await act(async () => callback())
}

export const gridRoot = () => document.querySelector<HTMLElement>(".sg-grid")

export function cell(rowId: number, columnId: string) {
  const node = document.getElementById(`sg-grid-cell-${rowId}-${columnId}`)
  if (!node) {
    throw new Error(`Expected cell ${rowId}:${columnId}`)
  }
  return node
}

export function header(columnId: string) {
  const node = document.querySelector<HTMLElement>(`.sg-grid__cell--header[data-column-id="${columnId}"]`)
  if (!node) {
    throw new Error(`Expected header ${columnId}`)
  }
  return node
}

export function scrollTo(scrollTop: number) {
  const viewport = document.querySelector<HTMLElement>(".sg-grid__body-viewport")
  if (!viewport) {
    throw new Error("Expected body viewport")
  }
  viewport.scrollTop = scrollTop
  viewport.dispatchEvent(new Event("scroll"))
}
