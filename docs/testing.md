<!--
SPDX-FileCopyrightText: 2026 André Fiedler
SPDX-License-Identifier: CC-BY-SA-4.0
-->

# Testing

## Automated checks

Run these commands from the repository root with Node.js 22, npm and the
development dependencies. The PHP endpoint tests also use the PHP CLI.

```bash
npm ci
npm test
npm run check:legal
npm run build:static
```

The app suite covers file routing, board state, SVG decoration, highlights,
badges, project archives, WebMCP, deployment and consent handling. Keep
format-specific parser and base renderer tests in the KiCad and Altium
toolkits. Add an app regression test for each user-facing change.

### Legal pages

The legal pages are generated from `src/legal/LegalDocuments.mjs` and
`src/legal/seller.json`. After changing the source text or provider details,
run `npm run sync:legal`, review the generated files, then run
`npm run check:legal` again.

## Browser checks

Run `npm start` and open [localhost:3001](http://localhost:3001/). Check both
a desktop and a phone-sized viewport.

1. Switch between German and English, light and dark themes. Open and close
   Help. Reload and verify stored preferences. Confirm the page fits the
   viewport and all icons load from the app origin.
2. Preview Copper, Jade, Sapphire and Graphite. Open RP2040 Minimal and
   NodeMCU ESP12 separately. Match their editor colors to the chosen scheme.
3. Load a direct board file, select a folder and drop a ZIP. Try an unsupported
   file and recover with a valid board. Check file information and status.
   In Safari on iPhone or iPad, use **Open file** and browse to a folder
   containing a `.kicad_pcb`, a `.PcbDoc` and a ZIP. All three must be
   selectable. Open each board directly. Keep `application/octet-stream` in
   the file filter so iOS offers files with unregistered extensions.
4. For both formats switch sides, zoom, press the percentage to fit the board,
   and enter and leave the expanded canvas. Pinch the board on a touch screen
   and a trackpad. The spot between the fingers stays in place, the page keeps
   its size and one finger scrolls the page until the board was zoomed. With a
   mouse, scroll far out and in again away from the middle. The spot below the
   pointer must not move, also when passing 100%. Drag the board. The drag must
   not highlight a component.
   Compare Manual, KiCad and Altium. In
   Manual, switch schemes, hide and restore a layer, and edit its colors.
   On the back of NodeMCU ESP12, zoom into the top notch. Check that the
   rounded corners have no grey spikes and hiding Edge.Cuts removes the
   entire outline while the board fill remains visible.
   There, `connect.theWorld()` must be as large as the lines beside it in
   all three profiles.
5. Highlight a component. Add, move and rotate a badge. Check the standalone
   SVG and PNG for the intended colors and labels. Verify transparency outside
   the PCB. Export and reopen a Project ZIP and compare the restored settings.
6. For both examples change the tab, side, profile, scheme, a layer color, the
   highlights and a badge. Reload and compare the view. Open the address in a
   second window. Repeat in 3D with the **Bottom** camera, which must be correct
   from the first frame, and with **Lighting** at phone width. Open a board from
   GitHub with `?url=` and try an address on another host. Open a local file,
   reload, select the same file again and check that its view returns. Another
   file must open without the badges of the link.
7. Open each footer document, follow a link between documents and close the
   dialog. Check that the open board and annotations survived. Also test
   `/impressum.html`, `/terms.html`, `/refunds.html` and `/privacy.html`
   directly, including both languages.

## 3D checks

- Open a KiCad board with a named black mask and two models on one part.
  Verify covered copper, change schemes, then restore **Use board colors**.
  Hide one model, cycle **Show components** and return from 2D. Check the
  remaining model and PNG. Re-enable the hidden model with the keyboard.
  Load a board with single models only and check that the group disappears.

- On both demos, select two parts, clear one, then hide the components.
  Check the outline against the footprint. Orbiting or pinching must leave
  the selection intact. Try **Annotate** at phone width.
- Move and rotate a badge on each side. Check their positions after zooming,
  switching tabs, exporting a PNG and reopening a project ZIP.
- Export STEP and GLB before marking, after marking and with annotation export
  off. Check part colors, readable raised lettering on both faces and the
  absence of added geometry and tints in the final pair. Check that the ZIP
  remembers the switch and that the PNG still includes the visible badge.
- Compare the positions and labels of all four color tiles and the Manual,
  KiCad and Altium buttons between tabs. Switch profiles from either side,
  unlink on the bottom view, change only the 3D profile and reopen a project
  ZIP. Check both faces and return to Manual to recover the prior colors.
- Switch between all four schemes. Inspect the substrate at drilled holes,
  mask openings and the board outline. Check that the substrate follows
  solder-mask edits until overridden and component finishes stay unchanged.
- Zoom in on a cut edge and set a neutral substrate color. Change the mask
  and then a nearby covered pour, one at a time. The adjacent edge should
  pick up the color while the center of the core stays neutral.
- View the Altium demo at an angle against a dark background with a pale
  substrate. Check both edges of the cut wall for a bright line in the
  preview and PNG. Turn the board over and check the white print is intact.
- Zoom in on the tracks beside the tantalum capacitor of the Altium demo and
  orbit slowly, down to a flat angle. Tracks must cover the pours that they
  cross completely, as in 2D, without flickering pieces of either color.
- Open a GLB export of the same demo in another viewer. Zoom out and orbit.
  Pads must cover tracks, tracks must cover pours, and the walls of vias must
  stay evenly gold. Check both faces. The GLB offsets above pours must
  be 6.35 µm for tracks, arcs and copper lettering and 12.7 µm for pads.
  Verify that undrilled vias keep their diameter and STEP keeps the
  original copper height.
- Turn off **Show solder** on both examples and inspect the exposed pads and
  component terminals. Check the PNG. Hide and restore components, change the
  preset and reopen the ZIP. Solder must remain off until enabled. A project
  without the setting should show solder.
- Confirm the 3D worker loads only after opening the tab. Replace a board
  during loading and check the new board keeps its own components.
- On both demos, inspect the top, bottom and isometric views and change
  colors, lights, shadows, background, visibility, zoom and language.
  Check the PNG after all parts load. Check both ZIP restore and return to 2D.
- Confirm the Altium sample can copy the original PcbDoc material colors.
  Tracks must then lie under the solder mask, as in ECAD Forge. Each of the
  four color tiles must show them in copper color again. Toggle **Tracks under
  solder mask** with either palette, change the solder mask and check the
  tint, the PNG, a GLB export and a reopened project ZIP. In the KiCad and
  Altium profiles the switch is off. Turning it on continues in Manual.
  Check a browser without WebGL 2 retains a working 2D tab.
- Compare both assemblies with ECAD Forge, including the RP2040 pin headers,
  USB connector, crystal and empty R1 footprint. Check 29 populated RP2040
  positions and 38 NodeMCU references. Restore the project ZIP and repeat.
- Cancel an export, then save STEP and GLB with and without parts. Open both
  files in independent readers. Compare dimensions in millimeters, physical
  orientation and colors. Check no model requests leave the local origin.
- Rotate a phone viewport, expand the view and return to 2D. Check that the
  initial view fits automatically and that user zoom is retained.

## Consent checks

Use a fresh browser context. Verify no tracker request precedes a choice.
Decline, reload, open **Analytics settings** and change the choice. Confirm
that local development still makes no tracker request. Test the production
origin with network interception and a mock tracker to avoid collecting
test traffic. Verify that withdrawal stops new reporting in both tabs even
if the script download was still pending. Repeat with storage blocked.

## Deployment checks

Inspect `.deploy-src/` for the application, worker, shared chunks, legal
pages, styles, demo assets, licenses and Apache cache policy. Serve the
artifact over HTTP and verify that the browser resolves all modules without
a `node_modules/` directory. After deployment compare the footer version
with `/api/app-meta` and the package manifest.
