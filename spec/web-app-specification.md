<!--
SPDX-FileCopyrightText: 2026 André Fiedler
SPDX-License-Identifier: CC-BY-SA-4.0
-->

# PCB Styler Specification

## 1. Scope

PCB Styler turns KiCad and Altium boards into annotated, exportable assembly
drawings in the browser. Version 1.1.0 aligns the start page, workspace,
dialogs and footer with ECAD Forge. The application works without an account
or analytics consent.

## 2. Open and inspect

1. The start page shows a board preview, **Open file**, **Open folder** and
   two examples. **Copper**, **Jade**, **Sapphire** and **Graphite** update the
   preview. The selected scheme applies when opening **RP2040 Minimal**
   (KiCad) or **NodeMCU ESP12** (Altium).
2. The file picker and drop target accept `.kicad_pcb`, `.PcbDoc` and `.zip`.
   Folder selection reads files through the browser's directory picker.
   A PCB Styler archive pairs a source board with `settings.json`. For
   ordinary ZIPs, use a KiCad board when present, otherwise an Altium board.
   Ignore macOS metadata entries.
3. Display the active filename, board summary and status. Explain an invalid
   selection without requiring a page reload.
4. Provide **Front**, **Back**, zoom out, zoom in, fit and a full-canvas
   toggle. The reverse side must reflect the board's physical orientation.
   Fit returns the board to its initial framing. A pinch with two fingers or
   on a trackpad zooms the board around that point, not the page. One finger
   scrolls. Viewport zoom does not change the board geometry or exported
   drawing.

## 3. Style and annotate

1. The default **Manual** scheme shows board shape, grey pads, pad drills
   and silkscreen with routed copper, zones, vias and via drills initially
   hidden. The editor offers the four launch schemes and editable layer
   styles. The **KiCad** preset provides a detailed preview.
2. Use an eye control for layer visibility. Offer fill color, opacity,
   border color and width where applicable. Keep pad and via drill controls
   separate. Reflect changes in the preview and exported images.
3. On desktop, place style controls to the left of the board and annotations
   and exports to its right. On smaller screens keep the board and all
   controls reachable. Show component details on hover. Clicking a component
   toggles a persistent highlight. Allow changing its color and clearing all
   highlights.
4. Number new badges starting at 1. Support editing text, dragging, rotation
   and removal. Longer labels use a pill shape. Badges use the highlight
   fill and share text and border color, scale and adjustable shadow.

## 4. Export and restore

1. Export stand-alone SVG and transparent PNG of the current view, including
   its colors, persistent highlights and badges.
2. Export a Project ZIP containing the source board and JSON settings.
   Reopening it restores the board, side, render preset, layer settings,
   highlights, badges and badge style.
3. Where `navigator.modelContext.registerTool` is available, expose the
   [WebMCP tools](../docs/webmcp.md) for active board state, styling,
   annotations and image export. The app must also start without WebMCP.

## 5. Interface and privacy

1. Provide English and German, light and dark modes and in-app help. Remember
   language and theme where browser storage is available. The interface
   theme must not alter exported board colors.
2. Show the runtime version, email, GitHub, Mastodon and analytics settings
   in the footer. The bilingual imprint (`/impressum.html`), terms
   (`/terms.html`), cancellation and refunds (`/refunds.html`) and privacy
   notice (`/privacy.html`) work both directly and in dialogs that preserve
   the board.
3. Process local files and archives in browser memory. Keep icons, examples
   and rendering dependencies on the app origin. Include the
   [asset notices](../src/demo/NOTICE.md).
4. Offer an explicit choice before optional analytics. Explain device
   fingerprinting and link to the privacy notice. Only the production
   origin with a grant may request the tracker. Respect denial, let users
   reopen settings and stop future reporting on withdrawal without
   reloading the editor.

## 6. Release acceptance

- Both examples and both source formats work on desktop and phone layouts.
  Check front and back, palettes, annotations, fit, zoom, full canvas,
  exported images and a project round trip.
- The [browser checks](../docs/testing.md) cover language and theme changes,
  legal documents, optional tracking, invalid files and mobile controls.
- `npm ci`, `npm test`, `npm run check:legal` and `npm run build:static`
  succeed on Node.js 22. Development and static builds use esbuild for
  browser modules and the render worker. The Apache artifact includes
  versioned assets and bundled licenses. The PHP version endpoint reports
  the deployed app version.

See [Architecture](../docs/architecture.md) for implementation details and
[Security and privacy](../docs/security.md) for storage and network behavior.
