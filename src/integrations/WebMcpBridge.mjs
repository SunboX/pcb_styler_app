// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import { WebMcpRuntime } from './WebMcpRuntime.mjs'
import { RenderPalette } from '../ui/RenderPalette.mjs'

const layerKeys = RenderPalette.layers().map((layer) => layer.key)
const ownersKey = Symbol.for('pcb-styler.webmcp.owners.v1')

/** Publishes PCB Styler's tools for the lifetime of the active editor. */
export class WebMcpBridge {
    #modelContext
    #controller
    #registration

    /** @param {{ controller: object, modelContext?: object | null }} dependencies Editor and optional runtime override. */
    constructor(dependencies) {
        this.#modelContext = dependencies.modelContext
        this.#controller = dependencies.controller
    }

    /**
     * Concurrent callers share the same attempt. An explicit retry publishes
     * only missing tools and keeps existing browser handles valid.
     * @returns {Promise<{supported: boolean, toolNames: string[], failed?: string[]}>}
     */
    async register() {
        const registration = (this.#registration ??= {
            abort: new AbortController(),
            names: new Set()
        })
        if (registration.pending) return registration.pending
        registration.pending = this.#start(registration)
        try {
            return await registration.pending
        } finally {
            registration.pending = null
        }
    }

    /** @param {object} registration Owner of this registration attempt. */
    async #start(registration) {
        const context =
            this.#modelContext === undefined
                ? await WebMcpRuntime.resolve()
                : this.#modelContext
        if (registration.abort.signal.aborted) {
            return { supported: false, toolNames: [] }
        }
        // A provider can disappear or be replaced between explicit retries.
        if (registration.context && registration.context !== context) {
            this.#retire(registration)
            registration.abort = new AbortController()
            registration.names.clear()
        }
        if (typeof context?.registerTool !== 'function') {
            return { supported: false, toolNames: [] }
        }

        // If another copy of this entry point starts in the same document,
        // retire only the previous editor's own registrations.
        if (!Object.hasOwn(globalThis, ownersKey)) {
            Object.defineProperty(globalThis, ownersKey, {
                value: new WeakMap()
            })
        }
        const owners = globalThis[ownersKey]
        const previous = owners.get(context)
        if (previous !== this) {
            previous?.dispose()
            owners.set(context, this)
            registration.names.clear()
        }
        registration.context = context
        const ready = this.#publish(context, registration)
        try {
            context.waitForToolsUntil?.(ready)
        } catch {
            // Readiness hints are optional in preview implementations.
        }
        return ready
    }

    /**
     * @param {object} context Browser provider.
     * @param {object} registration Active editor registration.
     */
    async #publish(context, registration) {
        const { names, abort } = registration
        const { signal } = abort
        const failed = []
        for (const tool of createTools(this.#controller)) {
            if (signal.aborted) break
            if (names.has(tool.name)) continue
            try {
                await context.registerTool(tool, { signal })
                if (!signal.aborted) names.add(tool.name)
            } catch (error) {
                if (signal.aborted) break
                if (
                    !names.size &&
                    error instanceof DOMException &&
                    error.name === 'NotAllowedError'
                ) {
                    return { supported: false, toolNames: [] }
                }
                failed.push(tool.name)
            }
        }
        if (signal.aborted) return { supported: false, toolNames: [] }
        return { supported: true, toolNames: [...names], failed }
    }

    /** Unregister this editor's tools, including any registration still pending. */
    dispose() {
        const registration = this.#registration
        if (!registration) return
        this.#registration = null
        this.#retire(registration)
    }

    /** @param {object} registration Registrations belonging to this editor. */
    #retire(registration) {
        const owners = globalThis[ownersKey]
        if (owners?.get(registration.context) === this)
            owners.delete(registration.context)
        registration.context = null
        registration.abort.abort()
    }
}

/**
 * Build the schemas and callbacks together so the same constraints apply
 * even in runtimes that pass unvalidated JSON to the tool.
 * @param {object} controller Active editor.
 * @returns {object[]} Tool descriptors.
 */
function createTools(controller) {
    const color = {
        type: 'string',
        pattern: '^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$'
    }
    const side = { type: 'string', enum: ['front', 'back'] }
    const id = {
        type: 'string',
        minLength: 1,
        description: 'Badge id from pcb_styler_get_state.'
    }
    const badgeFields = {
        text: { type: 'string', maxLength: 24 },
        x: {
            type: 'number',
            description:
                'Center X in the coordinateUnit returned by pcb_styler_get_state.'
        },
        y: {
            type: 'number',
            description: 'Center Y in the same board units as X.'
        },
        rotation: { type: 'number', description: 'Rotation in degrees.' }
    }
    const string = { type: 'string' }
    const state = {
        type: 'object',
        required: ['loaded', 'side', 'renderPreset'],
        properties: {
            loaded: { type: 'boolean' },
            side,
            visibleSide: side,
            activeView: { enum: ['2d', '3d'] },
            sourceFormat: { enum: ['', 'kicad', 'altium'] },
            coordinateUnit: { enum: [null, 'mm', 'mil'] },
            renderPreset: string,
            footprints: { type: 'array', items: { type: 'object' } },
            badges: { type: 'array', items: { type: 'object' } },
            layerStyles: { type: 'object' },
            studio: { type: 'object' }
        }
    }
    const tools = [
        {
            name: 'pcb_styler_get_state',
            description:
                'Inspect the current board, active view, 2D layers, 3D settings, footprint ids, highlights and badges. Use this before editing.',
            readOnly: true,
            run: () => controller.getPublicState()
        },
        {
            name: 'pcb_styler_set_side',
            description:
                'Choose the front or back side for the 2D board view and image exports.',
            properties: { side },
            required: ['side'],
            run: ({ side }) => controller.setSide(side)
        },
        {
            name: 'pcb_styler_set_render_preset',
            description:
                'Choose manual colors or the KiCad or Altium 2D render preset.',
            properties: {
                preset: { type: 'string', enum: ['manual', 'kicad', 'altium'] }
            },
            required: ['preset'],
            run: ({ preset }) => controller.setRenderPreset(preset)
        },
        {
            name: 'pcb_styler_set_layer_style',
            description:
                'Update the visibility, fill or border of a 2D layer. Use #RGB or #RRGGBB for colors.',
            properties: {
                layer: { type: 'string', enum: layerKeys },
                visible: { type: 'boolean' },
                fillColor: color,
                fillOpacity: { type: 'number', minimum: 0, maximum: 1 },
                borderColor: color,
                borderWidth: {
                    type: ['number', 'null'],
                    minimum: 0,
                    maximum: 20,
                    description:
                        'Stroke width in mm. Use null for automatic thickness.'
                }
            },
            required: ['layer'],
            minProperties: 2,
            run: ({ layer, ...patch }) => controller.setLayerStyle(layer, patch)
        },
        {
            name: 'pcb_styler_set_highlight_color',
            description:
                'Set the component highlight and badge fill color to #RGB or #RRGGBB.',
            properties: { color },
            required: ['color'],
            run: ({ color }) => controller.setHighlightColor(color)
        },
        {
            name: 'pcb_styler_toggle_component_highlight',
            description: 'Toggle a component highlight on the open board.',
            properties: {
                footprintId: {
                    type: 'string',
                    minLength: 1,
                    description: 'Footprint id from pcb_styler_get_state.'
                }
            },
            required: ['footprintId'],
            run: ({ footprintId }) =>
                controller.toggleFootprintHighlight(footprintId)
        },
        {
            name: 'pcb_styler_clear_highlights',
            description:
                'Remove all persistent component highlights from the open board.',
            run: () => controller.clearHighlights()
        },
        {
            name: 'pcb_styler_add_badge',
            description:
                'Add a badge to the visible side of the open board or choose a side explicitly. Positions use mm for KiCad and mils for Altium.',
            properties: { ...badgeFields, side },
            outputSchema: {
                type: 'object',
                required: ['badge', 'state'],
                properties: { badge: { type: 'object' }, state }
            },
            run: (input) => controller.addBadge(input)
        },
        {
            name: 'pcb_styler_update_badge',
            description:
                'Edit a badge on the open board by id. Positions use mm for KiCad and mils for Altium.',
            properties: { id, ...badgeFields },
            required: ['id'],
            minProperties: 2,
            run: ({ id, ...patch }) => controller.updateBadge(id, patch)
        },
        {
            name: 'pcb_styler_remove_badge',
            description: 'Remove one badge from the open board by id.',
            properties: { id },
            required: ['id'],
            run: ({ id }) => controller.removeBadge(id)
        },
        {
            name: 'pcb_styler_export_svg',
            description:
                'Return the current 2D rendering as SVG text without starting a download.',
            readOnly: true,
            outputSchema: {
                type: 'object',
                required: ['fileName', 'svg'],
                properties: { fileName: string, svg: string }
            },
            run: () => controller.exportSvgForAgent()
        },
        {
            name: 'pcb_styler_export_png',
            description:
                'Return a transparent PNG of the current 2D rendering as a data URL without starting a download.',
            readOnly: true,
            outputSchema: {
                type: 'object',
                required: ['fileName', 'mimeType', 'dataUrl'],
                properties: {
                    fileName: string,
                    mimeType: { const: 'image/png' },
                    dataUrl: string
                }
            },
            run: () => controller.exportPngForAgent()
        }
    ]
    return tools.map((tool) => {
        const inputSchema = {
            type: 'object',
            additionalProperties: false,
            properties: tool.properties ?? {},
            required: tool.required ?? [],
            minProperties: tool.minProperties ?? 0
        }
        return {
            name: tool.name,
            description: tool.description,
            inputSchema,
            outputSchema: tool.outputSchema ?? state,
            annotations: {
                readOnlyHint: tool.readOnly === true,
                consequentialHint: false,
                untrustedContentHint: true
            },
            /** Reject invalid or cancelled calls before invoking any editor action. */
            async execute(input = {}, options = {}) {
                options?.signal?.throwIfAborted()
                validateInput(input, inputSchema)
                const result = await tool.run(input)
                options?.signal?.throwIfAborted()
                return result
            }
        }
    })
}

/**
 * Check the flat scalar arguments declared by the editor tools. Unknown
 * fields must never reach controller patches or select a different board.
 * @param {unknown} input JSON tool arguments.
 * @param {object} schema The published input constraints.
 */
function validateInput(input, schema) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
        throw new TypeError('Expected an object of PCB Styler options.')
    }
    for (const key of schema.required) {
        if (!Object.hasOwn(input, key))
            throw new TypeError('Missing field ' + key)
    }
    if (Object.keys(input).length < schema.minProperties) {
        throw new TypeError('Provide at least one change.')
    }
    for (const [key, value] of Object.entries(input)) {
        if (!Object.hasOwn(schema.properties, key))
            throw new TypeError('Unknown PCB Styler option.')
        const rule = schema.properties[key]
        const type = value === null ? 'null' : typeof value
        if (
            ![rule.type].flat().includes(type) ||
            (rule.enum && !rule.enum.includes(value)) ||
            (type === 'number' &&
                (!Number.isFinite(value) ||
                    value < rule.minimum ||
                    value > rule.maximum)) ||
            (type === 'string' &&
                (value.length < rule.minLength ||
                    value.length > rule.maxLength ||
                    (rule.pattern && !new RegExp(rule.pattern).test(value))))
        )
            throw new TypeError('Invalid field ' + key)
    }
}
