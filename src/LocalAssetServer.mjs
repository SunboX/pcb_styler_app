// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import express from 'express'
import path from 'node:path'
import { readFile } from 'node:fs/promises'
import { BrowserBundle } from './BrowserBundle.mjs'
import { ServerAssetVersioner } from './ServerAssetVersioner.mjs'

const noStoreCacheControl = 'no-store, no-cache, must-revalidate, max-age=0'

/**
 * Creates the local development HTTP app.
 * @param {{ projectRoot: string, staticRoot: string }} options
 * @returns {import('express').Express}
 */
export function createLocalAssetApp(options) {
    const projectRoot = path.resolve(String(options?.projectRoot || ''))
    const staticRoot = path.resolve(String(options?.staticRoot || ''))
    let modules
    const app = express()

    app.use(express.json({ limit: '1mb' }))
    app.get('/licenses.txt', async (_req, res) => {
        sendNoStore(
            res,
            'text/plain',
            await BrowserBundle.licenses(projectRoot)
        )
    })
    app.get(/^\/(?:.*\.(?:html|css))?$/u, async (req, res, next) => {
        const url = req.path === '/' ? '/index.html' : req.path
        const file = path.resolve(staticRoot, '.' + url)
        if (!file.startsWith(staticRoot + path.sep)) {
            return res.sendStatus(404)
        }
        try {
            const version = await readAppVersion(projectRoot)
            const source = await readFile(file, 'utf8')
            if (file.endsWith('.css')) {
                return sendNoStore(
                    res,
                    'text/css',
                    ServerAssetVersioner.rewriteStylesheet(source, version)
                )
            }
            res.setHeader('Origin-Agent-Cluster', '?1')
            sendNoStore(
                res,
                'html',
                ServerAssetVersioner.rewriteHtmlDocument(source, version)
            )
        } catch (error) {
            if (error.code === 'ENOENT') return res.sendStatus(404)
            next(error)
        }
    })
    app.get(/.*\.(?:mjs|js)$/u, async (req, res) => {
        // Refresh entry modules on page reload. Chunks and worker requests share
        // their entry's in-memory build, so edits never require a server restart.
        if (!modules || req.path.endsWith('/main.mjs')) {
            const version = await readAppVersion(projectRoot)
            modules = BrowserBundle.create(staticRoot, version)
        }
        const file = (await modules).get(req.path)
        if (!file) return res.sendStatus(404)
        sendNoStore(res, 'application/javascript', Buffer.from(file))
    })
    app.use(setNoStoreHeader, express.static(staticRoot, { extensions: [] }))

    app.get('/api/health', (_req, res) => {
        res.json({ status: 'ok' })
    })

    app.get(['/api/app-meta', '/api/app-meta.php'], async (_req, res) => {
        const version = await readAppVersion(projectRoot)
        setNoStoreHeader(_req, res, () => {})
        res.json({ version })
    })

    return app
}

/**
 * Reads app version from known metadata files.
 * @param {string} root
 * @returns {Promise<string>}
 */
export async function readAppVersion(root) {
    const files = [
        path.join(root, 'package.json'),
        path.join(root, 'api', 'app-version.json')
    ]

    for (const filePath of files) {
        try {
            const raw = await readFile(filePath, 'utf8')
            const parsed = JSON.parse(raw)
            const version = String(parsed?.version || '').trim()
            if (version) return version
        } catch (_error) {
            // Ignore missing or malformed metadata files.
        }
    }

    return ''
}

/**
 * Sets no-store cache headers.
 * @param {object} _req
 * @param {object} res
 * @param {() => void} next
 * @returns {void}
 */
function setNoStoreHeader(_req, res, next) {
    res.setHeader('Cache-Control', noStoreCacheControl)
    next()
}

/**
 * Sends a no-store response body.
 * @param {object} res
 * @param {string} type
 * @param {string | Buffer} body
 * @returns {void}
 */
function sendNoStore(res, type, body) {
    res.setHeader('Cache-Control', noStoreCacheControl)
    res.type(type).send(body)
}
