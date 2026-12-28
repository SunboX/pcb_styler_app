// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

const modelExtension = /\.(?:step|stp|wrl|vrml|stl|glb|gltf|obj|3mf)$/iu

/** Local files used by one board. Names are relative to the selection or ZIP. */
export class ModelAssets {
    /** Restrict import and export to companion files of supported formats. */
    static isModelFile(name) {
        return modelExtension.test(name) || /\.mtl$/iu.test(name)
    }

    /** Reject absolute paths, parent traversal and archive metadata on both read and write. */
    static path(value) {
        const name = String(value || '')
            .replaceAll('\\', '/')
            .replace(/^(?:\.\/)+/u, '')
        if (!name || /[:\x00-\x1f]/u.test(name)) return ''
        if (
            name
                .split('/')
                .some(
                    (part) =>
                        !part ||
                        ['.', '..', '__MACOSX'].includes(part) ||
                        part.startsWith('._')
                )
        )
            return ''
        return name
    }

    /**
     * Resolve only files named by the board. A folder may contain other projects.
     * Defer reading individual files until after resolution.
     * @param {object} board Parsed KiCad or Altium board.
     * @param {object[]} entries Local file descriptors and extracted ZIP entries.
     * @returns {Promise<{name: string, bytes: Uint8Array}[]>}
     */
    static async collect(board, entries) {
        const models = new Map()
        const materials = new Map()
        for (const entry of entries) {
            if (!ModelAssets.isModelFile(entry.name)) continue
            const name = ModelAssets.path(entry.name)
            if (!name) continue
            const index = modelExtension.test(name) ? models : materials
            const key = ModelAssets.#stem(name, !!board.pcb)
            if (!key) continue
            if (!index.has(key)) index.set(key, [])
            index.get(key).push({ ...entry, name })
        }
        if (!models.size) return []

        const selected = new Set()
        for (const ref of ModelAssets.#references(board)) {
            const key = ModelAssets.#stem(ref, !!board.pcb)
            const item = ModelAssets.#match(models.get(key), ref)
            if (item) selected.add(item)
        }

        const assets = []
        for (const entry of selected) {
            const bytes = entry.file
                ? new Uint8Array(await entry.file.arrayBuffer())
                : entry.bytes
            assets.push({ name: entry.name, bytes })
            if (!materials.size || !/\.obj$/iu.test(entry.name)) continue
            // A Wavefront object may refer to a material library with a different name.
            const text = new TextDecoder().decode(bytes)
            for (const [, statement] of text.matchAll(
                /^\s*mtllib[ \t]+([^\r\n#]+)/gimu
            )) {
                const path = statement.trim().replace(/^["'](.*)["']$/u, '$1')
                const folder = entry.name.slice(
                    0,
                    entry.name.lastIndexOf('/') + 1
                )
                /** Match the material path relative to the OBJ, with a basename fallback. */
                const lookup = (ref) =>
                    ModelAssets.#match(
                        materials.get(ModelAssets.#stem(ref, !!board.pcb)),
                        folder + ref
                    )
                const single = lookup(path)
                if (single) selected.add(single)
                else {
                    for (const ref of path.split(/\s+/u)) {
                        const item = lookup(ref)
                        if (item) selected.add(item)
                    }
                }
            }
        }
        return assets
    }

    /** Mirror the fields used for model lookup by the native scene registries. */
    static *#references(board) {
        for (const part of board.footprints || []) {
            for (const model of part.models || []) {
                if (model.visible !== false) yield model.path || model.name
            }
            if (!part.models?.length) yield part.libraryName
        }
        for (const part of board.pcb?.components || []) {
            yield part.modelPath
            yield part.pattern
            yield part.source
        }
        for (const body of board.pcb?.componentBodies || []) {
            if (!body.embedded) yield body.name
        }
    }

    /** Match alternative formats of the same model. Altium ignores punctuation. */
    static #stem(ref, altium) {
        const stem = String(ref || '')
            .replaceAll('\\', '/')
            .split('/')
            .pop()
            .toLowerCase()
            .replace(modelExtension, '')
        return altium ? stem.replace(/[^a-z0-9]+/gu, '') : stem
    }

    /** Prefer the declared path, then basename. Never guess between duplicate files. */
    static #match(candidates, ref) {
        if (!candidates?.length) return null
        if (candidates.length === 1) return candidates[0]
        const path = String(ref)
            .toLowerCase()
            .replaceAll('\\', '/')
            .replace(/^(?:\$\{[^}]+\}|\.)\//u, '')
        const variants = [path]
        // Treat interchangeable extensions as path matches before trying bare names.
        for (const [first, second] of [
            ['.step', '.stp'],
            ['.wrl', '.vrml']
        ]) {
            if (path.endsWith(first))
                variants.push(path.slice(0, -first.length) + second)
            if (path.endsWith(second))
                variants.push(path.slice(0, -second.length) + first)
        }
        for (const suffix of [
            ...variants,
            ...variants.map((value) => value.split('/').pop())
        ]) {
            const matches = candidates.filter(({ name }) => {
                const lower = name.toLowerCase()
                return lower === suffix || lower.endsWith('/' + suffix)
            })
            if (matches.length === 1) return matches[0]
        }
        return null
    }

    /**
     * Protect the stored bytes from mutations by readers. Scrolling and light
     * slider updates reuse the same descriptors without copying model data.
     * @param {object[]} [entries]
     * @returns {readonly {name: string, bytes: Uint8Array}[]}
     */
    static freeze(entries) {
        const assets = []
        for (const entry of Array.isArray(entries) ? entries : []) {
            const name = ModelAssets.path(entry?.name)
            if (!name || !ModelAssets.isModelFile(name)) continue
            const source = entry.bytes
            if (!(source instanceof Uint8Array)) continue
            const saved = new Uint8Array(source)
            assets.push(
                Object.freeze({
                    name,
                    /** One private byte view for this reader. */
                    get bytes() {
                        return new Uint8Array(saved)
                    }
                })
            )
        }
        return Object.freeze(assets)
    }
}
