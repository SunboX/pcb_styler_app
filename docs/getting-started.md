<!--
SPDX-FileCopyrightText: 2026 André Fiedler
SPDX-License-Identifier: CC-BY-SA-4.0
-->

# Getting started

Use [PCB Styler](https://pcb-styler.app/) in a browser. For local development,
run `npm ci` and `npm start` with Node.js 22, then open
[localhost:3001](http://localhost:3001/).

## Open a board

- To try an example, preview **Copper**, **Jade**, **Sapphire** or **Graphite**
  on the start page. Open **RP2040 Minimal** for KiCad or **NodeMCU ESP12**
  for Altium. Either example opens in your chosen colors.
- Choose **Open file** or drop a KiCad `.kicad_pcb`, Altium `.PcbDoc` or
  `.zip` file onto the page. A ZIP can contain a board or a saved PCB Styler
  project. Use **Open folder** for a local project directory where supported.
  A folder opens the first supported board, falling back to the first ZIP if
  there is no board file. For a specific board, select its file directly.

Use **Help** in the header for a quick guide. You can switch between English
and German and change the light or dark interface independently of the board's
colors.

## Style the drawing

1. In **Manual**, use **Color scheme** to apply a palette. **Default** gives
   a dark board with grey pads and silkscreen. Routing details start hidden
   in this scheme. Select **KiCad** to inspect the full-detail preview.
2. In **Manual**, use the eye beside a layer to change its visibility. Edit fill color,
   opacity, border color and width where available. Pad holes and via holes
   have independent controls.
3. Choose **Front** or **Back** to see either side of the board. The minus
   and plus buttons change the zoom from 50% to 400%. You can also pinch the
   board with two fingers or on a trackpad, or hold **Ctrl** or **Command**
   while turning the mouse wheel. Press the percentage to fit the board. Expand the canvas to use the available screen, then
   press the same control again or use **Escape** to return to the editor.
4. Hover over a component to inspect it. Click to keep a highlight or click it
   again to remove it. Pick the highlight color or use **Clear** to remove all
   highlights.
5. Choose **Add badge** to create a numbered callout. Drag it into place,
   edit its text or rotate it. Longer labels become rounded pills. The badge
   controls adjust text and border color, scale and shadow.

## Save and share

| Download    | Contents                                                      |
| ----------- | ------------------------------------------------------------- |
| SVG         | Vector drawing of the current view with highlights and badges |
| PNG         | Raster image with a transparent background outside the board  |
| Project ZIP | Original KiCad or Altium board and `settings.json`            |

Save a project before closing the tab, reloading or replacing the board. Reopen
the ZIP through **Open file** to restore the side, render preset, layer settings,
highlights, badges and badge style. Share an image if the recipient should
see only the drawing. A project ZIP discloses the underlying design.

## Privacy and legal information

The footer opens the [imprint](https://pcb-styler.app/impressum.html), [terms](https://pcb-styler.app/terms.html),
[cancellation and refunds](https://pcb-styler.app/refunds.html) and [privacy policy](https://pcb-styler.app/privacy.html)
in a dialog that keeps the current board open. **Analytics settings** lets you
decline or withdraw permission at any time. The editor works either way.

Only `https://pcb-styler.app` can load
`https://analytics.andrefiedler.de/tracker.js` after explicit opt-in.
The public key `pcb_styler_app` identifies that origin in the analytics
service's `analytics_sites` table. Local development never loads the tracker.
See [Security and privacy](security.md) for the data involved.
