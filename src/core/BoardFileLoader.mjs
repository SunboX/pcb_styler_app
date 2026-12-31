// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import { strFromU8 } from 'fflate'
import { KicadProjectLoader } from 'kicad-toolkit/extensions'
import { AltiumExtensionResolver } from 'altium-toolkit/extensions'
import { Parser as AltiumParser } from 'altium-toolkit/parser'
import { ModelAssets } from './ModelAssets.mjs'
import { ProjectArchive } from './ProjectArchive.mjs'

/**
 * Loads PCB documents through the matching format toolkit.
 */
export class BoardFileLoader {
    /** @type {{ findBoardEntry?: (entries: object[]) => object | null, loadEntries?: (entries: object[]) => Promise<object> | object, loadFiles?: (files: FileList | File[]) => Promise<object> | object }} */
    #kicadLoader

    /** @type {{ parseArrayBuffer: (fileName: string, arrayBuffer: ArrayBuffer) => object }} */
    #altiumParser

    /**
     * @param {{ kicadLoader?: object, altiumParser?: object }} [dependencies]
     */
    constructor(dependencies = {}) {
        this.#kicadLoader = dependencies.kicadLoader || KicadProjectLoader
        this.#altiumParser = dependencies.altiumParser || {
            parseArrayBuffer: BoardFileLoader.#parseAltium
        }
    }

    /**
     * Loads browser File objects.
     * @param {FileList | File[]} files
     * @returns {Promise<{ board: object, sourceFileName: string, sourceText: string, sourceBytes: Uint8Array | null, modelAssets: { name: string, bytes: Uint8Array }[], projectSettings: object | null, sourceFormat: 'kicad' | 'altium' }>}
     */
    async loadFiles(files) {
        const entries = await BoardFileLoader.#entriesFromFiles(files)
        return this.loadEntries(entries)
    }

    /**
     * Loads named byte entries.
     * @param {{ name: string, bytes: Uint8Array }[]} entries
     * @returns {Promise<{ board: object, sourceFileName: string, sourceText: string, sourceBytes: Uint8Array | null, modelAssets: { name: string, bytes: Uint8Array }[], projectSettings: object | null, sourceFormat: 'kicad' | 'altium' }>}
     */
    async loadEntries(entries) {
        const groups = ProjectArchive.entryGroups(
            BoardFileLoader.#normalizeEntries(entries)
        )
        const expanded = groups.flat()
        const result = await this.#loadBoard(
            groups,
            expanded.filter(({ name }) => !ModelAssets.isModelFile(name))
        )
        return {
            ...result,
            modelAssets: await ModelAssets.collect(result.board, expanded)
        }
    }

    /** Preserve direct file priority and keep model files out of the PCB parsers. */
    async #loadBoard(groups, normalizedEntries) {
        const directEntry = BoardFileLoader.#findDirectSupportedEntry(groups[0])

        if (directEntry?.format === 'altium') {
            return this.#loadAltiumEntry(directEntry.entry)
        }

        const project = ProjectArchive.findInGroups(groups)
        if (project) {
            if (BoardFileLoader.isAltiumBoardFile(project.boardEntry.name)) {
                return this.#loadAltiumEntry(
                    project.boardEntry,
                    project.settings
                )
            }

            return this.#loadKicadEntries(
                [project.boardEntry],
                project.settings
            )
        }

        if (
            directEntry?.format === 'kicad' ||
            this.#findKicadBoardEntry(normalizedEntries)
        ) {
            return this.#loadKicadEntries(normalizedEntries)
        }

        const altiumEntry =
            BoardFileLoader.findAltiumBoardEntry(normalizedEntries)
        if (altiumEntry) {
            return this.#loadAltiumEntry(altiumEntry)
        }

        throw new Error(
            'No supported PCB file found. Open a KiCad .kicad_pcb file, an Altium .PcbDoc file, or a project ZIP.'
        )
    }

    /**
     * Finds a direct or archived Altium PCB entry.
     * @param {{ name: string, bytes: Uint8Array }[]} entries
     * @returns {{ name: string, bytes: Uint8Array } | null}
     */
    static findAltiumBoardEntry(entries) {
        return (
            ProjectArchive.entryGroups(entries)
                .flat()
                .find((entry) =>
                    BoardFileLoader.isAltiumBoardFile(entry.name)
                ) || null
        )
    }

    /** True for a supported model or an OBJ material library. */
    static isModelFile(fileName) {
        return ModelAssets.isModelFile(fileName)
    }

    /**
     * Returns true for Altium PCB document filenames.
     * @param {string} fileName
     * @returns {boolean}
     */
    static isAltiumBoardFile(fileName) {
        return /\.pcbdoc$/i.test(String(fileName || ''))
    }

    /**
     * Returns true for ZIP filenames.
     * @param {string} fileName
     * @returns {boolean}
     */
    static isZipFile(fileName) {
        return /\.zip$/i.test(String(fileName || ''))
    }

    /**
     * Reads File-like objects into named byte entries.
     * @param {FileList | File[]} files
     * @returns {Promise<{ name: string, bytes?: Uint8Array, file?: File }[]>}
     */
    static async #entriesFromFiles(files) {
        return Promise.all(
            Array.from(files || []).map(async (file) => {
                const name = String(file.name || '')
                if (ModelAssets.isModelFile(name)) {
                    return { name: file.webkitRelativePath || name, file }
                }
                return { name, bytes: new Uint8Array(await file.arrayBuffer()) }
            })
        )
    }

    /**
     * Normalizes named byte entries.
     * @param {{ name: string, bytes: Uint8Array }[]} entries
     * @returns {{ name: string, bytes: Uint8Array }[]}
     */
    static #normalizeEntries(entries) {
        return Array.from(entries || []).map((entry) => ({
            name: String(entry.name || ''),
            ...(entry.file && { file: entry.file }),
            bytes:
                entry.bytes instanceof Uint8Array
                    ? entry.bytes
                    : new Uint8Array(entry.bytes || [])
        }))
    }

    /**
     * Finds the first direct supported board file in user-selected order.
     * @param {{ name: string, bytes: Uint8Array }[]} entries
     * @returns {{ format: 'kicad' | 'altium', entry: { name: string, bytes: Uint8Array } } | null}
     */
    static #findDirectSupportedEntry(entries) {
        for (const entry of entries) {
            if (BoardFileLoader.isAltiumBoardFile(entry.name)) {
                return { format: 'altium', entry }
            }
            if (/\.kicad_pcb$/i.test(entry.name)) {
                return { format: 'kicad', entry }
            }
        }

        return null
    }

    /**
     * Delegates KiCad loading to kicad-toolkit.
     * @param {{ name: string, bytes: Uint8Array }[]} entries
     * @param {object | null} [projectSettings]
     * @returns {Promise<{ board: object, sourceFileName: string, sourceText: string, sourceBytes: Uint8Array | null, projectSettings: object | null, sourceFormat: 'kicad' }>}
     */
    async #loadKicadEntries(entries, projectSettings = null) {
        if (typeof this.#kicadLoader.loadEntries === 'function') {
            const boardEntry = this.#findKicadBoardEntry(entries)
            const result = await this.#kicadLoader.loadEntries(entries)
            return BoardFileLoader.#normalizeKicadLoadResult(
                result,
                boardEntry,
                projectSettings
            )
        }

        throw new Error('KiCad loader does not support named entries.')
    }

    /**
     * Keep one native board for both views, with the original model placement
     * and font metrics preserved by the toolkit's full decoder.
     * @param {string} fileName Board file name.
     * @param {ArrayBuffer} data Original bytes.
     * @returns {object|null} Board document for rendering.
     */
    static #parseAltium(fileName, data) {
        const document = AltiumParser.parse(
            { fileName, data },
            { extensions: ['altium.view-model'], decodeAssets: 'full' }
        )
        return AltiumExtensionResolver.nativeModel(document)
    }

    /**
     * Parses one Altium PCB entry.
     * @param {{ name: string, bytes: Uint8Array }} entry
     * @param {object | null} [projectSettings]
     * @returns {{ board: object, sourceFileName: string, sourceText: string, sourceBytes: Uint8Array, projectSettings: object | null, sourceFormat: 'altium' }}
     */
    #loadAltiumEntry(entry, projectSettings = null) {
        const board = this.#altiumParser.parseArrayBuffer(
            entry.name,
            BoardFileLoader.#bytesToArrayBuffer(entry.bytes)
        )
        if (board?.kind !== 'pcb' || !board?.pcb) {
            throw new Error('Altium file is not a PCB document: ' + entry.name)
        }

        const keys = AltiumExtensionResolver.componentKeys(board)
        const parts = board.pcb.components || []
        // Repeated references must have the same selection IDs in SVG, 3D and exports.
        const hasKeys = keys.some(
            (key, index) => key && key !== parts[index].designator
        )
        const keyedBoard = hasKeys
            ? {
                  ...board,
                  pcb: {
                      ...board.pcb,
                      components: parts.map((part, index) =>
                          keys[index] && keys[index] !== part.designator
                              ? { ...part, componentKey: keys[index] }
                              : part
                      )
                  }
              }
            : board
        return {
            board: keyedBoard,
            sourceFileName: entry.name,
            sourceText: '',
            sourceBytes: new Uint8Array(entry.bytes),
            projectSettings,
            sourceFormat: 'altium'
        }
    }

    /**
     * Finds whether entries include a KiCad board.
     * @param {{ name: string, bytes: Uint8Array }[]} entries
     * @returns {object | null}
     */
    #findKicadBoardEntry(entries) {
        if (typeof this.#kicadLoader.findBoardEntry === 'function') {
            const entry = this.#kicadLoader.findBoardEntry(entries)
            if (entry) return entry
        }

        return entries.find((entry) => /\.kicad_pcb$/i.test(entry.name)) || null
    }

    /**
     * Normalizes old board-only and new full-project KiCad toolkit results.
     * @param {object} result
     * @param {{ name: string, bytes: Uint8Array } | null} boardEntry
     * @param {object | null} projectSettings
     * @returns {{ board: object, sourceFileName: string, sourceText: string, sourceBytes: Uint8Array | null, projectSettings: object | null, sourceFormat: 'kicad' }}
     */
    static #normalizeKicadLoadResult(result, boardEntry, projectSettings) {
        const board = BoardFileLoader.#resolveKicadBoard(result)
        if (!board) {
            throw new Error('KiCad loader result does not contain a PCB board.')
        }

        // The toolkit already resolved the stackup palette when loading the project.
        const rows = result.documents?.[0]
        const solderMaskColor = Array.isArray(rows)
            ? rows.find(
                  /** Find the physical board among the CircuitJSON rows. */
                  (row) => row?.type === 'pcb_board'
              )?.solder_mask_color
            : undefined
        return {
            ...result,
            board: solderMaskColor ? { ...board, solderMaskColor } : board,
            sourceFileName:
                result.sourceFileName ||
                boardEntry?.name ||
                board.fileName ||
                '',
            sourceText:
                result.sourceText ||
                BoardFileLoader.#sourceTextFromEntry(boardEntry),
            sourceBytes: boardEntry?.bytes
                ? new Uint8Array(boardEntry.bytes)
                : null,
            projectSettings: projectSettings || result.projectSettings || null,
            sourceFormat: 'kicad'
        }
    }

    /**
     * Resolves a raw KiCad board from supported toolkit result shapes.
     * @param {object | null} result
     * @returns {object | null}
     */
    static #resolveKicadBoard(result) {
        if (result?.board) return result.board

        const document = (result?.documents || []).find((candidate) => {
            return candidate?.kind === 'pcb' && candidate?.pcb?.kicadBoard
        })

        return document?.pcb?.kicadBoard || null
    }

    /**
     * Decodes the source text from a resolved KiCad board entry.
     * @param {{ bytes?: Uint8Array } | null} entry
     * @returns {string}
     */
    static #sourceTextFromEntry(entry) {
        return entry?.bytes ? strFromU8(entry.bytes) : ''
    }

    /**
     * Converts a Uint8Array view to an exact ArrayBuffer.
     * @param {Uint8Array} bytes
     * @returns {ArrayBuffer}
     */
    static #bytesToArrayBuffer(bytes) {
        return bytes.buffer.slice(
            bytes.byteOffset,
            bytes.byteOffset + bytes.byteLength
        )
    }
}
