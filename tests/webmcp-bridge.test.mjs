// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import assert from 'node:assert/strict'
import test from 'node:test'
import { WebMcpBridge } from '../src/integrations/WebMcpBridge.mjs'

test('WebMcpBridge registers PCB Styler tools with modelContext', async () => {
    const modelContext = new FakeModelContext()
    const controller = new FakeController()
    const bridge = new WebMcpBridge({ modelContext, controller })

    const result = await bridge.register()

    assert.equal(result.supported, true)
    assert.deepEqual(modelContext.toolNames, [
        'pcb_styler_get_state',
        'pcb_styler_set_side',
        'pcb_styler_set_render_preset',
        'pcb_styler_set_layer_style',
        'pcb_styler_set_highlight_color',
        'pcb_styler_toggle_component_highlight',
        'pcb_styler_clear_highlights',
        'pcb_styler_add_badge',
        'pcb_styler_update_badge',
        'pcb_styler_remove_badge',
        'pcb_styler_export_svg',
        'pcb_styler_export_png'
    ])

    assert.equal(
        modelContext.tools.get('pcb_styler_get_state').annotations.readOnlyHint,
        true
    )
    assert.equal(
        modelContext.tools.get('pcb_styler_export_png').annotations
            .readOnlyHint,
        true
    )
    assert.equal(
        modelContext.tools.get('pcb_styler_set_side').inputSchema.properties
            .side.enum[1],
        'back'
    )

    const stateResult = await modelContext.call('pcb_styler_get_state')
    assert.equal(stateResult.app, 'PCB Styler')

    const sideResult = await modelContext.call('pcb_styler_set_side', {
        side: 'back'
    })
    assert.equal(controller.actions.at(-1).name, 'setSide')
    assert.equal(controller.actions.at(-1).value, 'back')
    assert.equal(sideResult.side, 'back')

    const presetResult = await modelContext.call(
        'pcb_styler_set_render_preset',
        {
            preset: 'kicad'
        }
    )
    assert.equal(controller.actions.at(-1).name, 'setRenderPreset')
    assert.equal(controller.actions.at(-1).value, 'kicad')
    assert.equal(presetResult.renderPreset, 'kicad')

    const badgeResult = await modelContext.call('pcb_styler_add_badge', {
        text: 'A1',
        x: 10,
        y: 20,
        rotation: 45
    })
    assert.equal(badgeResult.badge.text, 'A1')
    assert.equal(badgeResult.badge.rotation, 45)

    const pngResult = await modelContext.call('pcb_styler_export_png')
    assert.equal(pngResult.fileName, 'board.png')
    assert.equal(pngResult.mimeType, 'image/png')
    assert.match(pngResult.dataUrl, /^data:image\/png;base64,/)

    bridge.dispose()
    assert.equal(modelContext.aborted, true)
})

test('WebMcpBridge no-ops when modelContext is unavailable', async () => {
    const bridge = new WebMcpBridge({
        modelContext: null,
        controller: new FakeController()
    })

    assert.deepEqual(await bridge.register(), {
        supported: false,
        toolNames: []
    })
})

class FakeModelContext {
    constructor() {
        this.tools = new Map()
        this.aborted = false
        this.observedSignals = new WeakSet()
    }

    /**
     * @returns {string[]}
     */
    get toolNames() {
        return [...this.tools.keys()]
    }

    /**
     * @param {{ name: string }} tool
     * @param {{ signal?: AbortSignal }} options
     */
    registerTool(tool, options = {}) {
        this.tools.set(tool.name, tool)
        if (options.signal && !this.observedSignals.has(options.signal)) {
            this.observedSignals.add(options.signal)
            options.signal.addEventListener('abort', () => {
                this.aborted = true
                this.tools.clear()
            })
        }
    }

    /**
     * @param {string} name
     * @param {object} [input]
     * @returns {Promise<unknown>}
     */
    async call(name, input = {}) {
        return this.tools.get(name).execute(input, {})
    }
}

class FakeController {
    constructor() {
        this.actions = []
        this.side = 'front'
        this.renderPreset = 'manual'
        this.badges = []
    }

    /**
     * @returns {object}
     */
    getPublicState() {
        return {
            app: 'PCB Styler',
            loaded: true,
            side: this.side,
            renderPreset: this.renderPreset,
            badges: this.badges
        }
    }

    /**
     * @param {'front' | 'back'} side
     * @returns {object}
     */
    setSide(side) {
        this.side = side
        this.actions.push({ name: 'setSide', value: side })
        return this.getPublicState()
    }

    /**
     * @param {'manual' | 'kicad'} preset
     * @returns {object}
     */
    setRenderPreset(preset) {
        this.renderPreset = preset
        this.actions.push({ name: 'setRenderPreset', value: preset })
        return this.getPublicState()
    }

    /**
     * @param {string} key
     * @param {object} patch
     * @returns {object}
     */
    setLayerStyle(key, patch) {
        this.actions.push({ name: 'setLayerStyle', value: { key, patch } })
        return this.getPublicState()
    }

    /**
     * @param {string} color
     * @returns {object}
     */
    setHighlightColor(color) {
        this.actions.push({ name: 'setHighlightColor', value: color })
        return this.getPublicState()
    }

    /**
     * @param {string} id
     * @returns {object}
     */
    toggleFootprintHighlight(id) {
        this.actions.push({ name: 'toggleFootprintHighlight', value: id })
        return this.getPublicState()
    }

    /**
     * @returns {object}
     */
    clearHighlights() {
        this.actions.push({ name: 'clearHighlights' })
        return this.getPublicState()
    }

    /**
     * @param {object} input
     * @returns {object}
     */
    addBadge(input) {
        const badge = { id: 'badge-1', ...input }
        this.badges = [badge]
        this.actions.push({ name: 'addBadge', value: input })
        return { badge, state: this.getPublicState() }
    }

    /**
     * @param {string} id
     * @param {object} patch
     * @returns {object}
     */
    updateBadge(id, patch) {
        this.actions.push({ name: 'updateBadge', value: { id, patch } })
        return this.getPublicState()
    }

    /**
     * @param {string} id
     * @returns {object}
     */
    removeBadge(id) {
        this.actions.push({ name: 'removeBadge', value: id })
        return this.getPublicState()
    }

    /**
     * @returns {object}
     */
    exportSvgForAgent() {
        return { fileName: 'board.svg', svg: '<svg></svg>' }
    }

    /**
     * @returns {object}
     */
    async exportPngForAgent() {
        return {
            fileName: 'board.png',
            mimeType: 'image/png',
            dataUrl: 'data:image/png;base64,abc'
        }
    }
}

test('the bridge waits for publication and retries only rejected tools', async () => {
    const modelContext = new FakeModelContext()
    const original = modelContext.registerTool.bind(modelContext)
    const attempts = []
    let denied = true
    let ready
    modelContext.waitForToolsUntil = (pending) => {
        ready = pending
    }
    modelContext.registerTool = async (tool, options) => {
        attempts.push(tool.name)
        await Promise.resolve()
        if (tool.name === 'pcb_styler_set_side' && denied)
            throw new DOMException('Already in use', 'InvalidStateError')
        original(tool, options)
    }
    const bridge = new WebMcpBridge({
        modelContext,
        controller: new FakeController()
    })
    const [a, b] = await Promise.all([bridge.register(), bridge.register()])
    assert.deepEqual(a, b)
    assert.deepEqual(await ready, a)
    assert.deepEqual(a.failed, ['pcb_styler_set_side'])
    assert.deepEqual(a.toolNames, modelContext.toolNames)
    assert.equal(attempts.length, 12)
    assert.equal(modelContext.tools.has('pcb_styler_export_png'), true)
    attempts.length = 0
    denied = false
    const retried = await bridge.register()
    assert.deepEqual(retried.failed, [])
    assert.deepEqual(attempts, ['pcb_styler_set_side'])
    assert.equal(retried.toolNames.length, 12)
    bridge.dispose()
})

test('a document-wide registration denial stops the catalog after one attempt', async () => {
    let calls = 0
    const bridge = new WebMcpBridge({
        controller: new FakeController(),
        modelContext: {
            /** A callable API can still be disallowed by the browser. */
            async registerTool() {
                calls++
                throw new DOMException('Permission denied', 'NotAllowedError')
            }
        }
    })
    assert.deepEqual(await bridge.register(), {
        supported: false,
        toolNames: []
    })
    assert.equal(calls, 1)
    bridge.dispose()
})

test('a replacement editor owns the tools even after the first one is disposed', async () => {
    const modelContext = new FakeModelContext()
    const first = new WebMcpBridge({
        controller: new FakeController(),
        modelContext
    })
    await first.register()
    const controller = new FakeController()
    controller.side = 'back'
    const second = new WebMcpBridge({ controller, modelContext })
    await second.register()
    first.dispose()
    assert.equal((await modelContext.call('pcb_styler_get_state')).side, 'back')
    second.dispose()
    assert.equal(modelContext.tools.size, 0)
})

test('switching providers on retry retires only the old registrations', async (t) => {
    const previous = Object.getOwnPropertyDescriptor(globalThis, 'document')
    t.after(() => {
        if (previous) Object.defineProperty(globalThis, 'document', previous)
        else delete globalThis.document
    })
    const first = new FakeModelContext()
    const second = new FakeModelContext()
    globalThis.document = { modelContext: first }
    const bridge = new WebMcpBridge({ controller: new FakeController() })
    const initial = await bridge.register()
    assert.equal(initial.toolNames.length, 12)
    document.modelContext = second
    assert.deepEqual(await bridge.register(), initial)
    assert.equal(first.tools.size, 0)
    assert.deepEqual(second.toolNames, initial.toolNames)
    const other = new WebMcpBridge({
        controller: new FakeController(),
        modelContext: first
    })
    await other.register()
    assert.deepEqual(second.toolNames, initial.toolNames)
    bridge.dispose()
    assert.equal(second.tools.size, 0)
    assert.deepEqual(first.toolNames, initial.toolNames)
    other.dispose()
})

test('validation and pre-aborted calls leave editing state untouched', async () => {
    const modelContext = new FakeModelContext()
    const controller = new FakeController()
    const bridge = new WebMcpBridge({ controller, modelContext })
    await bridge.register()
    for (const [name, input] of [
        ['set_side', {}],
        ['set_side', { side: 'invalid' }],
        ['set_render_preset', { preset: 'other' }],
        ['set_layer_style', { layer: 'pads' }],
        ['set_layer_style', { layer: 'pads', visible: 'false' }],
        ['set_layer_style', { layer: 'pads', borderWidth: 21 }],
        ['set_layer_style', { layer: 'pads', fillOpacity: -1 }],
        ['set_layer_style', { layer: 'missing', visible: true }],
        ['set_highlight_color', { color: 'orange' }],
        ['add_badge', { id: 'external' }],
        ['add_badge', { text: 'x'.repeat(25) }],
        ['add_badge', { x: NaN }],
        ['update_badge', { id: 'missing' }],
        ['remove_badge', { id: '' }],
        ['clear_highlights', { extra: true }],
        ['clear_highlights', []]
    ])
        await assert.rejects(
            modelContext.call('pcb_styler_' + name, input),
            TypeError
        )
    const abort = new AbortController()
    abort.abort(new Error('Cancelled'))
    await assert.rejects(
        modelContext.tools
            .get('pcb_styler_set_side')
            .execute({ side: 'back' }, { signal: abort.signal }),
        (error) => error === abort.signal.reason
    )
    assert.equal(controller.actions.length, 0)
    await modelContext.call('pcb_styler_set_layer_style', {
        layer: 'pads',
        borderWidth: null,
        fillOpacity: 0,
        visible: false
    })
    assert.deepEqual(controller.actions.at(-1).value, {
        key: 'pads',
        patch: { borderWidth: null, fillOpacity: 0, visible: false }
    })
    for (const tool of modelContext.tools.values()) {
        assert.equal(tool.inputSchema.additionalProperties, false)
        assert.equal(tool.outputSchema.type, 'object')
        assert.equal(
            tool.annotations.readOnlyHint,
            /_(get_state|export_svg|export_png)$/.test(tool.name)
        )
        assert.equal(tool.annotations.untrustedContentHint, true)
        assert.equal(tool.annotations.consequentialHint, false)
    }
    bridge.dispose()
})
