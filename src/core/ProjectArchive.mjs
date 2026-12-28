// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { normalizeRenderPreset } from './AppState.mjs'
import { ModelAssets } from './ModelAssets.mjs'
import { StudioSettings } from './StudioSettings.mjs'

const projectFormat = 'pcb-styler-project'
const legacyProjectFormats = new Set([projectFormat, 'pcb-marker-project'])
const projectSettingsFile = 'settings.json'
const maxBytes = 256 * 1024 * 1024
const maxEntries = 10000

/**
 * Creates and reads portable PCB Styler project ZIP archives.
 */
export class ProjectArchive {
    /**
     * Creates a project ZIP containing the current PCB source and settings JSON.
     * @param {{ sourceFileName?: string, boardSource?: string, sourceBytes?: Uint8Array | null, modelAssets?: readonly {name: string, bytes: Uint8Array}[], sourceFormat?: string, side?: string, renderPreset?: string, layerStyles?: Record<string, object>, highlightedFootprints?: readonly string[], highlightColor?: string, badges?: readonly object[], badgeStyle?: object, studio?: object }} snapshot
     * @returns {Uint8Array}
     */
    static create(snapshot) {
        const sourceBytes = ProjectArchive.#sourceBytesFromSnapshot(snapshot)
        if (!sourceBytes) {
            throw new Error('No PCB source is available for project export.')
        }

        const sourceFormat = ProjectArchive.#sourceFormatFromSnapshot(snapshot)
        const pcbFileName = ProjectArchive.pcbFileName(
            snapshot.sourceFileName,
            sourceFormat
        )
        const payload = {
            app: 'PCB Styler',
            format: projectFormat,
            formatVersion: 1,
            sourceFileName: String(snapshot.sourceFileName || pcbFileName),
            sourceFormat,
            pcbFileName,
            boardFileName: pcbFileName,
            settings: ProjectArchive.settingsFromSnapshot(snapshot)
        }

        const models = {}
        for (const asset of snapshot.modelAssets || []) {
            const path = ModelAssets.path(asset.name)
            if (path && ModelAssets.isModelFile(path))
                models[path] = asset.bytes
        }
        const files = {
            ...models,
            [pcbFileName]: sourceBytes,
            [projectSettingsFile]: strToU8(JSON.stringify(payload, null, 4))
        }
        // Never offer a download that this application could not reopen.
        const data = Object.values(files)
        ProjectArchive.#checkSize(
            data.length,
            data.reduce((n, file) => n + file.byteLength, 0)
        )
        return zipSync(files)
    }

    /**
     * Finds a PCB Styler project in direct entries or nested ZIP entries.
     * @param {{ name: string, bytes: Uint8Array }[]} entries
     * @returns {{ boardEntry: { name: string, bytes: Uint8Array }, settings: object } | null}
     */
    static find(entries) {
        return ProjectArchive.findInGroups(ProjectArchive.entryGroups(entries))
    }

    /** Locate project settings after a single expansion of the selected archives. */
    static findInGroups(groups) {
        for (const group of groups) {
            const payload = ProjectArchive.#readSettings(group)
            if (!payload) continue

            const boardEntry = ProjectArchive.#findBoardEntry(
                group,
                payload.boardFileName || payload.pcbFileName
            )
            if (!boardEntry) {
                throw new Error(
                    'Project ZIP settings.json does not match a PCB file.'
                )
            }

            return {
                boardEntry,
                settings: ProjectArchive.#settingsFromPayload(payload)
            }
        }

        return null
    }

    /**
     * Creates a settings object from a state snapshot.
     * @param {{ side?: string, renderPreset?: string, layerStyles?: Record<string, object>, highlightedFootprints?: readonly string[], highlightColor?: string, badges?: readonly object[], badgeStyle?: object, studio?: object }} snapshot
     * @returns {{ side: string, renderPreset: string, layerStyles: Record<string, object>, highlightedFootprints: readonly string[], highlightColor: string, badges: readonly object[], badgeStyle: object, studio?: object }}
     */
    static settingsFromSnapshot(snapshot) {
        return {
            side: snapshot.side === 'back' ? 'back' : 'front',
            renderPreset: normalizeRenderPreset(snapshot.renderPreset),
            layerStyles: cloneJson(snapshot.layerStyles || {}),
            highlightedFootprints: cloneJson(
                snapshot.highlightedFootprints || []
            ),
            highlightColor: String(snapshot.highlightColor || '#ff3b2b'),
            badges: cloneJson(snapshot.badges || []),
            badgeStyle: cloneJson(snapshot.badgeStyle || {}),
            ...(snapshot.studio && {
                studio: StudioSettings.normalize(snapshot.studio)
            })
        }
    }

    /**
     * Creates a portable project archive filename from a source board path.
     * @param {string | undefined} sourceFileName
     * @returns {string}
     */
    static projectFileName(sourceFileName) {
        return (
            ProjectArchive.#safeBaseName(sourceFileName, 'pcb') + '-project.zip'
        )
    }

    /**
     * Creates the PCB entry filename used inside exported project archives.
     * @param {string | undefined} sourceFileName
     * @param {string | undefined} [sourceFormat]
     * @returns {string}
     */
    static pcbFileName(sourceFileName, sourceFormat = 'kicad') {
        const extension = sourceFormat === 'altium' ? '.PcbDoc' : '.kicad_pcb'
        return ProjectArchive.#safeBaseName(sourceFileName, 'pcb') + extension
    }

    /**
     * Returns direct entries and archive contents as entry groups.
     * @param {{ name: string, bytes: Uint8Array }[]} entries
     * @returns {{ name: string, bytes: Uint8Array }[][]}
     */
    static entryGroups(entries) {
        const direct = (entries || []).filter(({ name }) => !isZipFile(name))
        const groups = [direct]
        // Keep a single expansion budget across the project and any models.zip.
        let total = 0
        let count = 0
        /** Extract only board inputs and one level of nested model archives. */
        const extract = (bytes, modelsOnly = false) => {
            const files = unzipSync(bytes, {
                /** Check the uncompressed size before allocating the output. */
                filter({ name, originalSize }) {
                    const path = ModelAssets.path(name)
                    if (!path) return false
                    if (!ModelAssets.isModelFile(path)) {
                        const base = pathBaseName(path).toLowerCase()
                        if (modelsOnly) return false
                        if (
                            !isSupportedBoardFile(path) &&
                            !/\.kicad_\w+$/iu.test(path) &&
                            base !== projectSettingsFile &&
                            base !== 'models.zip'
                        )
                            return false
                    }
                    total += originalSize
                    ProjectArchive.#checkSize(++count, total)
                    return true
                }
            })
            const group = []
            for (const [name, data] of Object.entries(files)) {
                if (isZipFile(name)) group.push(...extract(data, true))
                else group.push({ name, bytes: data })
            }
            return group
        }
        for (const entry of entries || []) {
            if (isZipFile(entry.name)) groups.push(extract(entry.bytes))
        }
        return groups
    }

    /** Bound decompression and the number of records across related ZIP files. */
    static #checkSize(count, size) {
        if (count > maxEntries || size > maxBytes)
            throw new Error('Project ZIP exceeds 256 MiB or 10,000 files.')
    }

    /**
     * Reads a project settings payload from an entry group.
     * @param {{ name: string, bytes: Uint8Array }[]} entries
     * @returns {Record<string, unknown> | null}
     */
    static #readSettings(entries) {
        const entry = entries.find(
            (item) => pathBaseName(item.name) === projectSettingsFile
        )
        if (!entry) return null

        try {
            const payload = JSON.parse(strFromU8(entry.bytes))
            if (!legacyProjectFormats.has(payload?.format)) return null
            return payload
        } catch {
            return null
        }
    }

    /**
     * Finds the preferred board entry or falls back to the first board entry.
     * @param {{ name: string, bytes: Uint8Array }[]} entries
     * @param {unknown} preferredFileName
     * @returns {{ name: string, bytes: Uint8Array } | null}
     */
    static #findBoardEntry(entries, preferredFileName) {
        const preferred = String(preferredFileName || '')
        if (preferred) {
            const match = entries.find((entry) => {
                return (
                    entry.name === preferred ||
                    pathBaseName(entry.name) === pathBaseName(preferred)
                )
            })
            if (match && isSupportedBoardFile(match.name)) return match
        }

        return (
            entries
                .filter((entry) => !entry.name.startsWith('__MACOSX/'))
                .find((entry) => isSupportedBoardFile(entry.name)) || null
        )
    }

    /**
     * Resolves the PCB source bytes stored in an exported project.
     * @param {{ boardSource?: string, sourceBytes?: Uint8Array | null }} snapshot
     * @returns {Uint8Array | null}
     */
    static #sourceBytesFromSnapshot(snapshot) {
        if (snapshot.sourceBytes instanceof Uint8Array) {
            return new Uint8Array(snapshot.sourceBytes)
        }

        const boardSource = String(snapshot.boardSource || '')
        return boardSource ? strToU8(boardSource) : null
    }

    /**
     * Resolves the project board source format.
     * @param {{ sourceFileName?: string, sourceFormat?: string }} snapshot
     * @returns {'kicad' | 'altium'}
     */
    static #sourceFormatFromSnapshot(snapshot) {
        const explicit = String(snapshot.sourceFormat || '').toLowerCase()
        if (explicit === 'altium') return 'altium'
        if (explicit === 'kicad') return 'kicad'
        return /\.pcbdoc$/i.test(String(snapshot.sourceFileName || ''))
            ? 'altium'
            : 'kicad'
    }

    /**
     * Reads the settings object from a validated settings payload.
     * @param {Record<string, unknown>} payload
     * @returns {object}
     */
    static #settingsFromPayload(payload) {
        return payload.settings && typeof payload.settings === 'object'
            ? payload.settings
            : {}
    }

    /**
     * Creates a safe basename without a file extension.
     * @param {string | undefined} sourceFileName
     * @param {string} fallback
     * @returns {string}
     */
    static #safeBaseName(sourceFileName, fallback) {
        const base = pathBaseName(String(sourceFileName || fallback))
            .replace(/\.kicad_pcb$/i, '')
            .replace(/\.pcbdoc$/i, '')
            .replace(/\.zip$/i, '')
            .replace(/[^a-z0-9._-]+/gi, '-')
            .replace(/^-+|-+$/g, '')

        return base || fallback
    }
}

/**
 * Clones JSON-safe settings values.
 * @param {unknown} value
 * @returns {any}
 */
function cloneJson(value) {
    return JSON.parse(JSON.stringify(value))
}

/**
 * Returns the filename segment of a path-like value.
 * @param {string} value
 * @returns {string}
 */
function pathBaseName(value) {
    return (
        String(value || '')
            .split('/')
            .pop() || ''
    )
}

/**
 * Returns true for supported board filenames.
 * @param {string} fileName
 * @returns {boolean}
 */
function isSupportedBoardFile(fileName) {
    return /\.(kicad_pcb|pcbdoc)$/i.test(String(fileName || ''))
}

/**
 * Returns true for ZIP filenames.
 * @param {string} fileName
 * @returns {boolean}
 */
function isZipFile(fileName) {
    return /\.zip$/i.test(String(fileName || ''))
}
