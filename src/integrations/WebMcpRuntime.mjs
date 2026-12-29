// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

/** Resolves the browser provider without replacing a native model context. */
export class WebMcpRuntime {
    /**
     * Use the packaged polyfill only on secure pages without a document API.
     * An inaccessible API or a missing optional chunk must leave the editor usable.
     * @param {object} [environment] Browser globals.
     * @param {{ importer?: () => Promise<object> }} [options] Optional module loader.
     * @returns {Promise<object | null>} Context with a callable registerTool.
     */
    static async resolve(environment = globalThis, options = {}) {
        try {
            const browser = environment?.window ?? environment
            const document = environment?.document ?? browser?.document
            if (!document || browser.isSecureContext === false) return null
            if (this.#deniesTools(document)) return null

            const native = document.modelContext
            if (typeof native?.registerTool === 'function') return native

            // Some early implementations offered the same API on Navigator.
            const legacy = browser.navigator?.modelContext
            if (typeof legacy?.registerTool === 'function') return legacy

            // The polyfill leaves even a partial document implementation intact.
            if (!browser.isSecureContext || 'modelContext' in document)
                return null
            const { installWebMCP } = options.importer
                ? await options.importer()
                : await import('@w3c/webmcp-polyfill')
            installWebMCP()
            const context = document.modelContext
            return typeof context?.registerTool === 'function' ? context : null
        } catch {
            return null
        }
    }

    /**
     * A false answer is authoritative only if the browser knows this feature.
     * Newer browsers can control composition separately from registration.
     * @param {object} document Browser document.
     * @returns {boolean} Whether a supported policy denies WebMCP registration.
     */
    static #deniesTools(document) {
        try {
            const policy = document.permissionsPolicy ?? document.featurePolicy
            const features = policy?.features?.()
            return (
                Array.isArray(features) &&
                features.includes('tools') &&
                policy.allowsFeature?.('tools') === false
            )
        } catch {
            // Runtime checks still apply where policy introspection is unavailable.
            return false
        }
    }
}
