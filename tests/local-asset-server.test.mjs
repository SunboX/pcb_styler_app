// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { createLocalAssetApp } from '../src/LocalAssetServer.mjs'

const rootPath = fileURLToPath(new URL('../', import.meta.url))

test('local asset server serves versioned browser module graph', async (t) => {
    const packageRaw = await readFile(
        new URL('../package.json', import.meta.url)
    )
    const pkg = JSON.parse(packageRaw)
    const app = createLocalAssetApp({
        projectRoot: rootPath,
        staticRoot: path.join(rootPath, 'src')
    })
    const server = createServer(app)

    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
    t.after(() => new Promise((resolve) => server.close(resolve)))

    const address = server.address()
    const baseUrl = `http://127.0.0.1:${address.port}`
    const indexResponse = await fetch(baseUrl + '/')
    const indexHtml = await indexResponse.text()

    assert.match(indexResponse.headers.get('cache-control') || '', /no-store/)
    assert.equal(indexResponse.headers.get('origin-agent-cluster'), '?1')
    assert.equal(indexResponse.status, 200)
    assert.match(indexHtml, new RegExp('/style\\.css\\?v=' + pkg.version))
    assert.match(indexHtml, new RegExp('/main\\.mjs\\?v=' + pkg.version))

    const indexHtmlResponse = await fetch(baseUrl + '/index.html')

    assert.equal(indexHtmlResponse.status, 200)

    const robotsResponse = await fetch(baseUrl + '/robots.txt')
    const robotsSource = await robotsResponse.text()

    assert.equal(robotsResponse.status, 200)
    assert.match(robotsSource, /^Allow: \/$/m)
    assert.match(
        robotsSource,
        /^Sitemap: https:\/\/pcb-styler\.app\/sitemap\.xml$/m
    )

    const sitemapResponse = await fetch(baseUrl + '/sitemap.xml')
    const sitemapSource = await sitemapResponse.text()

    assert.equal(sitemapResponse.status, 200)
    assert.match(sitemapSource, /<loc>https:\/\/pcb-styler\.app\/<\/loc>/)

    const mainResponse = await fetch(baseUrl + '/main.mjs?v=' + pkg.version)
    const mainSource = await mainResponse.text()

    assert.match(mainResponse.headers.get('cache-control') || '', /no-store/)
    const chunk = mainSource.match(
        /["']\.\/(chunks\/chunk-[A-Z0-9]+\.mjs)["']/u
    )
    assert.ok(chunk)
    const bundle = await fetch(baseUrl + '/' + chunk[1])
    assert.equal(bundle.status, 200)
    assert.match(bundle.headers.get('content-type'), /javascript/u)
    assert.match(bundle.headers.get('cache-control'), /no-store/u)
    assert.ok((await bundle.text()).length > 0)
    const worker = await fetch(baseUrl + '/render-worker.mjs?v=' + pkg.version)
    assert.equal(worker.status, 200)
    assert.match(await worker.text(), /postMessage/u)
    const assembly = await fetch(
        baseUrl + '/assembly-worker.mjs?v=' + pkg.version
    )
    assert.equal(assembly.status, 200)
    assert.match(await assembly.text(), /postMessage/u)
    for (const name of [
        'three',
        'PcbScene3dGeometryWorker',
        'import-worker',
        'mesh-worker'
    ]) {
        const module = await fetch(baseUrl + '/chunks/' + name + '.mjs')
        assert.equal(module.status, 200, name)
        assert.match(module.headers.get('content-type'), /javascript/u)
        assert.match(module.headers.get('cache-control'), /no-store/u)
        assert.ok((await module.text()).length > 0)
    }
    const privacy = await fetch(baseUrl + '/privacy.html')
    assert.ok(
        (await privacy.text()).includes('/legal/main.mjs?v=' + pkg.version)
    )
    const legal = await fetch(baseUrl + '/legal/main.mjs')
    assert.equal(legal.status, 200)
    assert.match(legal.headers.get('content-type'), /javascript/u)
    const css = await fetch(baseUrl + '/style.css')
    assert.ok((await css.text()).includes('.css?v=' + pkg.version))
    const licenses = await fetch(baseUrl + '/licenses.txt')
    const notices = await licenses.text()
    assert.match(notices, /GNU AFFERO GENERAL PUBLIC LICENSE/u)
    assert.ok(notices.includes('@w3c/webmcp-polyfill/LICENSE'))
    for (const file of ['/server.mjs', '/node_modules/fflate/esm/browser.js']) {
        const result = await fetch(baseUrl + file)
        assert.equal(result.status, 404)
    }
})
