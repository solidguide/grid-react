// @vitest-environment node
import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { SolidGuideGrid } from "../src"
import { makeOrders } from "./helpers"

describe("server rendering", () => {
  it("renders only the empty container and never touches the DOM", () => {
    expect(typeof window).toBe("undefined")

    const html = renderToString(
      <SolidGuideGrid
        id="orders"
        containerClassName="orders-grid"
        style={{ height: 300 }}
        rowId="id"
        columns={[{ id: "customer", field: "customer", title: "Customer" }]}
        data={makeOrders(2)}
      />
    )

    expect(html).toBe('<div id="orders" class="orders-grid" style="height:300px"></div>')
  })
})
