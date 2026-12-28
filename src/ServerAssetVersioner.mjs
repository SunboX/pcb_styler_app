// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Versions local asset URLs without changing page links or external requests.
 */
export class ServerAssetVersioner {
    /**
     * Appends or replaces one `v` query parameter on a local asset path.
     * @param {string} assetPath
     * @param {string} versionKey
     * @returns {string}
     */
    static appendVersionQuery(assetPath, versionKey) {
        const [pathAndQuery, hash = ''] = String(assetPath || '').split('#')
        const [pathName, query = ''] = pathAndQuery.split('?')
        const searchParams = new URLSearchParams(query)
        searchParams.set('v', String(versionKey || '0'))
        return (
            pathName + '?' + searchParams.toString() + (hash ? '#' + hash : '')
        )
    }

    /**
     * Versions root-relative scripts, styles, icons, fonts and images.
     * @param {string} source
     * @param {string} versionKey
     * @returns {string}
     */
    static rewriteHtmlDocument(source, versionKey) {
        return source.replace(
            /((?:href|src)=["'])(\/(?!\/)[^"'?#]+\.(?:css|m?js|svg|woff2?|webp|png|ico)(?:\?[^"'#]*)?(?:#[^"']*)?)(["'])/gu,
            (_, prefix, url, suffix) =>
                prefix + this.appendVersionQuery(url, versionKey) + suffix
        )
    }

    /**
     * Versions stylesheet imports and relative resources while keeping data
     * URLs, remote URLs and intra-document references untouched.
     * @param {string} source
     * @param {string} versionKey
     * @returns {string}
     */
    static rewriteStylesheet(source, versionKey) {
        return source.replace(
            /((?:@import\s+|url\(\s*)["']?)(?![a-z]+:|\/\/|#)([^"'()\s]+\.(?:css|woff2?|svg|webp|png)(?:[?#][^"'()\s]*)?)/giu,
            (_, prefix, url) =>
                prefix + this.appendVersionQuery(url, versionKey)
        )
    }
}
