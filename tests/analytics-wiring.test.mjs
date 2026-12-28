// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const root = new URL('../', import.meta.url)

test('app binds analytics settings without loading a third-party script in HTML', async () => {
    const html = await readFile(new URL('src/index.html', root), 'utf8')
    const main = await readFile(new URL('src/main.mjs', root), 'utf8')
    assert.doesNotMatch(html, /analytics\.andrefiedler\.de/)
    assert.match(html, /id="analyticsSettings"/)
    assert.match(main, /initializeAnalyticsConsent\(/)
})

test('getting started docs include analytics site registration values', async () => {
    const docs = await readFile(
        new URL('docs/getting-started.md', root),
        'utf8'
    )

    assert.match(docs, /https:\/\/analytics\.andrefiedler\.de\/tracker\.js/)
    assert.match(docs, /pcb_styler_app/)
    assert.match(docs, /analytics_sites/)
})
