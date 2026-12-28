<!--
SPDX-FileCopyrightText: 2026 André Fiedler
SPDX-License-Identifier: CC-BY-SA-4.0
-->

# PCB Styler

[![AI-assisted PRs welcome](https://img.shields.io/badge/AI--assisted_PRs-welcome-brightgreen)](AI_POLICY.md)

[Open PCB Styler](https://pcb-styler.app/) to turn a KiCad or Altium board
into an annotated assembly drawing. The browser reads your design locally.
You can try the editor without an account or a board file.

## Try a board

1. Preview **Copper**, **Jade**, **Sapphire** or **Graphite** on the start page.
   Open **RP2040 Minimal** (KiCad) or **NodeMCU ESP12** (Altium) to apply the
   selected scheme to that example.
2. In **Manual**, pick a different scheme or adjust individual layers. Mark a
   component, add a numbered badge and drag it into position.
3. Export an **SVG** or a transparent **PNG**. To keep editing later, download
   a **Project ZIP**. It includes the source board and your settings.

For your own design, open a `.kicad_pcb`, `.PcbDoc`, project folder or ZIP.
Open local models alongside the board to see the assembled PCB. Switch between
**KiCad** and **Altium** to inspect both sides in familiar editor colors. Use
zoom, fit and expand on desktop and mobile.

Open **3D** for a rotatable board. Adjust its materials, move the light and
tune the shadows. Click components to highlight them and drag badges onto
either side. Both views share your annotations. Save the camera view as PNG
or export **STEP** and **GLB** with or without annotations. A project ZIP
keeps your settings and referenced local models. The 3D tab uses WebGL 2
and loads its renderer on demand.

The address of the page follows the open board, tab, side, camera, colors and
annotations. Copy it to [share the view](docs/getting-started.md#share-a-link)
of an example or a public board on GitHub.

The header offers help, German and English, and light and dark themes. The
footer provides legal information and analytics settings. Optional usage
analytics start only after consent on the production site. The app serves
its icons, example boards and browser libraries from its own origin.

## Run locally

Use Node.js 22 and npm in a checkout of this repository.

```bash
npm ci
npm start
```

Open [localhost:3001](http://localhost:3001/). Set `PORT` to change the port.

## Test and build

```bash
npm test
npm run check:legal
npm run build:static
```

The development server and static build use esbuild for the app, legal
pages and render worker. The static build writes the Apache site to `.deploy-src/`.
On pushes to `main`, the FTP workflow deploys changed frontend assets, the PHP
API, documentation and the package manifest. The deployed frontend uses the
bundles and needs no copy of `node_modules/`.

## Documentation

- [Opening, styling and saving boards](docs/getting-started.md)
- [Architecture](docs/architecture.md)
- [Testing and release checks](docs/testing.md)
- [WebMCP integration](docs/webmcp.md)
- [Security and privacy](docs/security.md)
- [Troubleshooting](docs/troubleshooting.md)
- [Search indexing](docs/search-indexing.md)
- [Product specification](spec/web-app-specification.md)

## License

Copyright © 2026 André Fiedler. The application source uses [AGPL-3.0-or-later](LICENSE).
For other licensing options, see the [commercial license notice](COMMERCIAL-LICENSE.md).
The deployed site includes [bundled software licenses](https://pcb-styler.app/licenses.txt).
Project documentation and non-code media use
[CC-BY-SA-4.0](LICENSES/CC-BY-SA-4.0.txt) unless otherwise marked.

See [NOTICE.md](NOTICE.md) and the [example and icon notices](src/demo/NOTICE.md).
RP2040 Minimal and the derived artwork use BSD-3-Clause. Its component models
from the KiCad library use CC-BY-SA-4.0. NodeMCU ESP12 and the bundled Tabler
icons have separate MIT notices. Keep the corresponding
notices with redistributed assets.

Commercial licensing contact — [mail@andrefiedler.de](mailto:mail@andrefiedler.de)
