// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { LegalPageSync } from '../scripts/sync-legal-pages.mjs'
import { LegalDocuments } from '../src/legal/LegalDocuments.mjs'

/** Load a published text file without requiring the editor or a browser. */
function source(path) {
    return readFile(new URL(`../src/${path}`, import.meta.url), 'utf8')
}

test('published legal texts match their bilingual source and public provider details', async () => {
    await LegalPageSync.run({ check: true })
    const imprint = await source('impressum.html')
    const provider = JSON.parse(await source('legal/seller.json'))
    for (const value of [
        provider.legalName,
        provider.businessName,
        provider.address.street,
        provider.email,
        provider.vatId
    ])
        assert.ok(imprint.includes(value))
    assert.ok(imprint.includes('href="/licenses.txt"'))
    const altered = { ...provider, legalName: '<test> & "example"' }
    const rendered = LegalPageSync.render(LegalDocuments.all()[0], altered)
    assert.ok(rendered.includes('&lt;test&gt; &amp; &quot;example&quot;'))
    assert.ok(!rendered.includes('<test>'))
})

test('all four legal pages have readable fallback content and public links', async () => {
    const site = 'https://pcb-styler.app'
    const app = await source('index.html')
    const sitemap = await source('sitemap.xml')
    for (const slug of ['impressum', 'terms', 'privacy', 'refunds']) {
        const url = `/${slug}.html`
        const html = await source(`${slug}.html`)
        assert.ok(app.includes(`href="${url}"`))
        assert.ok(sitemap.includes(`<loc>${site}${url}</loc>`))
        assert.ok(html.includes(`href="${site}${url}"`))
        assert.ok(html.includes('href="/?privacy=analytics"'))
        assert.ok(html.includes('href="/styles/50-legal.css"'))
        assert.equal(html.match(/<script\b/g)?.length, 1)
        assert.match(
            html,
            /<script type="module" src="\/legal\/main.mjs"><\/script>/
        )
        assert.doesNotMatch(
            html,
            /ECAD Forge|Mollie|AppHub|\{\{provider\}\}|tracker\.js/
        )
        for (const lang of ['de', 'en']) {
            const section = html.match(
                new RegExp(
                    `<section[^>]*lang="${lang}"[^>]*>[\\s\\S]*?<\\/section>`
                )
            )?.[0]
            assert.ok(section?.includes('<h2>'))
            assert.doesNotMatch(section, /<section[^>]+hidden/)
        }
    }
})

test('privacy and cancellation pages disclose consent controls and local file handling', async () => {
    const privacy = await source('privacy.html')
    const refunds = await source('refunds.html')
    for (const copy of [
        'WebMCP',
        'analytics.andrefiedler.de',
        'Fingerprinting',
        'WebGL',
        'TDDDG',
        'Widerspruch',
        'Right to object'
    ]) {
        assert.ok(privacy.includes(copy))
    }
    for (const page of [privacy, refunds]) {
        assert.equal(page.match(/href="\/\?privacy=analytics"/g)?.length, 3)
    }
    assert.match(refunds, /keine\s+kostenpflichtige\s+Bestellung/)
    assert.match(refunds, /no\s+paid\s+orders/)
})
