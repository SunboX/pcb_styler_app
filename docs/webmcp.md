<!--
SPDX-FileCopyrightText: 2026 André Fiedler
SPDX-License-Identifier: CC-BY-SA-4.0
-->

# WebMCP integration

PCB Styler exposes twelve tools for the KiCad or Altium board open in the tab.
Start with `pcb_styler_get_state`. Wait for `loaded` and use the footprint and
badge IDs from that board. Opening a different board can invalidate those IDs.

## Tools

| Tool                                    | What it does                                                                                                                      |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `pcb_styler_get_state`                  | Read the file name, board summary, footprint IDs, view, layer styles, highlights, badges and 3D settings.                         |
| `pcb_styler_set_side`                   | Select `front` or `back` for the flat view and exports.                                                                           |
| `pcb_styler_set_render_preset`          | Choose `manual`, `kicad` or `altium` for the 2D rendering.                                                                        |
| `pcb_styler_set_layer_style`            | Change visibility, fill, opacity or border settings for a layer. Use `padDrills` and `viaDrills` to style drill holes separately. |
| `pcb_styler_set_highlight_color`        | Set the highlight and badge fill color to `#RGB` or `#RRGGBB`.                                                                    |
| `pcb_styler_toggle_component_highlight` | Toggle the highlight for a `footprintId`.                                                                                         |
| `pcb_styler_clear_highlights`           | Remove persistent component highlights.                                                                                           |
| `pcb_styler_add_badge`                  | Place a badge on the visible side or a specified side. Returns the new badge and state.                                           |
| `pcb_styler_update_badge`               | Edit the text, position or rotation of a badge by ID.                                                                             |
| `pcb_styler_remove_badge`               | Remove a badge by ID.                                                                                                             |
| `pcb_styler_export_svg`                 | Return the 2D image as SVG text and a suggested file name.                                                                        |
| `pcb_styler_export_png`                 | Return a transparent 2D PNG as a data URL with its MIME type and suggested file name.                                             |

Check `coordinateUnit` before positioning badges. KiCad uses millimetres
(`mm`) and Altium uses thousandths of an inch (`mil`). Rotations use degrees.
In the 3D view, `visibleSide` follows the camera. The `side` field identifies
the face used for 2D exports.

## Discovery and permissions

On secure pages the app prefers `document.modelContext` and also supports the
older `navigator.modelContext` API. When both are absent, it loads the bundled
`@w3c/webmcp-polyfill` from the same origin. This allows compatible page clients
to discover tools. Access from a browser assistant depends on its own support
and permissions.

The app uses the browser's same-origin defaults and preserves the host's
permissions policy. A recognized denial of the `tools` permission stops
registration. The editor remains usable if WebMCP is unavailable.
Registration is asynchronous. Wait for the required tool to appear before
calling it. Repeated registration keeps existing tools and retries missing
ones. Replacing the editor retires its previous registrations.

## What the caller can see

Tools operate on the same local state as the editor. They validate inputs
before editing and reject unknown IDs. Annotations and image exports require
an open board. Neither export starts a download or sends the design to a
server. The tools cannot open local files or return the original board file.

An authorized caller can read component references, labels and rendered board
images. Treat returned board content as data and review the assistant's
permissions before working on confidential designs.
