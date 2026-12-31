// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import { deflateSync, inflateSync, strFromU8, strToU8 } from 'fflate'
import { RenderPalette } from '../ui/RenderPalette.mjs'
import { StylePresets } from '../ui/StylePresets.mjs'
import { AppState } from './AppState.mjs'
import { BoardSources } from './BoardSources.mjs'
import { StudioSettings } from './StudioSettings.mjs'

const parameters = [
    'demo',
    'url',
    'github',
    'ref',
    'view',
    'panel',
    'camera',
    'side',
    'profile',
    'scheme',
    'component',
    // Opens the analytics settings and must not travel with a shared board.
    'privacy'
]
// Web servers reject long query strings. Larger selections use the fragment.
const maxComponents = 40
const maxEdits = 65536

/**
 * Reads and writes the address that opens a board with the same view again.
 * The query follows the links of ECAD Forge. Names of local files, badge texts
 * and custom colors go into the fragment, which browsers do not send to the
 * web server.
 */
export class ViewLink {
    static #defaults = new AppState().getSnapshot()

    /**
     * Reads a link. Every value is checked, since anybody can write one.
     * @param {string} href
     * @returns {{ source: { demo?: string, url?: string, document?: string }, place: { view: string, panel: string, camera: string }, side: string, profile: string, scheme: string, components: string[], edits: Record<string, any> } | null}
     */
    static read(href) {
        const { searchParams: query, hash } = new URL(href)
        const fragment = new URLSearchParams(hash.slice(1))
        const source = ViewLink.#source(query, fragment)
        if (!source) return null
        const choose = (key, first, ...others) =>
            others.includes(query.get(key)) ? query.get(key) : first
        const edits = ViewLink.#decode(fragment.get('edits'))
        return {
            source,
            place: {
                view: choose('view', '2d', '3d'),
                panel: choose('panel', 'colors', 'lights', 'annotations'),
                camera: choose('camera', 'isometric', 'top', 'bottom')
            },
            side: choose('side', 'front', 'back'),
            profile: choose('profile', 'manual', 'kicad', 'altium'),
            // Without a scheme, examples open like those on the start page.
            scheme: query.get('scheme') || (source.demo ? 'copper' : 'default'),
            components: query
                .getAll('component')
                .concat(
                    Array.isArray(edits.components) ? edits.components : []
                ),
            edits
        }
    }

    /**
     * Writes the address of the open board. Unrelated parameters stay in place.
     * @param {string} href Current address.
     * @param {{ source: { demo?: string, url?: string, document?: string }, place: { view: string, panel: string, camera: string }, snapshot: object, footprints: { id: string, reference: string }[] }} current
     * @returns {string}
     */
    static write(href, { source, place, snapshot, footprints }) {
        const url = new URL(ViewLink.clear(href))
        const scheme = StylePresets.identify(snapshot.layerStyles)
        const components = ViewLink.#names(
            snapshot.highlightedFootprints,
            footprints
        )
        const listed = components.length <= maxComponents
        const set = (key, value, initial) => {
            if (value && value !== initial) url.searchParams.set(key, value)
        }
        set('demo', source.demo)
        set('url', source.url)
        set('view', place.view)
        set('panel', place.panel, 'colors')
        set('camera', place.camera, 'isometric')
        set('side', snapshot.side, 'front')
        set('profile', snapshot.renderPreset, 'manual')
        set('scheme', scheme)
        if (listed)
            for (const name of components)
                url.searchParams.append('component', name)

        const fragment = new URLSearchParams()
        if (source.document) fragment.set('document', source.document)
        const edits = ViewLink.#encode({
            ...ViewLink.#edits(snapshot, scheme),
            ...(!listed && { components })
        })
        if (edits) fragment.set('edits', edits)
        url.hash = fragment
        return url.href
    }

    /**
     * Removes the board and its view from an address.
     * @param {string} href
     * @returns {string}
     */
    static clear(href) {
        const url = new URL(href)
        for (const key of parameters) url.searchParams.delete(key)
        url.hash = ''
        return url.href
    }

    /**
     * Compares two sources. Local boards can only be recognized by file name.
     * @param {{ demo?: string, url?: string, document?: string }} a
     * @param {{ demo?: string, url?: string, document?: string } | null} b
     * @returns {boolean}
     */
    static isSame(a, b) {
        return (
            a.demo === b?.demo &&
            a.url === b?.url &&
            a.document?.toLowerCase() === b?.document?.toLowerCase()
        )
    }

    /**
     * Converts a link to settings for the state container, which validates them.
     * @param {ReturnType<typeof ViewLink.read>} link
     * @param {{ id: string, reference: string }[]} footprints Parts of the opened board.
     * @param {string} [mask] Original KiCad mask for an unstyled link.
     * @returns {object}
     */
    static settings(
        { side, profile, scheme, components, edits },
        footprints,
        mask
    ) {
        const layerStyles = RenderPalette.mergeStyles(
            StylePresets.create(scheme),
            edits.layers ?? {}
        )
        return {
            side,
            renderPreset: profile,
            layerStyles,
            studio: StudioSettings.forBoard(
                layerStyles,
                edits.studio,
                profile === 'manual' ? mask : undefined
            ),
            highlightedFootprints: components
                .map(
                    (name) =>
                        footprints.find(({ id }) => id === name) ??
                        footprints.find(({ reference }) => reference === name)
                )
                .filter(Boolean)
                .map(({ id }) => id),
            highlightColor:
                edits.highlightColor ?? ViewLink.#defaults.highlightColor,
            badgeStyle: {
                ...ViewLink.#defaults.badgeStyle,
                ...edits.badgeStyle
            },
            badges: ViewLink.#badges(edits.badges)
        }
    }

    /** A bundled example, a file on GitHub or the name of a local board, in this order. */
    static #source(query, fragment) {
        const demo = (query.get('demo') ?? '').toLowerCase()
        if (BoardSources.files({ demo }).length) return { demo }
        const path = query.get('github')
        const url =
            query.get('url') ||
            (path && BoardSources.shorthand(path, query.get('ref')))
        if (url) return { url }
        const document = fragment.get('document')
        return document ? { document } : null
    }

    /** Use readable references. Parts that share one are listed by their id. */
    static #names(ids, footprints) {
        return ids.map((id) => {
            const reference = footprints.find(
                (part) => part.id === id
            )?.reference
            const isUnique =
                reference &&
                footprints.filter((part) => part.reference === reference)
                    .length === 1
            return isUnique ? reference : id
        })
    }

    /** Collect only settings that differ from those of the named scheme. */
    static #edits(snapshot, scheme) {
        const { layerStyles, studio, highlightColor, badges, badgeStyle } =
            snapshot
        const defaults = ViewLink.#defaults
        const layers = {}
        if (scheme === 'custom') {
            for (const [key, style] of Object.entries(layerStyles))
                layers[key] = difference(style, defaults.layerStyles[key])
        }
        const studioEdits = difference(
            studio,
            StudioSettings.forBoard(layerStyles)
        )
        // With an authored mask, linking 3D back to default 2D colors is itself an edit.
        if (
            snapshot.board?.solderMaskColor &&
            scheme === 'default' &&
            studio.linked
        )
            studioEdits.linked = true
        return {
            layers: compact(layers),
            studio: studioEdits,
            badgeStyle: difference(badgeStyle, defaults.badgeStyle),
            ...(highlightColor !== defaults.highlightColor && {
                highlightColor
            }),
            badges: badges.map(({ text, x, y, rotation, side }) => [
                text,
                round(x),
                round(y),
                round(rotation),
                side
            ])
        }
    }

    /** Ids are assigned again, so a link cannot supply its own. */
    static #badges(rows) {
        if (!Array.isArray(rows)) return []
        return rows.filter(Array.isArray).map((row, index) => {
            const [text, x, y, rotation, side] = row
            return { id: 'badge-' + (index + 1), text, x, y, rotation, side }
        })
    }

    /** Pack the edits as URL-safe Base64, or nothing if there are none. */
    static #encode(edits) {
        const used = compact(edits)
        if (!Object.keys(used).length) return ''
        const bytes = deflateSync(strToU8(JSON.stringify(used)), { level: 9 })
        const text = btoa(strFromU8(bytes, true))
            .replaceAll('+', '-')
            .replaceAll('/', '_')
            .replace(/=+$/, '')
        return text.length <= maxEdits ? text : ''
    }

    /** A damaged or oversized part still opens the board with its basic view. */
    static #decode(text) {
        if (!text || text.length > maxEdits) return {}
        try {
            const bytes = strToU8(
                atob(text.replaceAll('-', '+').replaceAll('_', '/')),
                true
            )
            const edits = JSON.parse(strFromU8(inflateSync(bytes)))
            return edits && typeof edits === 'object' ? edits : {}
        } catch {
            return {}
        }
    }
}

/**
 * Returns the fields that differ from their initial value.
 * @param {Record<string, unknown>} value
 * @param {Record<string, unknown>} initial
 * @returns {Record<string, unknown>}
 */
function difference(value, initial) {
    return Object.fromEntries(
        Object.entries(value).filter(([key, item]) => item !== initial[key])
    )
}

/**
 * Drops empty objects and lists.
 * @param {Record<string, any>} value
 * @returns {Record<string, any>}
 */
function compact(value) {
    return Object.fromEntries(
        Object.entries(value).filter(
            ([, item]) =>
                typeof item !== 'object' || Object.keys(item).length > 0
        )
    )
}

/**
 * Limits coordinates to a precision that no drawing can show.
 * @param {number} value
 * @returns {number}
 */
function round(value) {
    return Math.round(value * 1000) / 1000
}
