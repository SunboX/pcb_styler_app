<!--
SPDX-FileCopyrightText: 2026 André Fiedler
SPDX-License-Identifier: CC-BY-SA-4.0
-->

# Architecture

PCB Styler supports KiCad and Altium as first-class board sources. Direct
KiCad `.kicad_pcb` files, direct Altium `.PcbDoc` files, ZIP archives
containing either board format, and PCB Styler project ZIP archives all enter
the same local browser pipeline.

## Runtime Modules

- `src/index.html`: static app shell with left setup sidebar, center viewer, right annotation/export sidebar, legal footer, analytics preferences, and DOM anchors.
- `src/main.mjs`: bootstrap and dependency wiring.
- `src/ui/StylerShell.mjs` connects the landing page to the editor, including local examples, theme, language, help, palette selection and zoom.
- `src/ui/ViewportZoom.mjs` is a free camera with the limits and the wheel step of ECAD Forge. It zooms from the buttons, scrolling, touch pinches and trackpad gestures, and moves the board with the mouse or one finger. The spot below the pointer stays in place at every size. The board is never centered or held at an edge while zooming. A running gesture uses a CSS transform. Its result then moves into the custom properties `--scale`, `--board-x` and `--board-y`, which are relative to the viewport size.
- `src/core/BoardSources.mjs` lists the boards that a link can open: the bundled examples and single board files on GitHub.
- `src/core/ViewLink.mjs` reads and writes the page address. `src/ui/LinkState.mjs` connects it to the state, the tabs and the browser history.
- `src/ui/StylePresets.mjs` maps each named palette to editable layer settings. Project archives store those ordinary settings so older project files remain compatible.
- `src/AnalyticsConsent.mjs` gates optional production analytics behind the visitor’s choice.
- `src/legal/LegalDialogController.mjs` opens standalone legal documents inside the editor. Each page has an independent, lightweight module and stylesheet.
- `src/AppController.mjs`: file loading, state updates, side switching, hovered component lookup, and export actions.
- `src/core/BoardFileLoader.mjs`: format-aware board loading for direct files and ZIP-contained boards.
- `src/core/AppState.mjs`: normalized state container with subscriptions.
- `kicad-toolkit`: KiCad S-expression parsing, board model extraction, direct `.kicad_pcb` and `.zip` loading, geometry helpers, stroke-font primitives, and base SVG rendering.
- `altium-toolkit`: Altium `.PcbDoc` parsing and deterministic PCB SVG rendering.
- `src/integrations/WebMcpRuntime.mjs` selects a permitted browser provider or loads the bundled WebMCP polyfill on demand.
- `src/integrations/WebMcpBridge.mjs` owns the [WebMCP tool catalog](webmcp.md), validates calls and manages registration for the active editor.
- `src/ui/BadgeControls.mjs`: badge list, style controls, and SVG drag handling.
- `src/ui/BoardSvgRenderer.mjs`: format-aware renderer routing for KiCad and Altium PCB models.
- `src/ui/PcbSvgRendererDecorator.mjs`: shared app-owned SVG decoration pipeline for render palette styling, component highlights, badge overlays, and SVG attribute helpers.
- `src/ui/KicadPcbSvgRenderer.mjs` and `src/ui/AltiumPcbSvgRenderer.mjs`: thin format-specific wrappers that call native toolkit drawing implementations and provide class mappings, component geometry, and insertion points to the shared decorator.
- `src/ui/AppView.mjs`: DOM binding, status updates, fixed hovered component information, and SVG/PNG/project ZIP downloads.
- `src/server.mjs`: local static server, dependency serving, and metadata endpoints.
- `src/BrowserBundle.mjs` builds local ESM entry points and shared chunks with esbuild.
- `src/ServerAssetVersioner.mjs`: static asset URL rewriting for deploy artifacts.
- `src/StaticDeployBuilder.mjs`: Apache/shared-hosting artifact builder.
- `scripts/build-static-deploy.mjs`: CLI wrapper that writes `.deploy-src/`.
- `api/app-meta.php`: PHP fallback for deployed app version metadata.

## Data Flow

1. The user opens or drops files.
2. `AppView` passes the file list to `AppController`.
3. `BoardFileLoader` reads browser `File` objects into named byte entries, routes direct `.PcbDoc` files to `altium-toolkit`, extracts PCB Styler project settings with the app-local `ProjectArchive`, routes KiCad files and KiCad project ZIPs to `kicad-toolkit`, and falls back to `.PcbDoc` entries inside ZIP archives when no KiCad board is present.
4. `KicadProjectLoader` from `kicad-toolkit/extensions` reads either a direct `.kicad_pcb` file or the first board entry inside a `.zip`.
5. `AltiumParser` from `altium-toolkit/extensions` reads Altium `.PcbDoc` bytes from direct files or ZIP entries and returns the normalized Altium PCB model.
6. `AppState` stores the active board, text or binary board source, source filename and format, selected side, render preset, render layer styles, highlighted footprints, hover footprint, highlight color, badges, badge style, and status.
7. `BoardSvgRenderer` routes KiCad models to the app-local `KicadPcbSvgRenderer`, which calls `KicadPlainSvgRenderer.renderPcb` from `kicad-toolkit/extensions`, and routes Altium models to the app-local `AltiumPcbSvgRenderer`, which calls `altium-toolkit`'s base `PcbSvgRenderer`; both wrappers then pass toolkit SVG output through `PcbSvgRendererDecorator` with format-specific class and geometry adapters.
8. `AppController` derives compact hovered component information from the active board and hover footprint id, then `AppView` inserts the SVG, delegates component click/hover events from shared footprint hit areas, renders the right-sidebar hover info panel, converts badge drags to board coordinates, updates the footer version node, and handles SVG/transparent-PNG/project ZIP download creation.
9. `WebMcpBridge` registers tools asynchronously while the app restores the view. Tools call public controller methods that reuse the same state updates as UI actions. Registration failures leave the editor available.

## Links to a view

The query uses the parameter names of ECAD Forge for the source, the tab, the
panel and components. ECAD Forge already links its GitHub boards with `url`.
The tab and the color scheme are always listed, other values only when they
differ from the initial view. Data that does not belong in server logs goes into the fragment: the name of a local
file and the `edits`, a deflated JSON object in URL-safe Base64. It contains
only the differences from the named color scheme.

`LinkState` waits 400 ms after the last change and then replaces the current
history entry. It writes immediately when the page loses focus, so the address
is current before anybody copies it. Hovering and status messages do not count
as changes.

`AppController.bindOpened` supplies the settings of a link while a board is
opened. They join the same state update as the board, so the first drawing
already shows them. `StudioTabs.restore` then selects the tab, the panel and
the camera, which is set before the first 3D frame. The settings pass through
the same normalization as those of a project ZIP.

A link to a local file waits until a board with this name is opened. Any other
board ends the wait. A link that cannot be loaded keeps its address, so
reloading the page tries again.

## Rendering Model

The KiCad toolkit renderer keeps KiCad millimeter coordinates in SVG viewBox space. KiCad's positive Y direction matches SVG's positive Y direction, so the front view can preserve board orientation without flipping. The back view mirrors the complete scene horizontally around the board center to match KiCad backside exports. Front footprint-local pads, text, and drawings use the footprint `at` position and rotation directly. Back footprint-local coordinates use KiCad's mirrored bottom-side transform, so local geometry rotates opposite the footprint angle before the side-level render transform is applied. Text parsing also preserves KiCad left/right/top/bottom justification so labels are anchored at their source `at` point. Copper tracks, vias, and filled zone polygons are parsed as board-level primitives and layered below pads and text. The KiCad toolkit SVG carries layer, material, and pad metadata. The KiCad wrapper supplies SVG class rules, footprint hit-area geometry, and the fixed editor presets to the shared decorator, which applies custom layer styling, selected and hovered component highlights, and badge overlays inside the toolkit-rendered scene.

The Altium parser requests the full `altium.view-model` for both views.
It supplies embedded fonts, explicit inverted text areas and original model
transforms. Components sharing a reference have separate toolkit keys for
2D and 3D selection. Altium drawing uses that native model and the
deterministic top-facing PCB SVG renderer as the base markup. The app-local
Altium renderer scopes that output under `.altium-output`, applies the shared
render palette to recovered board, copper, pad, via, pad drill, via drill, and
component classes through the same shared decorator used by KiCad. The Altium wrapper
adds only the recovered component geometry and group annotation adapters needed
for hit areas and highlight overlays. Altium source bytes are retained in state
so portable PCB Styler project ZIP export can preserve the `.PcbDoc` alongside
the same JSON UI settings used for KiCad projects.

Altium uses two paths for the same board shape. The lower path paints
only the fill. The upper path draws Edge.Cuts with round joins. The SVG
stores the join and width so the editor, SVG and PNG share one outline.
Manual mode defaults to 18 mil and both editor presets use 4 mil.

Altium legends carry their size, family and weight as SVG attributes. App
stylesheets must not set font properties on `.pcb-text`: a CSS rule wins over
these attributes, so the editor would differ from the board file and exports.

Both render paths omit redundant semantic JSON sidecars. The KiCad adapter
keeps one copy of each XML pad number. Before SVG or PNG export, the Altium
scene loses its HTML wrapper and receives the SVG namespace. This also applies
to exports produced via WebMCP.

For 2D PNG exports, `AppView` sets the SVG root's pixel dimensions to the
canvas size before decoding the image. This preserves the board proportions
in Firefox and leaves the downloadable SVG scalable.

## Server Endpoints

- `GET /api/health`: liveness check.
- `GET /api/app-meta`: app metadata from `package.json`.
- `GET /api/app-meta.php`: compatibility alias.
- `GET /licenses.txt` provides application and bundled dependency licenses.

## Deployment Model

The local server and static builds share the same browser entry points.
esbuild resolves the native toolkit extension APIs for the app and its module
worker. Shared code lives in content-hashed files under `/chunks/`. The legal
pages load `/legal/main.mjs` and their own stylesheet. Entry URLs and local
assets in HTML and CSS carry the package version as a cache key. The server
rebuilds the in-memory modules when a browser requests an entry module.

The FTP workflow runs `npm ci` and `npm run build:static` before uploading
`.deploy-src/` to the document root. This includes static assets, legal pages,
bundled modules, license notices and an Apache cache policy. Development
sources and `node_modules/` stay out of the artifact. The workflow retains
the separate deploy targets for `api/`, `docs/` and the root `package.json`
used by `api/app-meta.php`.

## Studio and editor colors

The 2D profiles use the [KiCad 10 default palette](https://github.com/KiCad/kicad-source-mirror/blob/10.0/common/settings/builtin_color_themes.h) and an approximation of the [Altium PCB editor palette](https://www.altium.com/documentation/altium-designer/preferences/pcb-editor#layer-colors). Altium's 2D profile belongs to the installation. Physical 3D colors in a PcbDoc are separate values. Both fixed profiles bypass manual visibility and opacity settings, preserving those settings for the next switch back.

`StudioControls` builds the same scheme tiles for both views. The 2D and 3D
profile switches share the active `renderPreset` while linked. When unlinked,
`studio.renderPreset` selects a separate 3D profile. Fixed profiles override
only the displayed materials, so both faces and the last manual palette
survive tab switches and project ZIP round trips. The common SVG outline
of a named scheme stays in 2D. In 3D the corresponding substrate uses a
darker tint of its mask. An explicit core color from a PcbDoc takes precedence.

`studio.coveredTracks` places tracks and pours under the solder mask.
`StudioSettings.materials` then replaces both copper colors with the tint from
`CoveredCopper`, for the controls, the viewer and assembly exports alike. The
stored colors stay unchanged. `CoveredCopper` follows the internal formula of
`pcb-scene3d-viewer`, which applies only to boards without editable copper
colors. A test compares both results. Fixed profiles ignore the setting because
they identify the copper layers by color.

The loader forwards the KiCad toolkit's CircuitJSON `solder_mask_color`
to `StudioSettings`. A fresh board with an authored mask starts with
independent 3D materials, including covered copper. Explicit schemes and
saved project settings take precedence. The file color action restores the
authored materials for either format.

`StudioModels` lists the placements returned by the viewer at completion.
The component key and model index identify a placement, even when two
filenames match. The viewer owns visibility for the active scene. The
current PNG captures the visible geometry. The standalone assembly worker
and project archive still receive the complete model set.

`StudioTabs` keeps the 2D canvas mounted and loads `BoardStudio` dynamically.
`BoardScene` reuses the parsed board. For KiCad it passes the toolkit's
CircuitJSON projection to the same 3D adapter as ECAD Forge. This keeps
paste apertures distinct from copper pads. The Altium preparator uses the
full native document, including embedded models and inverted text metrics.
`ModelAssets` resolves file references from the selection or
archive and hands off localized model bytes. RP2040 uses the eleven
STEP models in `demo/models.zip`. The unpopulated R1 remains empty.
`pcb-scene3d-viewer` handles geometry, embedded STEP and companion models,
orbit controls and the GPU lifecycle. `BrowserBundle` packages Three.js,
Trislate and the worker entry points on the same origin. Model URL fetching
is disabled. A generation counter rejects late results after file changes.

The viewer's module factory supplies a per-view Three.js scene and controls.
`StudioAppearance` updates generated materials and both directional lights
without rebuilding the scene. The runtime fits the board and visible
components until the user moves the camera. The viewer owns static body,
solder and model visibility, including parts arriving after a toggle.
The mask rims and laminate walls define the board perimeter. The viewer
shades them using the live mask and nearby covered pour colors on each face.
`StudioAppearance.palette` requests independently editable materials for
tracks and pours, even when both colors start out identical. The viewer then lifts covered tracks slightly above the pours, so
both can take any color later without mixing in the depth buffer.
The viewer draws silkscreen only on the face towards the camera, so raised ink on
the opposite side stays behind the edge during rotation and PNG export.
The canvas drop shadow follows the projected light.
PNG export waits for the model completion event, renders synchronously
and composites the current backdrop and shadow. The ZIP stores validated
`studio` settings. A link stores the camera preset. Camera pose, generated meshes and GPU resources stay local.

The two tabs share one set of annotation controls and one project state.
`StudioPointer` separates component taps and badge drags from orbit gestures.
`StudioFootprints` maps model owners to the source IDs. `StudioHighlights`
tints the selected meshes or draws an outline over a bare footprint.
`StudioBadges` projects source coordinates onto the visible face and inverts
that projection during dragging. It composites the same SVG over a 3D PNG.
While 3D is active, the 2D worker defers redraws until the user returns.

`AssemblyJob` starts a single-use module worker for each STEP or GLB download.
The worker uses the same prepared scene, local model data, visibility and
effective colors as the viewer. The library resolves placement and seating
directly from model geometry for both preview and export. Static solids
follow the assembly visibility setting. `StudioAssembly` uses the assembly builder and
writers from `pcb-scene3d-viewer`. It transfers the result buffer and model
warnings to the UI. Cancelling or opening another board terminates the worker.

For GLB only, `StudioAssembly` requests `separateCopperSurfaces` from
`PcbAssemblyGeometryBuilder` in `pcb-scene3d-viewer`. On both faces
the builder raises tracks, arcs and copper lettering by 0.25 mil above
pours and pads by 0.5 mil. It moves plating towards the original drill
axis, even if a cut splits the wall. Undrilled vias keep their diameter.
The app colors the resulting meshes and places annotations on them.
STEP uses the original dimensions for CAD measurements.

When `studio.exportAnnotations` is enabled, the worker receives the selected
part indices, badge data and colors. `AssemblyHighlights` colors the matching
model pieces. `AssemblyBadges` places closed solids above the local board and
component bounds on each face. `BadgeGlyphs` traces local font contours or
uses the bundled stroke font if a worker canvas is unavailable. The same
geometry goes to both writers. Hover and screen shadows stay out of the model.
