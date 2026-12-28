// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

// The ids match the demo links of ECAD Forge.
const examples = {
    kicad: ['RP2040_minimal.kicad_pcb', 'models.zip'],
    altium: ['NODEMCU_ESP12.PcbDoc']
}
const rawOrigin = 'https://raw.githubusercontent.com'

/** Boards that a link can open again: bundled examples and public files on GitHub. */
export class BoardSources {
    /**
     * Lists the files to download, or nothing for an unsupported source.
     * @param {{ demo?: string, url?: string }} source
     * @returns {{ name: string, url: string }[]}
     */
    static files(source) {
        if (source.url) return BoardSources.#github(source.url)
        if (!Object.hasOwn(examples, source.demo)) return []
        return examples[source.demo].map((name) => ({
            name,
            url: '/demo/' + encodeURIComponent(name)
        }))
    }

    /**
     * Finds the link id of a bundled example.
     * @param {string} fileName Board file of the example.
     * @returns {string | undefined}
     */
    static demo(fileName) {
        return Object.keys(examples).find((id) => examples[id][0] === fileName)
    }

    /**
     * Expands `owner/repo/path` as in the links of ECAD Forge.
     * @param {string} path
     * @param {string} [ref] Branch, tag or commit. GitHub resolves HEAD to the default branch.
     * @returns {string}
     */
    static shorthand(path, ref) {
        const [owner, repo, ...file] = path.split('/').filter(Boolean)
        return [rawOrigin, owner, repo, ref || 'HEAD', ...file].join('/')
    }

    /**
     * Accepts blob, raw and download addresses of a single board. The host is
     * fixed, so a link can never send the browser to any other server.
     * @param {string} value
     * @returns {{ name: string, url: string }[]}
     */
    static #github(value) {
        try {
            const { protocol, hostname, pathname } = new URL(value)
            const path =
                hostname === 'github.com'
                    ? pathname.replace(
                          /^(\/[^/]+\/[^/]+)\/(?:blob|raw)\//,
                          '$1/'
                      )
                    : pathname
            const name = decodeURIComponent(path.split('/').pop())
            const supported =
                protocol === 'https:' &&
                (hostname === 'raw.githubusercontent.com' ||
                    path !== pathname) &&
                /^(?:\/[^/]+){4,}$/.test(path) &&
                /\.(?:kicad_pcb|pcbdoc)$/i.test(name)
            return supported ? [{ name, url: rawOrigin + path }] : []
        } catch {
            return []
        }
    }
}
