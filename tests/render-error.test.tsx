import { expect, test } from "bun:test"
import type { CircuitJson } from "circuit-json"
import { act } from "react"
import { associatedCircuitJson } from "../examples/assets/associated-components"
import { SystemBlockViewer } from "../lib"
import { setup } from "./setup"

test("renders an alert instead of crashing when system SVG generation fails and recovers on valid data", async () => {
  const { root, cleanup } = setup()
  try {
    const brokenCircuit = associatedCircuitJson.filter(
      (element) =>
        !(
          element.type === "system_block_component" && element.name === "sensor"
        ),
    )

    await act(async () => {
      root.render(<SystemBlockViewer circuitJson={brokenCircuit} />)
    })

    const alert = document.querySelector('[role="alert"]')
    expect(alert).not.toBeNull()
    expect(alert?.textContent).toContain("Unable to render system diagram")
    expect(document.querySelector("img")).toBeNull()

    await act(async () => {
      root.render(<SystemBlockViewer circuitJson={associatedCircuitJson} />)
    })

    expect(document.querySelector('[role="alert"]')).toBeNull()
    expect(document.querySelector("img")).not.toBeNull()
  } finally {
    await cleanup()
  }
})

test("keeps page selector usable when one page fails to render so users can switch to a valid page", async () => {
  const { root, cleanup } = setup()
  try {
    const multiPageWithBrokenFirst: CircuitJson = [
      {
        type: "system_block_page",
        system_block_page_id: "broken_page",
        name: "Broken Page",
        width: 0,
        height: 100,
      },
      ...associatedCircuitJson,
    ]

    await act(async () => {
      root.render(<SystemBlockViewer circuitJson={multiPageWithBrokenFirst} />)
    })

    expect(document.querySelector('[role="alert"]')?.textContent).toContain(
      "Unable to render system diagram",
    )
    const select = document.querySelector<HTMLSelectElement>(
      'select[aria-label="System page"]',
    )
    expect(select).not.toBeNull()

    const validPage = associatedCircuitJson.find(
      (e) => e.type === "system_block_page",
    ) as { system_block_page_id: string }

    await act(async () => {
      select!.value = validPage.system_block_page_id
      select!.dispatchEvent(new window.Event("change", { bubbles: true }))
    })

    expect(document.querySelector('[role="alert"]')).toBeNull()
    expect(document.querySelector("img")).not.toBeNull()
  } finally {
    await cleanup()
  }
})
