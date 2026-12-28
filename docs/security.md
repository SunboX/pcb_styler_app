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

Browsers with WebMCP support can expose the active board's state, controls and
SVG or PNG output to an authorized browser assistant. Review that assistant's
permissions before opening confidential work. See the [tool list](webmcp.md).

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
