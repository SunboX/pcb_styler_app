// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import assert from 'node:assert/strict'
import test from 'node:test'
import { WebMcpRuntime } from '../src/integrations/WebMcpRuntime.mjs'

/** Creates an isolated secure page with an observable local fallback. */
function createPage() {
    const document = {}
    const page = {
        document,
        navigator: {},
        isSecureContext: true,
        imports: 0,
        fallback: { registerTool: () => {} },
        /** Resolves against the same environment after each change. */
        resolve() {
            return WebMcpRuntime.resolve(page, {
                importer: async () => {
                    page.imports++
                    return {
                        installWebMCP: () => {
                            document.modelContext = page.fallback
                        }
                    }
                }
            })
        }
    }
    return page
}

test('a document context takes precedence over the early navigator API', async () => {
    const page = createPage()
    const native = { registerTool: () => {} }
    const legacy = { registerTool: () => {} }
    page.document.modelContext = native
    page.navigator.modelContext = legacy
    assert.equal(await page.resolve(), native)
    delete page.document.modelContext
    assert.equal(await page.resolve(), legacy)
    assert.equal(page.imports, 0)
})

test('explicit tools denial prevents access to native, legacy and packaged runtimes', async () => {
    for (const key of ['permissionsPolicy', 'featurePolicy']) {
        const page = createPage()
        page.document[key] = {
            features: () => ['tools'],
            allowsFeature: (feature) => feature !== 'tools'
        }
        assert.equal(await page.resolve(), null)
        page.document.modelContext = { registerTool: () => {} }
        page.navigator.modelContext = { registerTool: () => {} }
        assert.equal(await page.resolve(), null)
        assert.equal(page.imports, 0)
    }
})

test('unrecognized or unreadable policy leaves the registration decision to the runtime', async () => {
    const page = createPage()
    const native = { registerTool: () => {} }
    page.document.modelContext = native
    page.document.featurePolicy = {
        features: () => ['tool-composition'],
        allowsFeature: () => false
    }
    assert.equal(await page.resolve(), native)
    page.document.featurePolicy.features = () => {
        throw new Error('Unsupported')
    }
    assert.equal(await page.resolve(), native)
    assert.equal(page.imports, 0)
})

test('a secure page without a browser API loads its fallback once', async () => {
    const page = createPage()
    assert.equal(await page.resolve(), page.fallback)
    assert.equal(await page.resolve(), page.fallback)
    assert.equal(page.imports, 1)
})

test('unavailable browser, insecure page and partial API skip installation', async () => {
    assert.equal(await WebMcpRuntime.resolve({}), null)
    const page = createPage()
    page.isSecureContext = false
    assert.equal(await page.resolve(), null)
    page.isSecureContext = true
    page.document.modelContext = { registerTool: false }
    assert.equal(await page.resolve(), null)
    assert.equal(page.imports, 0)
})

test('missing chunks and blocked context access are nonfatal', async () => {
    const page = createPage()
    const result = await WebMcpRuntime.resolve(page, {
        importer: async () => {
            throw new Error('No network')
        }
    })
    assert.equal(result, null)
    Object.defineProperty(page.document, 'modelContext', {
        get: () => {
            throw new DOMException('Denied', 'SecurityError')
        }
    })
    assert.equal(await page.resolve(), null)
    assert.equal(page.imports, 0)
})
