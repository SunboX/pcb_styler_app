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
- Select companion files alongside the board or include them in the project
  folder, a ZIP or a nested `models.zip`. Use STEP, WRL or a self-contained
  GLB for local components. Only matching models are saved in the project.
  A ZIP can contain up to 10,000 relevant entries and 256 MiB of expanded data.

Use **Help** in the header for a quick guide. You can switch between English
and German and change the light or dark interface independently of the board's
colors.

## Style the drawing

1. In **Manual**, select **Copper**, **Jade**, **Sapphire** or **Graphite**
   from the same color tiles as in 3D. **Custom colors** appears when the
   edited layers no longer match a preset. **Default** gives
   a dark board with grey pads and silkscreen. Routing details start hidden
   in this scheme. The **KiCad** and **Altium** presets show routing on both
   sides. A legend lists the profile colors. Switch back to **Manual** to
   resume editing your own layers.
2. In **Manual**, use the eye beside a layer to change its visibility. Edit fill color,
   opacity, border color and width where available. Pad holes and via holes
   have independent controls.
3. Choose **Front** or **Back** to see either side of the board. The minus
   and plus buttons change the zoom from 25% to 2000%. As in ECAD Forge, you
   can also scroll or pinch to zoom at the pointer. Drag with the mouse to move
   the board, or with one finger after zooming. Press the percentage to fit the
   board.
   Expand the canvas to use the available screen, then press the same control
   again or use **Escape** to return to the editor.
4. Hover over a component to inspect it. Click to keep a highlight or click it
   again to remove it. Pick the highlight color or use **Clear** to remove all
   highlights.
5. Choose **Add badge** to create a numbered callout. Drag it into place,
   edit its text or rotate it. Longer labels become rounded pills. The badge
   controls adjust text and border color, scale and shadow.

## Work in 3D

1. Open a board, then select **3D**. Drag to orbit in **Isometric** or pan in
   **Top** and **Bottom**. Scroll, pinch or use the zoom buttons. Fit restores
   the chosen camera preset.
2. Both tabs offer **Manual**, **KiCad** and **Altium**. With **Link with 2D**
   on, switching profiles in either tab changes both views. Switch it off for
   independent profiles. The fixed profiles use the corresponding copper
   colors on each side. Return to **Manual** to restore your own materials.
   When you open an unstyled KiCad board, 3D starts with the solder mask
   color from its stackup if available. Otherwise it starts with Copper.

    Choosing a 3D color tile or editing a board material switches to independent
    manual colors. Each tile sets a matching **Substrate** color for cut edges
    and exposed laminate. Changing the solder mask adjusts this shade until you
    override it. Zoom in on a cut edge to see the tint of the nearby solder
    mask and covered pours fade into the core. Enable **Link with 2D** to
    follow the drawing again.

3. Choose **Use board colors** to restore a KiCad board's solder mask and
   covered copper. The front color applies to both sides, with the back
   color as a fallback. For Altium boards, **Use board colors**
   copies its solder mask, copper and core colors into the 3D palette.
   This differs from the Altium 2D editor profile. To use the underside
   mask, select **Bottom** before copying. The zone tint is derived.
   **ECAD Forge green** reproduces the standard green KiCad preview for boards
   without saved colors.

    **Tracks under solder mask** covers tracks and copper zones as in ECAD
    Forge. Both then show a lighter tint of the solder mask, and their color
    fields are locked. **Use board colors** and **ECAD Forge green** switch it
    on. The four color tiles and **Link with 2D** switch it off and show the
    copper color. You can change it at any time without losing your colors.

4. Adjust brightness, light direction, elevation and warmth. Toggle shadows
   or adjust strength and softness. **Reset** restores the lighting and shadow
   defaults. A custom background stays the same when switching the interface
   theme. On a phone, choose **Colors** or **Lighting** below the board.
5. In **Colors**, switch off **Show solder** to inspect pins, pads and
   component terminals without the generated joints. Solder starts on.
   Hiding components temporarily disables the switch and preserves your
   choice. The project ZIP saves it and the 3D PNG shows the selected finish.
   STEP and GLB omit generated solder in either setting.
   Under **Individual models**, toggle a model to inspect the rest of the
   component. For example, hide a cell while keeping its holder visible.
   These controls appear when a part has multiple loaded model files or
   placements. Their settings affect this view and the 3D PNG. They reset
   when you reopen the board. STEP, GLB and the project ZIP keep all models
   when **Show components** is enabled.
6. The 3D view uses WebGL 2. Component geometry comes from local files or
   embedded models. Missing models can appear as simplified packages. The
   viewer does not request referenced files from the internet. Hide components
   to inspect the copper or return to **2D** if WebGL is unavailable.
7. Click or tap a part to highlight it. Select more parts to mark a group.
   Tap again to remove a highlight or clear the whole selection. With parts
   hidden, select a footprint on the board to see its outline.
8. Face the side you want to label and choose **Add badge**. Drag the badge
   into place and adjust its text, angle and size. On a phone, open **Annotate**
   below the 3D view. Both editors share badge positions and highlight colors.

## Save and share

| Download    | Contents                                                           |
| ----------- | ------------------------------------------------------------------ |
| SVG         | Vector drawing of the current view with highlights and badges      |
| 2D PNG      | Raster image with a transparent background outside the board       |
| 3D PNG      | Current camera view, including the selected background and shadows |
| STEP        | Faceted CAD assembly in millimeters, with the selected components  |
| GLB         | Binary glTF assembly in meters, with materials and a preset camera |
| Project ZIP | Original board, referenced local models and `settings.json`        |

**Highlights and badges in STEP and GLB** is on by default. Both formats carry
the highlight color on selected parts and raised labels on both sides. A hidden
part gets a thin outline instead. These extra solids can change the overall
dimensions. Turn off this option for clearance checks or a clean assembly.
The switch leaves the editor and PNG unchanged. A 3D PNG shows the visible
side with its badges and persistent highlights.

Switch off **Show components** as well to export a bare board. **Cancel** stops
the conversion. The STEP writer can use triangulated AP242 surfaces on complex
boards and uses one color for the substrate. GLB keeps a separate edge color.
For the exact lighting, shadows and background, use PNG. The RP2040 models are
simplified illustrations. Check clearances against the manufacturer's data.

Save a project before closing the tab, reloading or replacing the board. Reopen
the ZIP through **Open file** to restore the side, render preset, layer settings,
highlights, badges, badge style, models and 3D settings. The ZIP does not store
the camera. Share an image if the recipient should see only the drawing. A
project ZIP discloses the underlying design and the included model files.

## Share a link

The address of the page always describes the current view. Copy it from the
address bar, bookmark it or reload the page to return to the same place. It
covers the open tab, the board side, the 3D camera preset, the phone panel,
the profile, colors, layers, lighting, highlighted parts and badges. Zoom, a
freely rotated camera and running downloads are not part of it.

| Board                          | What the link does                                       |
| ------------------------------ | -------------------------------------------------------- |
| RP2040 Minimal, NodeMCU ESP12  | Opens the example with the view                          |
| Public board on GitHub         | Downloads the board from GitHub and opens it             |
| Local file, folder or ZIP file | Asks for the board file by name, then restores your view |

A link never contains the board itself. For a local design, send the board or a
**Project ZIP** as well. To link a board on GitHub, add the address of its
`.kicad_pcb` or `.PcbDoc` file:

```text
https://pcb-styler.app/?url=https://github.com/owner/repo/blob/main/board.kicad_pcb
```

The links use the names known from ECAD Forge where both apps offer the same
choice. You can also write them by hand.

| Parameter       | Values                                                          |
| --------------- | --------------------------------------------------------------- |
| `demo`          | `kicad` or `altium`                                             |
| `url`           | Board file on `github.com` or `raw.githubusercontent.com`       |
| `github`, `ref` | `owner/repo/path/board.kicad_pcb` and a branch, tag or commit   |
| `view`          | `2d` or `3d`                                                    |
| `side`          | `back`                                                          |
| `camera`        | `top` or `bottom`                                               |
| `panel`         | `lights` or `annotations`, for the 3D controls on a phone       |
| `profile`       | `kicad` or `altium`                                             |
| `scheme`        | `copper`, `jade`, `blue`, `graphite` or `default`               |
| `component`     | Reference such as `U3`. Repeat it to highlight several parts    |
| `#document`     | Name of a local board file                                      |
| `#edits`        | Badges and custom settings in compressed form, added by the app |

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
