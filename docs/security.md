<!--
SPDX-FileCopyrightText: 2026 André Fiedler
SPDX-License-Identifier: CC-BY-SA-4.0
-->

# Security and privacy

## Board data

The browser reads files selected through a file or folder picker or dropped on
the page. It parses KiCad and Altium boards and unpacks ZIP archives in memory.
Opening, styling and exporting a board do not upload its source to PCB Styler.
Large archives can consume significant memory. Only open designs and archives
from sources you trust.

A **Project ZIP** includes the original board and JSON settings. Anyone with
the ZIP can read that design. Review exported images for sensitive labels or
component references before sharing them.

WebMCP exposes the active board's file name, state, controls and SVG or PNG
output to compatible clients. The optional polyfill loads from the same origin.
Review your browser assistant's permissions before opening confidential work.
See the [tool list](webmcp.md) for what each call returns.

## Links

The page address describes the open board and its view. Anyone who receives it
can read these details. The board source is never part of it.

- The query names an example or a file on GitHub, the view and the references
  of highlighted parts. The web server receives it when the page loads.
- The fragment after `#` holds the name of a local board file, badge texts,
  custom colors and long selections. Browsers do not send this part to the web
  server. With analytics enabled, the tracker sends page addresses without the
  query and the fragment.
- Every value of a link is checked before use. Badge ids are assigned again,
  texts are escaped and damaged settings fall back to the basic view.
- A link can only download `.kicad_pcb` and `.PcbDoc` files. The app always
  requests them from `https://raw.githubusercontent.com`, whatever host the
  link names, without a referrer. Other addresses are rejected.

## Browser storage

The app records preferences in local storage when it is available.

| Key                               | Purpose                                          |
| --------------------------------- | ------------------------------------------------ |
| `pcb-styler.theme`                | Light or dark interface                          |
| `pcb-styler.locale`               | German or English                                |
| `pcb-styler.analytics-consent.v1` | Explicit analytics choice, `granted` or `denied` |

Clearing site data resets these preferences. With storage blocked, the current
tab can still accept or decline analytics. A future visit asks again.

## Network access

- The app downloads its bundles, inline icons, styles, legal documents and
  examples from the same origin. The local Express server exposes app assets,
  health and version information. The deployed version endpoint uses PHP.
- Opening a link to a board on GitHub downloads that file from
  `https://raw.githubusercontent.com`. GitHub receives the usual connection
  data. Without such a link the app does not contact GitHub.
- Only a grant on `https://pcb-styler.app` enables the optional tracker at
  `https://analytics.andrefiedler.de/tracker.js`. It can send page and referrer
  details, interaction counts, usage duration, error diagnostics and a device
  fingerprint to `https://analytics.andrefiedler.de/v1/collect`. It uses no
  analytics cookies.
- Reopen **Analytics settings** in the footer to withdraw consent. The client
  stops future reporting, including pending fingerprint work, without
  reloading the editor. Tabs sharing local storage synchronize the decision.
  Requests already sent cannot be recalled.
- Email, GitHub and Mastodon links leave the app when followed. See the
  [privacy policy](https://pcb-styler.app/privacy.html) for details.

## Deployment

Keep `FTP_SERVER`, `FTP_USERNAME` and `FTP_PASSWORD` in GitHub Actions secrets.
Keep credentials and environment files out of the repository, browser bundles
and static deployment directory.
