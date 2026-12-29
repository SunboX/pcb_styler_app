// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import { AppController } from './AppController.mjs'
import { AppState } from './core/AppState.mjs'
import { WebMcpBridge } from './integrations/WebMcpBridge.mjs'
import { AppView } from './ui/AppView.mjs'

import { LinkState } from './ui/LinkState.mjs'
import { StylerShell } from './ui/StylerShell.mjs'
import { initializeAnalyticsConsent } from './AnalyticsConsent.mjs'
import { LegalDialogController } from './legal/LegalDialogController.mjs'

const versionEndpointPaths = ['/api/app-meta', '/api/app-meta.php']

/**
 * App bootstrap.
 */
async function bootstrap() {
    const state = new AppState()
    const view = new AppView(document)
    const controller = new AppController({ state, view })
    const webMcp = new WebMcpBridge({ controller })

    const shell = new StylerShell(state, controller)
    shell.initialize()
    initializeAnalyticsConsent(document.documentElement.lang)
    new LegalDialogController().initialize()
    await controller.init()
    // Register independently of opening a board or restoring a shared link.
    void webMcp
        .register()
        .then(({ failed }) => {
            if (failed?.length)
                console.warn('WebMCP could not register', failed)
        })
        .catch(() => console.warn('WebMCP is unavailable.'))
    await Promise.all([
        loadVersion(view),
        new LinkState(state, controller, shell).initialize()
    ])
}

/**
 * Loads the app version and updates visible version nodes.
 * @param {import('./ui/AppView.mjs').AppView} view
 * @returns {Promise<void>}
 */
async function loadVersion(view) {
    for (const endpointPath of versionEndpointPaths) {
        const version = await fetchVersion(endpointPath)
        if (version) {
            view.setVersion(version)
            return
        }
    }

    view.setVersion('')
}

/**
 * Fetches app metadata from one endpoint.
 * @param {string} endpointPath
 * @returns {Promise<string>}
 */
async function fetchVersion(endpointPath) {
    try {
        const response = await fetch(endpointPath, { cache: 'no-store' })
        if (!response.ok) {
            return ''
        }

        const payload = await response.json()
        return String(payload.version || '').trim()
    } catch (_error) {
        return ''
    }
}

bootstrap().catch((error) => {
    console.error('App bootstrap failed:', error)
})
