<!--
SPDX-FileCopyrightText: 2026 André Fiedler
SPDX-License-Identifier: CC-BY-SA-4.0
-->

# PCB Styler Specification

## 1. Scope

PCB Styler turns KiCad and Altium boards into annotated, exportable assembly
drawings and 3D assemblies in the browser. Version 1.3.0 shares highlights
and badges across both views and includes them in optional annotated CAD
exports. The application works without an account or analytics consent.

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
   on a trackpad zooms the board around that point, not the page. Scrolling
   zooms at the pointer with the step and limits of ECAD Forge. The spot below
   the pointer stays in place at every size, without centering or edge limits.
   The mouse, or one finger after zooming, moves the board. Viewport zoom does
   not change the board geometry or exported drawing.

## 3. Style and annotate

1. The default **Manual** scheme shows board shape, grey pads, pad drills
   and silkscreen with routed copper, zones, vias and via drills initially
   hidden. Both tabs offer the same four color tiles under **Manual**.
   In 2D keep **Default** and indicate custom layer styles. The **KiCad**
   and **Altium** presets show a fixed palette for both board formats.
   Preserve manual colors when switching. Board legends keep the font size,
   family and weight of the board file in every profile and in exports.
2. Use an eye control for layer visibility. Offer fill color, opacity,
   border color and width where applicable. Keep pad and via drill controls
   separate. Reflect changes in the preview and exported images. In 2D,
   only Edge.Cuts draws the board contour. Hiding it leaves the board
   fill intact and removes the entire stroke in preview, SVG and PNG.
3. On desktop, place style controls to the left of the board and annotations
   and exports to its right. On smaller screens keep the board and all
   controls reachable. Show component details on hover. Clicking a component
   toggles a persistent highlight. Allow changing its color and clearing all
   highlights.
4. Number new badges starting at 1. Support editing text, dragging, rotation
   and removal. Longer labels use a pill shape. Badges use the highlight
   fill and share text and border color, scale and adjustable shadow.

## 3.1. Inspect in 3D

1. Open the same board in 3D on demand. Retain the 2D drawing, annotations
   and zoom. Offer top, bottom and isometric views, component visibility,
   orbit, zoom and fit. Keep 2D accessible if WebGL 2 fails.
2. Offer the same **Manual**, **KiCad** and **Altium** switch in both views.
   Share the profile while linked and restore independent selections from ZIP.
   Offer solder mask, tracks, pours, substrate and background. Match the
   substrate to each scheme and refresh all exposed edges. Where available,
   copy Altium material colors from the original board. Tint cut edges
   from the nearby mask and covered pours while preserving the core color.
   In the 3D view and PNG, keep the perimeter free of added strokes and
   show only the silkscreen on the side facing the camera. Show tracks
   completely on top of the pours that they cross, as in 2D.
   Offer **Tracks under solder mask** to tint tracks and pours like the mask,
   as in ECAD Forge. Switch it on with the PcbDoc and ECAD Forge colors and off
   with the four schemes. For an unstyled KiCad file with a recognized mask,
   use its color on both sides and enable covered copper. Prefer the front
   mask when the two sides differ. Preserve explicit style choices and use
   the existing defaults for files without a recognized color.
   Apply it to PNG, STEP and GLB and keep it in the ZIP.
3. Update brightness, direction, elevation, warmth, shadow strength and
   softness without resetting the camera. Allow disabling shadows.
4. Keep renderer, helpers and workers on the app origin. Do not fetch
   external model references. Enable 3D downloads after the last model loads.
   Resolve companion models from local files, directories and archives.
   Keep the RP2040 demo aligned with ECAD Forge, including its ten local
   package models and its unpopulated resistor.
   Keep the full inverted letters on each face, including below separator
   lines. Preserve the same placement and height in preview and assembly
   exports. Select and export each part independently when references repeat.
5. Offer **Show solder** below **Show components**. Default to on for new
   boards and older projects. Switch only generated joints in the 3D view
   and PNG. Keep the setting in the ZIP and while components are hidden.
   Preserve pads, pins, camera position and STEP and GLB output.

6. Share highlights and badges between 2D and 3D. A click or tap toggles
   a component. Dragging the camera or pinching must preserve selection.
   Place badges on the camera-facing side, allow dragging, text, rotation
   and style edits, and keep each badge anchored when zooming or orbiting.
   Expose these controls on desktop and mobile.

7. Show **Individual models** for each component with at least two loaded
   placements. Toggling one must preserve the others, including placements of
   the same file. Retain the choice across tab changes and the global switch.
   Apply it to the 3D preview and PNG only. Clear it on board replacement.

## 4. Export and restore

1. Export stand-alone SVG and transparent PNG of the 2D view, including
   its colors, persistent highlights and badges.
2. Export a Project ZIP containing the board, local models and JSON settings.
   Reopening it restores the board, side, render preset, layer settings,
   highlights, badges, badge style and 3D settings. Accept older archives.
   Export the visible 3D camera view with lighting and background as PNG.
3. Export STEP and GLB assemblies with physical dimensions, selected colors
   and visible components. Include highlighted parts and badge solids from
   both sides by default. A single switch excludes both from STEP and GLB
   without affecting the editor or PNG. Save this choice in the project ZIP.
   Omit transient hover from all downloads. Allow cancellation and report
   conversion failures.
   In GLB files, show pads over tracks and tracks over pours without mixed
   colors in common viewers. Keep plating visible inside drilled vias and
   preserve the diameter of undrilled vias. Keep STEP dimensions exact.
4. Keep the page address in step with the open board, tab, side, camera
   preset, phone panel, profile, colors, lighting, highlights and badges.
   Opening the address restores them. Use the parameter names of ECAD Forge
   where both apps share a choice. Load the examples and public GitHub boards
   directly. Ask for a local file by name and apply the view only to that file.
   Never place board data in the address. Keep file names, badge texts and
   custom settings in the fragment. Check every value and download boards
   from GitHub only.
5. On permitted secure pages expose the twelve [WebMCP tools](../docs/webmcp.md)
   for board state, styling, annotations and 2D image export. Prefer
   `document.modelContext`, support the older navigator API and load the local
   polyfill only when needed. Respect policy denials. Missing APIs and failed
   registrations must leave the app usable. Retrying registration must preserve
   existing tools. Reject invalid or already cancelled calls before editing.
   Report the active view, visible side and board units. Return images directly
   to the caller without starting downloads or uploading files.

## 5. Interface and privacy

1. Provide English and German, light and dark modes and in-app help. Remember
   language and theme where browser storage is available. The interface
   theme must not alter exported board colors.
2. Show the runtime version, email, GitHub, Mastodon and analytics settings
   in the footer alongside the translated German hosting notice and flag. The bilingual imprint (`/impressum.html`), terms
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

- Before JavaScript runs, the home page exposes a large social preview with
  a public 1200 × 630 PNG and matching Open Graph and Twitter descriptions.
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
