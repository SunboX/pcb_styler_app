// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import { BadgeStyle } from '../ui/BadgeStyle.mjs'
import { RenderPalette } from '../ui/RenderPalette.mjs'
import { StylePresets } from '../ui/StylePresets.mjs'
import { ModelAssets } from './ModelAssets.mjs'
import { StudioSettings } from './StudioSettings.mjs'

/**
 * State container for the PCB styler workspace.
 */
export class AppState {
    /** @type {{ board: object | null, sourceFileName: string, boardSource: string, sourceBytes: Uint8Array | null, modelAssets: readonly { name: string, bytes: Uint8Array }[], sourceFormat: '' | 'kicad' | 'altium', side: 'front' | 'back', renderPreset: 'manual' | 'kicad' | 'altium', status: string, layerStyles: Record<string, object>, highlightedFootprints: string[], hoveredFootprintId: string, highlightColor: string, badges: object[], badgeStyle: object, studio: Readonly<object> }} */
    #state

    /** @type {Set<(snapshot: object, changedKeys: string[]) => void>} */
    #listeners

    /**
     * @param {{ board?: object | null, sourceFileName?: string, boardSource?: string, sourceBytes?: Uint8Array | ArrayBuffer | null, modelAssets?: object[], sourceFormat?: string, side?: 'front' | 'back', renderPreset?: string, status?: string, layerStyles?: Record<string, object>, colors?: Record<string, string>, highlightedFootprints?: unknown[], hoveredFootprintId?: unknown, highlightColor?: unknown, badges?: unknown[], badgeStyle?: unknown, studio?: unknown }} [initial]
     */
    constructor(initial = {}) {
        const layerStyles = RenderPalette.resolveStyles(
            initial.layerStyles,
            initial.colors
        )
        this.#state = {
            board: initial.board || null,
            sourceFileName: String(initial.sourceFileName || ''),
            boardSource: String(initial.boardSource || ''),
            sourceBytes: normalizeSourceBytes(initial.sourceBytes),
            modelAssets: ModelAssets.freeze(initial.modelAssets),
            sourceFormat: normalizeSourceFormat(initial.sourceFormat),
            side: initial.side === 'back' ? 'back' : 'front',
            renderPreset: normalizeRenderPreset(initial.renderPreset),
            status: String(initial.status || 'Ready.'),
            layerStyles,
            studio: StudioSettings.forBoard(
                layerStyles,
                initial.studio,
                initial.board?.solderMaskColor
            ),
            highlightedFootprints: normalizeFootprintIds(
                initial.highlightedFootprints
            ),
            hoveredFootprintId: normalizeFootprintId(
                initial.hoveredFootprintId
            ),
            highlightColor: RenderPalette.normalizeColor(
                initial.highlightColor,
                '#ff3b2b'
            ),
            badges: normalizeBadges(initial.badges),
            badgeStyle: BadgeStyle.normalize(initial.badgeStyle)
        }
        this.#listeners = new Set()
    }

    /**
     * Returns a readonly snapshot.
     * @returns {{ board: object | null, sourceFileName: string, boardSource: string, sourceBytes: Uint8Array | null, modelAssets: readonly { name: string, bytes: Uint8Array }[], sourceFormat: '' | 'kicad' | 'altium', side: 'front' | 'back', renderPreset: 'manual' | 'kicad' | 'altium', status: string, layerStyles: Record<string, object>, highlightedFootprints: readonly string[], hoveredFootprintId: string, highlightColor: string, badges: readonly object[], badgeStyle: object, studio: Readonly<object> }}
     */
    getSnapshot() {
        // Sliders may emit many snapshots per second. Copy the potentially
        // large file only if a reader actually asks for its source bytes.
        const source = this.#state.sourceBytes
        let copy
        return Object.freeze({
            ...this.#state,
            /** @returns {Uint8Array | null} This snapshot's private source. */
            get sourceBytes() {
                if (!source) return null
                return (copy ??= new Uint8Array(source))
            },
            layerStyles: freezeStyles(this.#state.layerStyles),
            highlightedFootprints: Object.freeze([
                ...this.#state.highlightedFootprints
            ]),
            badges: Object.freeze(
                this.#state.badges.map((badge) => Object.freeze({ ...badge }))
            ),
            badgeStyle: Object.freeze({ ...this.#state.badgeStyle })
        })
    }

    /**
     * Sets one state field and notifies listeners.
     * @param {'board' | 'sourceFileName' | 'boardSource' | 'sourceBytes' | 'modelAssets' | 'sourceFormat' | 'side' | 'renderPreset' | 'status' | 'layerStyles' | 'colors' | 'highlightedFootprints' | 'hoveredFootprintId' | 'highlightColor' | 'badges' | 'badgeStyle' | 'studio'} key
     * @param {object | string | null | Uint8Array | ArrayBuffer | Record<string, string> | unknown[]} value
     * @returns {object}
     */
    setValue(key, value) {
        return this.patch({ [key]: value })
    }

    /**
     * Applies multiple state fields.
     * @param {{ board?: object | null, sourceFileName?: string, boardSource?: string, sourceBytes?: Uint8Array | ArrayBuffer | null, modelAssets?: object[], sourceFormat?: string, side?: 'front' | 'back', renderPreset?: string, status?: string, layerStyles?: Record<string, object>, colors?: Record<string, string>, highlightedFootprints?: unknown[], hoveredFootprintId?: unknown, highlightColor?: unknown, badges?: unknown[], badgeStyle?: unknown, studio?: unknown }} patch
     * @returns {object}
     */
    patch(patch) {
        if ('board' in patch) {
            this.#state.board = patch.board || null
            this.#state.highlightedFootprints = []
            this.#state.hoveredFootprintId = ''
            this.#state.badges = []
            if (!('boardSource' in patch)) this.#state.boardSource = ''
            if (!('sourceBytes' in patch)) this.#state.sourceBytes = null
            if (!('sourceFormat' in patch)) this.#state.sourceFormat = ''
        }
        if ('sourceFileName' in patch) {
            this.#state.sourceFileName = String(patch.sourceFileName || '')
        }
        if ('boardSource' in patch) {
            this.#state.boardSource = String(patch.boardSource || '')
        }
        if ('sourceBytes' in patch) {
            this.#state.sourceBytes = normalizeSourceBytes(patch.sourceBytes)
        }
        if ('board' in patch || 'modelAssets' in patch) {
            this.#state.modelAssets = ModelAssets.freeze(patch.modelAssets)
        }
        if ('sourceFormat' in patch) {
            this.#state.sourceFormat = normalizeSourceFormat(patch.sourceFormat)
        }
        if ('side' in patch) {
            this.#state.side = patch.side === 'back' ? 'back' : 'front'
        }
        if ('renderPreset' in patch) {
            this.#state.renderPreset = normalizeRenderPreset(patch.renderPreset)
        }
        if ('status' in patch) this.#state.status = String(patch.status || '')
        if ('layerStyles' in patch) {
            this.#state.layerStyles = RenderPalette.mergeStyles(
                this.#state.layerStyles,
                patch.layerStyles
            )
        }
        if ('colors' in patch) {
            this.#state.layerStyles = RenderPalette.mergeStyles(
                this.#state.layerStyles,
                RenderPalette.stylesFromColors(patch.colors)
            )
        }
        if ('board' in patch) {
            this.#state.studio = StudioSettings.forBoard(
                this.#state.layerStyles,
                patch.studio,
                patch.board?.solderMaskColor
            )
        } else {
            if ('studio' in patch) {
                this.#state.studio = StudioSettings.normalize(
                    patch.studio,
                    this.#state.studio
                )
            }
            if (
                this.#state.studio.linked &&
                ('layerStyles' in patch ||
                    'colors' in patch ||
                    patch.studio?.linked === true)
            ) {
                this.#state.studio = StudioSettings.forBoard(
                    this.#state.layerStyles,
                    this.#state.studio
                )
            }
        }
        if ('highlightedFootprints' in patch) {
            this.#state.highlightedFootprints = normalizeFootprintIds(
                patch.highlightedFootprints
            )
        }
        if ('hoveredFootprintId' in patch) {
            this.#state.hoveredFootprintId = normalizeFootprintId(
                patch.hoveredFootprintId
            )
        }
        if ('highlightColor' in patch) {
            this.#state.highlightColor = RenderPalette.normalizeColor(
                patch.highlightColor,
                this.#state.highlightColor
            )
        }
        if ('badges' in patch) {
            this.#state.badges = normalizeBadges(patch.badges)
        }
        if ('badgeStyle' in patch) {
            this.#state.badgeStyle = BadgeStyle.normalize(
                patch.badgeStyle,
                this.#state.badgeStyle
            )
        }

        return this.#emit(Object.keys(patch))
    }

    /**
     * Subscribes to state changes.
     * @param {(snapshot: object, changedKeys: string[]) => void} callback
     * @returns {() => void}
     */
    subscribe(callback) {
        if (typeof callback !== 'function') return () => {}

        this.#listeners.add(callback)
        callback(this.getSnapshot(), [])

        return () => {
            this.#listeners.delete(callback)
        }
    }

    /**
     * Emits a fresh state snapshot to all listeners.
     * @param {string[]} changedKeys Keys supplied in the originating patch.
     * @returns {object}
     */
    #emit(changedKeys) {
        const snapshot = this.getSnapshot()
        this.#listeners.forEach((listener) => listener(snapshot, changedKeys))
        return snapshot
    }
}

/**
 * Freezes a one-level layer style map for snapshots.
 * @param {Record<string, object>} layerStyles
 * @returns {Record<string, object>}
 */
function freezeStyles(layerStyles) {
    return Object.freeze(
        Object.fromEntries(
            Object.entries(layerStyles).map(([key, value]) => [
                key,
                Object.freeze({ ...value })
            ])
        )
    )
}

/**
 * Normalizes source bytes from loader and state inputs.
 * @param {Uint8Array | ArrayBuffer | null | undefined} value
 * @returns {Uint8Array | null}
 */
function normalizeSourceBytes(value) {
    if (value instanceof Uint8Array) return new Uint8Array(value)
    if (value instanceof ArrayBuffer) return new Uint8Array(value.slice(0))
    return null
}

/**
 * Normalizes the source format marker.
 * @param {unknown} value
 * @returns {'' | 'kicad' | 'altium'}
 */
function normalizeSourceFormat(value) {
    const normalized = String(value || '')
        .trim()
        .toLowerCase()
    if (normalized === 'kicad' || normalized === 'altium') return normalized
    return ''
}

/**
 * Normalizes the render style preset.
 * @param {unknown} value
 * @returns {'manual' | 'kicad' | 'altium'}
 */
export function normalizeRenderPreset(value) {
    return StylePresets.normalizeRenderPreset(value)
}

/**
 * Normalizes a footprint id for state storage.
 * @param {unknown} value
 * @returns {string}
 */
function normalizeFootprintId(value) {
    return typeof value === 'string' ? value.trim() : ''
}

/**
 * Normalizes a list of footprint ids, preserving first occurrence order.
 * @param {unknown} value
 * @returns {string[]}
 */
function normalizeFootprintIds(value) {
    if (!Array.isArray(value)) return []

    return [
        ...new Set(
            value
                .map((item) => normalizeFootprintId(item))
                .filter((item) => item.length > 0)
        )
    ]
}

/**
 * Normalizes editable badge annotations.
 * @param {unknown} value
 * @returns {{ id: string, text: string, x: number, y: number, rotation: number, side: 'front' | 'back' }[]}
 */
function normalizeBadges(value) {
    if (!Array.isArray(value)) return []

    return value.map(normalizeBadge).filter(Boolean)
}

/**
 * Normalizes one badge annotation.
 * @param {unknown} value
 * @returns {{ id: string, text: string, x: number, y: number, rotation: number, side: 'front' | 'back' } | null}
 */
function normalizeBadge(value) {
    if (!value || typeof value !== 'object') return null

    const badge = /** @type {Record<string, unknown>} */ (value)
    const id = String(badge.id || '').trim()
    const text = String(badge.text ?? '').trim()
    const x = Number(badge.x)
    const y = Number(badge.y)
    if (!id || !Number.isFinite(x) || !Number.isFinite(y)) return null

    return {
        id,
        text,
        x,
        y,
        rotation: normalizeRotation(badge.rotation),
        side: badge.side === 'back' ? 'back' : 'front'
    }
}

/**
 * Normalizes badge rotation to a positive degree value.
 * @param {unknown} value
 * @returns {number}
 */
function normalizeRotation(value) {
    const rotation = Number(value)
    if (!Number.isFinite(rotation)) return 0

    const normalized = rotation % 360
    return normalized < 0 ? normalized + 360 : normalized
}
