// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import { AltiumTheme } from './AltiumTheme.mjs'
import { KicadTheme } from './KicadTheme.mjs'

/**
 * @typedef {typeof KicadTheme | typeof AltiumTheme} EditorTheme
 * @typedef {typeof import('./PcbSvgRendererDecorator.mjs').PcbSvgRendererDecorator} SvgHelpers
 * @typedef {{theme: EditorTheme, helpers: SvgHelpers, copper: string, opposite: string, silk: string}} Preview
 * @typedef {{tag: string, classes: string[], kind: string, layer: string, multiLayerPad: boolean}} Primitive
 */

/** Shared board-editor presets for the native KiCad and Altium SVG dialects. */
export class PcbPreviewStyles {
    /**
     * @param {string} [preset]
     * @returns {EditorTheme|null}
     */
    static theme(preset) {
        if (preset === 'kicad') return KicadTheme
        if (preset === 'altium') return AltiumTheme
        return null
    }

    /**
     * Paints the original toolkit geometry before highlights and badges.
     * @param {string} markup
     * @param {'front'|'back'} side
     * @param {EditorTheme} theme
     * @param {SvgHelpers} helpers
     * @returns {string}
     */
    static apply(markup, side, theme, helpers) {
        const preset = theme === AltiumTheme ? 'altium' : 'kicad'
        let multiLayerPad = false
        const back = side === 'back'
        const copper = back ? theme.backCopper : theme.frontCopper
        const opposite = back ? theme.frontCopper : theme.backCopper
        const silk = back ? theme.backSilk : theme.frontSilk
        const preview = { theme, helpers, copper, opposite, silk }
        const underlay = []
        const layerStart = /<(?:path|rect) class="pcb-board"[^>]*>/u
        const separateLayers = layerStart.test(markup)

        const svg = markup.replace(/<svg\b[^>]*>/u, (tag) => {
            const classes = helpers.getAttribute(tag, 'class')
            return helpers.setAttribute(
                tag,
                'class',
                classes + ' pcb-svg--' + preset + '-preview'
            )
        })
        // Altium already groups copper by depth. KiCad instead emits zones,
        // tracks and pads in separate passes. Paint opposite-side copper first
        // so a rear pad or crossing track cannot obscure the active face.
        const styled = svg.replace(
            /<g class="pcb-pad pcb-pad--custom"[^>]*>[\s\S]*?<\/g>|<[^<>]+?\bclass="[^"]*"[^>]*>/gu,
            (element) => {
                const end = element.indexOf('>') + 1
                const tag = element.slice(0, end)
                const classes = helpers.getAttribute(tag, 'class').split(/\s+/u)
                const kind = classes[0]
                // Altium puts the physical pad type on the surrounding
                // group, but its ring and drill are separate child elements.
                if (kind === 'pcb-pad') {
                    multiLayerPad =
                        classes.includes('pcb-pad--through-hole') ||
                        helpers.getAttribute(tag, 'data-pad-type') ===
                            'thru_hole'
                }
                const layer =
                    helpers.getAttribute(tag, 'data-layer') ||
                    helpers.getAttribute(tag, 'data-pad-layers')
                const primitive = { tag, classes, kind, layer, multiLayerPad }
                const color = PcbPreviewStyles.#copper(primitive, preview)
                const attributes = PcbPreviewStyles.#attributes(
                    primitive,
                    color,
                    preview
                )
                if (!attributes) return element

                const painted =
                    PcbPreviewStyles.#paint(tag, attributes, helpers) +
                    element.slice(end)
                if (
                    separateLayers &&
                    color !== copper &&
                    (tag.endsWith('/>') || element.length > end)
                ) {
                    underlay.push(painted)
                    return ''
                }
                return painted
            }
        )
        if (!separateLayers) return PcbPreviewStyles.#raiseAltiumPads(styled)
        if (!underlay.length) return styled
        return styled.replace(layerStart, (board) => board + underlay.join(''))
    }

    /**
     * Match the KiCad draw order. Some boards have solid reverse legends
     * that would obscure every pad and via, including the drilled holes.
     * Altium emits the two arrays last in the clipped surface group. Keep
     * each pad intact, including the transforms of any rotated slots.
     * @param {string} markup
     * @returns {string}
     */
    static #raiseAltiumPads(markup) {
        const clip = /<g class="pcb-copper-layers" (clip-path="[^"]+")>/u.exec(
            markup
        )
        const start = markup.search(/<g class="(?:pcb-pad |pcb-via")/u)
        const end = markup.indexOf('</g></g><g class="pcb-footprints">', start)
        const edge = markup.indexOf(
            '<path class="board-outline board-outline--stroke',
            end
        )
        if (!clip || start < 0 || end < 0 || edge < 0) return markup

        return (
            markup.slice(0, start) +
            markup.slice(end, edge) +
            '<g class="pcb-pad-layers" ' +
            clip[1] +
            '>' +
            markup.slice(start, end) +
            '</g>' +
            markup.slice(edge)
        )
    }

    /**
     * Resolve physical copper colors independently of the active layer.
     * Altium infers the surface from the lowest available code for each
     * type of object. A single bottom track can therefore be marked as a
     * surface track even when viewing the front. Use its physical ID.
     * @param {Primitive} primitive
     * @param {Preview} preview
     * @returns {string}
     */
    static #copper(primitive, preview) {
        const { layer, kind, tag, classes } = primitive
        const { theme, helpers, copper, opposite } = preview
        const fallback = classes.includes(kind + '--subsurface')
            ? opposite
            : copper
        if (layer) {
            const names = layer.split(/[,\s]+/u)
            const front = names.includes('F.Cu')
            const back = names.includes('B.Cu')
            if (front !== back)
                return front ? theme.frontCopper : theme.backCopper
            const inner = /^In(\d+)\.Cu$/u.exec(layer)
            return inner
                ? theme.innerCopper[Number(inner[1]) - 1] || fallback
                : fallback
        }
        // Altium polygon names are already remapped to the viewing side.
        if (
            [
                'pcb-track',
                'pcb-arc',
                'pcb-fill',
                'pcb-region',
                'pcb-text'
            ].includes(kind)
        ) {
            const id = Number(helpers.getAttribute(tag, 'data-layer-id'))
            if (id === 1) return theme.frontCopper
            if (id === 32) return theme.backCopper
            return theme.innerCopper[id - 2] || fallback
        }
        return fallback
    }

    /**
     * Resolve material per primitive. KiCad draws the via bore in gold,
     * but uses that color for the wall around a plated pad's dark bore.
     * https://gitlab.com/kicad/code/kicad/-/blob/10.0/pcbnew/pcb_painter.cpp
     * @param {Primitive} primitive
     * @param {string} copper
     * @param {Preview} preview
     * @returns {object|null}
     */
    static #attributes(primitive, copper, preview) {
        const { kind, classes, tag, layer, multiLayerPad } = primitive
        const { silk, theme, helpers } = preview
        switch (kind) {
            case 'pcb-board':
                return { fill: theme.background, stroke: theme.edge }
            case 'board-outline':
                return classes.includes('board-outline--stroke')
                    ? {
                          fill: 'none',
                          stroke: theme.edge,
                          'stroke-width': 4,
                          'stroke-linejoin': 'round'
                      }
                    : { fill: theme.background, stroke: 'none' }
            case 'pcb-polygon':
                // Altium polygon boundaries include all clearances. Filled
                // regions below describe the actual poured copper.
                return { fill: 'none', stroke: copper, 'stroke-width': 2 }
            case 'pcb-zone':
            case 'pcb-region':
                return {
                    fill: copper,
                    'fill-opacity': theme.zoneOpacity,
                    stroke: 'none'
                }
            case 'pcb-fill':
                return { fill: copper, stroke: 'none' }
            case 'pcb-segment':
            case 'pcb-track':
            case 'pcb-arc':
                return {
                    fill: 'none',
                    stroke: copper,
                    'stroke-linecap': 'round'
                }
            case 'pcb-pad':
            case 'pcb-via':
                // Altium wraps rings and holes together in an unpainted group.
                if (
                    tag.startsWith('<g ') &&
                    !classes.includes('pcb-pad--custom')
                )
                    return null
                if (
                    helpers.getAttribute(tag, 'data-pad-type') ===
                    'np_thru_hole'
                )
                    return { fill: 'none', stroke: 'none' }
                if (
                    theme === AltiumTheme &&
                    (kind === 'pcb-via' || multiLayerPad)
                )
                    return { fill: theme.multiLayer, stroke: 'none' }
                return { fill: copper, stroke: copper }
            case 'pcb-pad__ring':
            case 'pcb-via__pad':
                return {
                    fill:
                        theme === AltiumTheme &&
                        (kind === 'pcb-via__pad' || multiLayerPad)
                            ? theme.multiLayer
                            : copper,
                    stroke: 'none'
                }
            case 'pcb-via-drill':
            case 'pcb-via__hole':
                if (theme === AltiumTheme)
                    return { fill: theme.via, stroke: 'none' }
                return {
                    fill: theme.via,
                    stroke: theme.viaWall,
                    'stroke-width': kind === 'pcb-via-drill' ? 0.05 : 2
                }
            case 'pcb-pad-drill':
            case 'pcb-pad__hole':
                if (theme === AltiumTheme)
                    return { fill: theme.padHole, stroke: 'none' }
                if (
                    helpers.getAttribute(tag, 'data-pad-type') ===
                        'np_thru_hole' ||
                    helpers.getAttribute(tag, 'data-plating') === 'non-plated'
                ) {
                    return { fill: theme.nonPlated, stroke: 'none' }
                }
                return {
                    fill: theme.background,
                    stroke: theme.via,
                    'stroke-width': kind === 'pcb-pad-drill' ? 0.1 : 4,
                    'vector-effect': 'none'
                }
            case 'pcb-drawing':
            case 'pcb-label': {
                const mask = layer.endsWith('.Mask')
                const color = mask
                    ? layer.startsWith('B.')
                        ? theme.backMask
                        : theme.frontMask
                    : layer.includes('.Cu') ||
                        classes.includes('pcb-drawing--copper')
                      ? copper
                      : silk
                return {
                    fill: helpers.tagHasPaintedFill(tag) ? color : 'none',
                    stroke:
                        helpers.getAttribute(tag, 'stroke') === 'none'
                            ? 'none'
                            : color,
                    ...(mask && { opacity: theme.maskOpacity }),
                    ...(classes.includes('pcb-drawing--zone') && {
                        'fill-opacity': theme.zoneOpacity
                    })
                }
            }
            case 'pcb-footprint-track':
            case 'pcb-footprint-arc':
                return { fill: 'none', stroke: silk, 'stroke-linecap': 'round' }
            case 'pcb-footprint-fill':
            case 'pcb-footprint-region':
            case 'pcb-component__body':
                return { fill: silk, stroke: 'none' }
            case 'pcb-text': {
                const id = Number(helpers.getAttribute(tag, 'data-layer-id'))
                return {
                    fill: id >= 1 && id <= 32 ? copper : silk,
                    stroke: 'none'
                }
            }
            default:
                return null
        }
    }

    /**
     * Set presentation attributes for exports and inline styles to override
     * the editor's scoped Altium stylesheet with exactly the same colors.
     * @param {string} tag
     * @param {object} attributes
     * @param {SvgHelpers} helpers
     * @returns {string}
     */
    static #paint(tag, attributes, helpers) {
        for (const [name, value] of Object.entries(attributes)) {
            tag = helpers.setAttribute(tag, name, value)
            tag = helpers.setStyleProperty(tag, name, value)
        }
        return tag
    }
}
