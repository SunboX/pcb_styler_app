// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import assert from 'node:assert/strict'
import test from 'node:test'
import { WebMcpBridge } from '../src/integrations/WebMcpBridge.mjs'

/** Provides one secure document to the real package and closes its task ports. */
function installTestPage(t) {
    const view = new EventTarget()
    view.top = view.parent = view
    view.length = 0
    view.origin = 'https://board.test'
    class Document {
        /** The window that owns this document. */
        get defaultView() {
            return view
        }
    }
    view.document = new Document()
    class TestChannel extends MessageChannel {
        /** A real channel that cannot hold the test runner open after disposal. */
        constructor() {
            super()
            t.after(() => {
                this.port1.close()
                this.port2.close()
            })
        }
    }
    const globals = {
        Document,
        document: view.document,
        isSecureContext: true,
        MessageChannel: TestChannel
    }
    for (const key of [
        ...Object.keys(globals),
        'ModelContext',
        'Tool',
        'ToolActivatedEvent',
        'ToolCancelEvent'
    ]) {
        const previous = Object.getOwnPropertyDescriptor(globalThis, key)
        t.after(() => {
            if (previous) Object.defineProperty(globalThis, key, previous)
            else delete globalThis[key]
        })
    }
    Object.assign(globalThis, globals)
    // Node 20 lacks the Promise helper used by current browsers.
    if (!Promise.withResolvers) {
        Promise.withResolvers = () => {
            const result = {}
            result.promise = new Promise((resolve, reject) =>
                Object.assign(result, { resolve, reject })
            )
            return result
        }
        t.after(() => delete Promise.withResolvers)
    }
}

test('the packaged WebMCP fallback discovers, calls and unregisters the editor tools', async (t) => {
    installTestPage(t)
    const state = { app: 'PCB Styler', loaded: false }
    const bridge = new WebMcpBridge({
        controller: { getPublicState: () => state }
    })
    const result = await bridge.register()
    assert.equal(result.supported, true)
    assert.deepEqual(result.failed, [])
    const context = document.modelContext
    const tools = await context.getTools()
    assert.deepEqual(
        tools.map((tool) => tool.name).sort(),
        [...result.toolNames].sort()
    )
    const read = tools.find((tool) => tool.name === 'pcb_styler_get_state')
    assert.equal(read.origin, document.defaultView.origin)
    assert.equal(read.annotations.readOnlyHint, true)
    assert.deepEqual(JSON.parse(await context.executeTool(read, {})), state)
    bridge.dispose()
    assert.deepEqual(await context.getTools(), [])
})
