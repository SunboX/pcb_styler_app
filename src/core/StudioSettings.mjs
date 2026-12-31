// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import { RenderPalette } from '../ui/RenderPalette.mjs'
import { StylePresets } from '../ui/StylePresets.mjs'
import { CoveredCopper } from './CoveredCopper.mjs'

const limits = {
    brightness: [20, 200],
    angle: [0, 360],
    elevation: [15, 90],
    warmth: [-100, 100],
    shadow: [0, 100],
    softness: [0, 100]
}

const defaults = {
    renderPreset: 'manual',
    background: '',
    brightness: 100,
    angle: 123,
    elevation: 67,
    warmth: 0,
    shadow: 55,
    softness: 48,
    shadows: true,
    components: true,
    solder: true,
    coveredTracks: false,
    exportAnnotations: true,
    linked: true
}

/** Validates the portable 3D palette, lighting and visibility settings. */
export class StudioSettings {
    static #copper = StudioSettings.fromLayers(StylePresets.create('copper'))
    static #standard = StudioSettings.fromLayers()

    /** A cut edge follows the mask hue, with darker sides like the ECAD Forge preview. */
    static substrate(surface) {
        return surface.replace(/[0-9a-f]{2}/gi, (channel) =>
            Math.round(parseInt(channel, 16) * 0.6)
                .toString(16)
                .padStart(2, '0')
        )
    }

    /**
     * Converts 2D layer colors to opaque board materials. Zones are painted
     * over the solder mask using the same opacity as the SVG.
     * @param {Record<string, object>} [layerStyles]
     * @param {string} [core] Authored material or fixed editor color, even when it matches the SVG outline.
     * @returns {{surface: string, tracks: string, fills: string, edge: string}}
     */
    static fromLayers(layerStyles, core) {
        const { board, traces, zones, edgeCuts } =
            RenderPalette.resolveStyles(layerStyles)
        const surface = board.fillColor
        let fills = '#'
        for (const index of [1, 3, 5]) {
            const mask = parseInt(surface.slice(index, index + 2), 16)
            const fill = parseInt(zones.fillColor.slice(index, index + 2), 16)
            const channel = Math.round(mask + (fill - mask) * zones.fillOpacity)
            fills += channel.toString(16).padStart(2, '0')
        }
        return {
            surface,
            tracks: traces.borderColor,
            fills,
            edge:
                core ??
                (edgeCuts.borderColor === StylePresets.outline
                    ? StudioSettings.substrate(surface)
                    : edgeCuts.borderColor)
        }
    }

    /** Resolve KiCad's shared 3D mask as the editable colors of a finished board. */
    static fromKicad(mask) {
        if (typeof mask !== 'string' || !/^#[0-9a-f]{6}$/i.test(mask))
            return null
        const surface = CoveredCopper.surface(mask)
        const copper = CoveredCopper.color(surface)
        return {
            surface,
            edge: StudioSettings.substrate(surface),
            tracks: copper,
            fills: copper,
            coveredTracks: true
        }
    }

    /** Convert the packed, physical Altium material colors to editable fields. */
    static fromAltium(appearance, side = 'front') {
        if (!appearance) return null
        const {
            solderMaskTopColor: top,
            solderMaskBottomColor: bottom,
            boardCoreColor,
            copperColor
        } = appearance
        const mask = side === 'back' ? (bottom ?? top) : (top ?? bottom)
        if (
            ![mask, boardCoreColor, copperColor].every(
                (value) =>
                    Number.isInteger(value) && value >= 0 && value <= 0xffffff
            )
        )
            return null
        const hex = (value) => '#' + value.toString(16).padStart(6, '0')
        // Most of a pour is covered by lacquer. Tint it without changing bare metal.
        return StudioSettings.fromLayers(
            {
                board: { fillColor: hex(mask) },
                traces: { borderColor: hex(copperColor) },
                zones: { fillColor: hex(copperColor), fillOpacity: 0.1 }
            },
            hex(boardCoreColor)
        )
    }

    /** Derive the solder mask and copper colors from a fixed editor profile. */
    static fromTheme(theme, side) {
        const copper = side === 'back' ? theme.backCopper : theme.frontCopper
        return StudioSettings.fromLayers(
            {
                board: { fillColor: theme.background },
                traces: { borderColor: copper },
                zones: { fillColor: copper, fillOpacity: theme.zoneOpacity }
            },
            theme.edge
        )
    }

    /**
     * Resolves the visible materials. Covered tracks and pours share one tint
     * of the solder mask, while the stored copper colors stay available.
     * @param {object} style
     * @returns {object}
     */
    static materials(style) {
        if (!style.coveredTracks) return style
        const copper = CoveredCopper.color(style.surface)
        return { ...style, tracks: copper, fills: copper, back: undefined }
    }

    /**
     * Starts a board with its own 2D palette and optional saved 3D settings.
     * The unstyled 2D preset uses black with hidden tracks, so start with
     * the file mask or copper palette in 3D until the user chooses a style.
     * @param {Record<string, object>} layerStyles
     * @param {unknown} [studio]
     * @param {string} [mask] Authored color for a fresh KiCad board.
     * @returns {Readonly<object>}
     */
    static forBoard(layerStyles, studio, mask) {
        // Edits to unrelated 2D layers (e.g. pad labels) must not switch
        // a linked copper board back to the black substrate.
        const palette = StudioSettings.fromLayers(layerStyles)
        const isStandard = Object.entries(StudioSettings.#standard).every(
            ([key, value]) => palette[key] === value
        )
        if (isStandard && !studio) {
            const file = StudioSettings.fromKicad(mask)
            if (file)
                return StudioSettings.normalize({ ...file, linked: false })
        }
        const colors = isStandard ? StudioSettings.#copper : palette
        const settings = StudioSettings.normalize(studio, colors)
        if (!settings.linked) return settings
        return Object.freeze({ ...settings, ...colors })
    }

    /**
     * Merges a partial patch with a previous style. Only accepted settings
     * are copied, so project data cannot inject CSS values or extra fields.
     * @param {unknown} [input]
     * @param {object} [base]
     * @returns {Readonly<object>}
     */
    static normalize(input = {}, base = {}) {
        const result = { ...defaults, ...StudioSettings.#copper }
        for (const patch of [base, input]) {
            if (!patch || typeof patch !== 'object') continue
            if ('renderPreset' in patch)
                result.renderPreset = StylePresets.normalizeRenderPreset(
                    patch.renderPreset
                )
            for (const key of [
                'surface',
                'tracks',
                'fills',
                'edge',
                'background'
            ]) {
                const value = patch[key]
                if (typeof value !== 'string') continue
                const color =
                    key === 'background' && value === ''
                        ? ''
                        : RenderPalette.normalizeColor(value, result[key])
                if (
                    patch === input &&
                    key !== 'background' &&
                    color !== result[key]
                ) {
                    // A color-only patch can be issued without a link toggle.
                    // An explicit linked value below always takes precedence.
                    result.linked = false
                    if (!('renderPreset' in patch))
                        result.renderPreset = 'manual'
                }
                result[key] = color
            }
            for (const [key, [min, max]] of Object.entries(limits)) {
                if (Number.isFinite(patch[key])) {
                    result[key] = Math.min(max, Math.max(min, patch[key]))
                }
            }
            for (const key of [
                'linked',
                'components',
                'solder',
                'coveredTracks',
                'shadows',
                'exportAnnotations'
            ]) {
                if (typeof patch[key] === 'boolean') result[key] = patch[key]
            }
        }
        return Object.freeze(result)
    }
}
