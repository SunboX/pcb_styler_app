// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Geometry, KicadPlainSvgRenderer } from 'kicad-toolkit/extensions'
import { PcbPreviewStyles } from './PcbPreviewStyles.mjs'
import { PcbSvgRendererDecorator } from './PcbSvgRendererDecorator.mjs'

const emptyDropPrompt = 'Drop board file or ZIP file here.'

/**
 * Applies PCB Styler presentation features to KiCad toolkit SVG output.
 */
export class KicadPcbSvgRenderer {
    /** @type {PcbSvgRendererDecorator} */
    #decorator

    /**
     * @param {{ render: (board: object | null, options?: object) => string }} [renderer]
     */
    constructor(renderer = { render: KicadPlainSvgRenderer.renderPcb }) {
        this.#decorator = new PcbSvgRendererDecorator({
            renderer,
            baseOptions(options) {
                return {
                    side: options.side === 'back' ? 'back' : 'front',
                    ...(PcbPreviewStyles.theme(options.renderPreset) && {
                        includeOppositeCopper: true
                    })
                }
            },
            layerRules: kicadLayerRules,
            highlightableClasses: ['pcb-pad', 'pcb-drawing', 'pcb-label'],
            highlightFillClasses: ['pcb-pad'],
            prepareMarkup(markup, board, _options, _context, helpers) {
                return annotateToolkitLayerMetadata(markup, board, helpers)
            },
            overlayRenderer(board, _options, context, helpers) {
                return renderComponentHitAreas(board, context.side, helpers)
            },
            insertOverlay: insertBeforeSceneEnd
        })
    }

    /**
     * Renders a PCB using a default wrapper instance.
     * @param {object | null} board
     * @param {object} [options]
     * @returns {string}
     */
    static render(board, options = {}) {
        return new KicadPcbSvgRenderer().render(board, options)
    }

    /**
     * Renders empty placeholder SVG.
     * @returns {string}
     */
    static renderEmpty() {
        return [
            `<svg xmlns="http://www.w3.org/2000/svg" class="pcb-svg pcb-svg--empty" viewBox="0 0 100 60" role="img" aria-label="${emptyDropPrompt}">`,
            '<rect x="1" y="1" width="98" height="58" rx="2" fill="#f7f8f9" stroke="#8d98a4" stroke-width="0.35" stroke-dasharray="1.4 1.2"/>',
            `<text x="50" y="31" text-anchor="middle" fill="#1f2430" font-size="4.5" font-weight="700">${emptyDropPrompt}</text>`,
            '</svg>'
        ].join('')
    }

    /**
     * Renders a KiCad board with shared app palette and annotations.
     * @param {object | null} board
     * @param {{ side?: 'front' | 'back', renderPreset?: string, markers?: object[], layerStyles?: Record<string, object>, colors?: Record<string, string>, highlightedFootprints?: readonly string[], hoveredFootprintId?: string, highlightColor?: string, badges?: readonly object[], badgeStyle?: object }} [options]
     * @returns {string}
     */
    render(board, options = {}) {
        if (!board) return KicadPcbSvgRenderer.renderEmpty()

        return this.#decorator.render(board, options)
    }
}

/** @type {object[]} */
const kicadLayerRules = [
    {
        classNames: ['pcb-board'],
        apply(tag, styles, helpers) {
            return applyBoardStyle(tag, styles.board, styles.edgeCuts, helpers)
        }
    },
    {
        classNames: ['pcb-segment'],
        styleKey: 'traces',
        fill: false,
        stroke: true
    },
    {
        classNames: ['pcb-via'],
        styleKey: 'vias',
        fill: true,
        stroke: true
    },
    {
        classNames: ['pcb-via-drill'],
        styleKey: 'viaDrills',
        fill: true,
        stroke: true
    },
    {
        classNames: ['pcb-pad-drill'],
        styleKey: 'padDrills',
        fill: true,
        stroke: true
    },
    {
        classNames: ['pcb-zone'],
        styleKey: 'zones',
        fill: true,
        stroke: true
    },
    {
        classNames: ['pcb-pad'],
        styleKey: 'pads',
        fill: true,
        stroke: true
    },
    {
        classNames: ['pcb-drawing'],
        apply(tag, styles, helpers) {
            return applyDrawingStyle(tag, styles, helpers)
        }
    },
    {
        classNames: ['pcb-label'],
        styleKey: 'silkscreen',
        fill: false,
        stroke: true
    }
]

/**
 * Applies the split board fill and edge outline styles.
 * @param {string} tag
 * @param {{ visible: boolean, fillColor: string, fillOpacity: number }} boardStyle
 * @param {{ visible: boolean, borderColor: string, borderWidth: number | null }} edgeStyle
 * @param {typeof PcbSvgRendererDecorator} helpers
 * @returns {string}
 */
function applyBoardStyle(tag, boardStyle, edgeStyle, helpers) {
    let next = tag
    if (!boardStyle.visible && !edgeStyle.visible) {
        next = helpers.setAttribute(next, 'display', 'none')
    }
    next = helpers.setAttribute(
        next,
        'fill',
        boardStyle.visible ? boardStyle.fillColor : 'none'
    )
    if (boardStyle.visible && boardStyle.fillOpacity < 1) {
        next = helpers.setAttribute(
            next,
            'fill-opacity',
            helpers.formatNumber(boardStyle.fillOpacity)
        )
    }
    next = helpers.setAttribute(
        next,
        'stroke',
        edgeStyle.visible ? edgeStyle.borderColor : 'none'
    )
    if (edgeStyle.borderWidth !== null) {
        next = helpers.setAttribute(
            next,
            'stroke-width',
            helpers.formatNumber(edgeStyle.borderWidth)
        )
    }
    return next
}

/**
 * Applies copper or silkscreen styles to generic KiCad drawing primitives.
 * @param {string} tag
 * @param {Record<string, { visible: boolean, fillColor: string, fillOpacity: number, borderColor: string, borderWidth: number | null }>} styles
 * @param {typeof PcbSvgRendererDecorator} helpers
 * @returns {string}
 */
function applyDrawingStyle(tag, styles, helpers) {
    if (helpers.hasClass(tag, 'pcb-drawing--copper')) {
        const hasFill = helpers.tagHasPaintedFill(tag)
        return helpers.applySvgStyle(
            tag,
            hasFill ? styles.zones : styles.traces,
            {
                fill: hasFill,
                stroke: true
            }
        )
    }

    return helpers.applySvgStyle(tag, styles.silkscreen, {
        fill: helpers.tagHasPaintedFill(tag),
        stroke: true
    })
}

/**
 * Adds app layer metadata when a toolkit release omits it from SVG tags.
 * @param {string} markup
 * @param {{ drawings?: object[], pads?: object[] } | null} board
 * @param {typeof PcbSvgRendererDecorator} helpers
 * @returns {string}
 */
function annotateToolkitLayerMetadata(markup, board, helpers) {
    const drawingQueues = drawingLayerQueues(board?.drawings || [])
    const padLayers = padLayerQueue(board?.pads || [])
    // 1.3.x includes the pad number in both native and semantic attributes.
    // HTML accepts repeated attributes, but SVG image decoders reject the XML.
    return markup
        .replace(
            /( data-pad-number="[^"]*"[^<>]*?) data-pad-number="[^"]*"/gu,
            '$1'
        )
        .replace(
            /<(?:line|path)\b[^>]*\bclass="[^"]*\bpcb-segment\b[^"]*"[^>]*>/gu,
            (tag) => annotateLayerFromQueue(tag, drawingQueues.segment, helpers)
        )
        .replace(
            /<path\b[^>]*\bclass="[^"]*\bpcb-zone\b[^"]*"[^>]*>/gu,
            (tag) => annotateLayerFromQueue(tag, drawingQueues.zone, helpers)
        )
        .replace(
            /<circle\b[^>]*\bclass="[^"]*\bpcb-via\b[^"]*"[^>]*>/gu,
            (tag) => annotateLayerFromQueue(tag, drawingQueues.via, helpers)
        )
        .replace(
            /<(?:circle|rect|path)\b[^>]*\bclass="[^"]*\bpcb-pad\b[^"]*"[^>]*>/gu,
            (tag) => annotatePadLayersFromQueue(tag, padLayers, helpers)
        )
}

/**
 * Builds ordered layer queues from normalized KiCad drawings.
 * @param {object[]} drawings
 * @returns {{ segment: string[], zone: string[], via: string[] }}
 */
function drawingLayerQueues(drawings) {
    return {
        segment: drawingLayers(drawings, ['segment', 'arc']),
        zone: drawingLayers(drawings, ['zone']),
        via: drawingLayers(drawings, ['via'])
    }
}

/**
 * Selects layer names for drawing types in render order.
 * @param {object[]} drawings
 * @param {string[]} types
 * @returns {string[]}
 */
function drawingLayers(drawings, types) {
    return (drawings || [])
        .filter((drawing) => types.includes(String(drawing?.type || '')))
        .map((drawing) => String(drawing?.layer || '').trim())
}

/**
 * Selects pad layer names in render order.
 * @param {object[]} pads
 * @returns {string[]}
 */
function padLayerQueue(pads) {
    return (pads || []).map((pad) => {
        return (pad?.layers || [])
            .map((layer) => String(layer || '').trim())
            .filter(Boolean)
            .join(' ')
    })
}

/**
 * Adds one data-layer attribute from a queue when missing.
 * @param {string} tag
 * @param {string[]} layers
 * @param {typeof PcbSvgRendererDecorator} helpers
 * @returns {string}
 */
function annotateLayerFromQueue(tag, layers, helpers) {
    const layer = layers.shift()
    if (!layer || helpers.getAttribute(tag, 'data-layer')) return tag
    return helpers.setAttribute(tag, 'data-layer', layer)
}

/**
 * Adds one data-pad-layers attribute from a queue when missing.
 * @param {string} tag
 * @param {string[]} layers
 * @param {typeof PcbSvgRendererDecorator} helpers
 * @returns {string}
 */
function annotatePadLayersFromQueue(tag, layers, helpers) {
    if (!helpers.hasClass(tag, 'pcb-pad')) return tag
    const padLayers = layers.shift()
    if (!padLayers || helpers.getAttribute(tag, 'data-pad-layers')) return tag
    return helpers.setAttribute(tag, 'data-pad-layers', padLayers)
}

/**
 * Renders transparent footprint targets for click and hover interaction.
 * @param {{ footprints?: object[], pads?: object[], drawings?: object[], texts?: object[] } | null} board
 * @param {'front' | 'back'} side
 * @param {typeof PcbSvgRendererDecorator} helpers
 * @returns {string}
 */
function renderComponentHitAreas(board, side, helpers) {
    const source = board || {}
    const visibleIds = visibleFootprintIds(
        (source.pads || []).filter((pad) => isVisibleOnSide(pad, side)),
        (source.drawings || []).filter(
            (drawing) =>
                isVisibleOnSide(drawing, side) &&
                isRenderableBoardLayer(drawing)
        ),
        (source.texts || []).filter((text) => {
            return (
                isVisibleOnSide(text, side) &&
                isVisibleText(text) &&
                !isExcludedReferenceText(text) &&
                isRenderableBoardLayer(text)
            )
        })
    )

    const hitAreas = (source.footprints || [])
        .filter((footprint) => visibleIds.has(footprint.id))
        .map((footprint) => renderComponentHitArea(footprint, helpers))
        .join('')

    return hitAreas
        ? '<g class="pcb-component-hit-areas">' + hitAreas + '</g>'
        : ''
}

/**
 * Renders one transparent component hit area.
 * @param {{ id: string, reference?: string, bounds?: object }} footprint
 * @param {typeof PcbSvgRendererDecorator} helpers
 * @returns {string}
 */
function renderComponentHitArea(footprint, helpers) {
    if (!footprint.bounds) return ''

    const bounds = Geometry.expandBounds(footprint.bounds, 0.4)
    return [
        '<rect',
        'class="pcb-component-hit-area"',
        `data-footprint-id="${helpers.escapeAttribute(footprint.id)}"`,
        `aria-label="${helpers.escapeAttribute(`Toggle highlight ${footprint.reference || footprint.id}`)}"`,
        `x="${helpers.formatNumber(bounds.minX)}"`,
        `y="${helpers.formatNumber(bounds.minY)}"`,
        `width="${helpers.formatNumber(bounds.width)}"`,
        `height="${helpers.formatNumber(bounds.height)}"`,
        // SVG 1.1 tools can treat the CSS keyword transparent as black.
        'fill="#000000" fill-opacity="0"',
        'pointer-events="all"/>'
    ].join(' ')
}

/**
 * Finds footprint ids that have visible renderable content.
 * @param {object[]} pads
 * @param {object[]} drawings
 * @param {object[]} texts
 * @returns {Set<string>}
 */
function visibleFootprintIds(pads, drawings, texts) {
    const ids = new Set()
    pads.forEach((pad) => addFootprintId(ids, pad.footprintId))
    drawings.forEach((drawing) => addFootprintId(ids, drawing.ownerId))
    texts.forEach((text) => addFootprintId(ids, text.ownerId))
    return ids
}

/**
 * Adds a real footprint id to a set.
 * @param {Set<string>} ids
 * @param {unknown} value
 * @returns {void}
 */
function addFootprintId(ids, value) {
    const id = String(value || '').trim()
    if (id && id !== 'board') ids.add(id)
}

/**
 * Inserts overlay markup before the closing scene group.
 * @param {string} markup
 * @param {string} overlayMarkup
 * @returns {string}
 */
function insertBeforeSceneEnd(markup, overlayMarkup) {
    if (!overlayMarkup) return markup
    return /<\/g><\/svg>\s*$/u.test(markup)
        ? markup.replace(/<\/g><\/svg>\s*$/u, overlayMarkup + '</g></svg>')
        : PcbSvgRendererDecorator.insertBeforeSvgEnd(markup, overlayMarkup)
}

/**
 * Checks whether an item is visible on the selected side.
 * @param {{ side?: string }} item
 * @param {'front' | 'back'} side
 * @returns {boolean}
 */
function isVisibleOnSide(item, side) {
    return item.side === 'both' || item.side === side
}

/**
 * Checks KiCad text visibility.
 * @param {{ visible?: boolean }} text
 * @returns {boolean}
 */
function isVisibleText(text) {
    return text.visible !== false
}

/**
 * Checks whether this is an assembly-excluded footprint reference.
 * @param {{ propertyName?: string, excludeFromPositionFiles?: boolean }} text
 * @returns {boolean}
 */
function isExcludedReferenceText(text) {
    return (
        text.excludeFromPositionFiles === true &&
        text.propertyName === 'Reference'
    )
}

/**
 * Checks whether a KiCad layer belongs in the visible board render.
 * @param {{ layer?: string }} item
 * @returns {boolean}
 */
function isRenderableBoardLayer(item) {
    return String(item.layer || '')
        .split(',')
        .some((layer) => isRenderableLayerName(layer.trim()))
}

/**
 * Checks a single KiCad layer name.
 * @param {string} layer
 * @returns {boolean}
 */
function isRenderableLayerName(layer) {
    return (
        layer.endsWith('.Cu') ||
        layer.endsWith('.Mask') ||
        layer.endsWith('.SilkS')
    )
}
