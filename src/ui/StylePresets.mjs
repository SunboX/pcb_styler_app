// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import { RenderPalette } from './RenderPalette.mjs'

const presets = {
    copper: ['#142738', '#fa6849', '#ffa670', '#091520'],
    jade: ['#0e302b', '#44d6a5', '#94efcb', '#051b1a'],
    blue: ['#102845', '#559ffd', '#99d6ff', '#080f21'],
    graphite: ['#242833', '#aaafbc', '#e3e7ed', '#0e1219']
}

/** Named styles use the regular editable layers and project archive format. */
export class StylePresets {
    // Shared 2D construction line, independent of the actual substrate material.
    static outline = '#526680'

    /** Validate the editor mode for both views and restored projects. */
    static normalizeRenderPreset(value) {
        const preset = typeof value === 'string' ? value.trim() : ''
        return preset === 'altium' || preset === 'kicad' ? preset : 'manual'
    }

    /** Returns a new complete set of manual styles, including hidden layers. */
    static create(name) {
        const base = RenderPalette.defaultStyles()
        if (!Object.hasOwn(presets, name)) return base
        const [board, copper, pad, drill] = presets[name]
        const painted = (color) => ({
            visible: true,
            fillColor: color,
            borderColor: color
        })
        return RenderPalette.resolveStyles({
            board: painted(board),
            edgeCuts: { borderColor: this.outline },
            pads: painted(pad),
            traces: painted(copper),
            zones: { ...painted(copper), fillOpacity: 0.1, borderWidth: 0 },
            vias: painted(pad),
            padDrills: painted(drill),
            viaDrills: painted(drill),
            silkscreen: painted('#d6e4ef')
        })
    }

    /** Identify presets even when restoring layer data from a project ZIP. */
    static identify(styles) {
        // Saved layer objects and newly created styles can have different key orders.
        const actual = RenderPalette.resolveStyles(styles)
        for (const name of ['default', ...Object.keys(presets)]) {
            const expected = this.create(name)
            const matches = Object.entries(expected).every(([key, fields]) =>
                Object.entries(fields).every(
                    ([field, value]) => actual[key][field] === value
                )
            )
            if (matches) return name
        }
        return 'custom'
    }
}
