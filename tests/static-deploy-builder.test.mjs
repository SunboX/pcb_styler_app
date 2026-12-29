// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import assert from 'node:assert/strict'
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { StaticDeployBuilder } from '../src/StaticDeployBuilder.mjs'
import { ServerAssetVersioner } from '../src/ServerAssetVersioner.mjs'

const projectRoot = fileURLToPath(new URL('../', import.meta.url))

/** Exercises the deployed artifact, including each browser entry point. */
test('static deploy contains self-hosted browser bundles and legal pages', async (t) => {
    const outputRoot = await mkdtemp(
        path.join(tmpdir(), 'pcb-styler-static-deploy-')
    )
    t.after(() => rm(outputRoot, { force: true, recursive: true }))
    const { version } = await StaticDeployBuilder.build({
        projectRoot,
        sourceRoot: path.join(projectRoot, 'src'),
        outputRoot
    })
    const read = (file) => readFile(path.join(outputRoot, file), 'utf8')
    const index = await read('index.html')

    assert.ok(index.includes('/style.css?v=' + version))
    assert.ok(index.includes('/main.mjs?v=' + version))
    assert.ok(index.includes('/demo/copper.webp?v=' + version))
    const preview = 'og/pcb-styler-boards.png'
    assert.ok(
        index.includes('content="https://pcb-styler.app/' + preview + '"')
    )
    const png = await readFile(path.join(outputRoot, preview))
    assert.deepEqual(
        png,
        await readFile(path.join(projectRoot, 'src', preview))
    )
    assert.equal(png.toString('hex', 0, 8), '89504e470d0a1a0a')
    assert.equal(png.readUInt32BE(16), 1200)
    assert.equal(png.readUInt32BE(20), 630)
    assert.doesNotMatch(index, /importmap|\/node_modules\//u)
    assert.match(await read('style.css'), /@import\s+['"][^'"]+\.css\?v=/u)
    for (const page of ['impressum', 'terms', 'privacy', 'refunds']) {
        const html = await read(page + '.html')
        assert.ok(html.includes('/styles/50-legal.css?v=' + version))
        assert.ok(html.includes('/legal/main.mjs?v=' + version))
        assert.ok(html.includes('/favicon.svg?v=' + version))
    }
    const rootFiles = await readdir(outputRoot)
    for (const source of [
        'node_modules',
        'LocalAssetServer.mjs',
        'server.mjs'
    ]) {
        assert.ok(!rootFiles.includes(source), source)
    }
    const chunks = (await readdir(path.join(outputRoot, 'chunks'))).map(
        (file) => 'chunks/' + file
    )
    assert.ok(chunks.length > 0)
    const modules = [
        'main.mjs',
        'render-worker.mjs',
        'assembly-worker.mjs',
        'legal/main.mjs',
        ...chunks
    ]
    const graph = await Promise.all(modules.map(read))
    for (const [index, source] of graph.entries()) {
        // Absolute paths assembled inside the scene viewer bypass normal imports.
        assert.doesNotMatch(source, /["']\/node_modules\/(?:three|trislate)\//u)
        // Worker and browser imports must resolve on a plain HTTP server
        // without Node resolution, import maps or third-party CDNs.
        for (const match of source.matchAll(
            /(?:\}\s*from|\bimport(?:\s*\()?)\s*["']([^"']+)["']/gu
        )) {
            const url = new URL(
                match[1],
                'https://pcb-styler.app/' + modules[index]
            )
            assert.equal(url.origin, 'https://pcb-styler.app')
            assert.ok(chunks.includes(url.pathname.slice(1)), match[1])
        }
    }
    assert.ok(
        graph.some((text) => text.includes('/render-worker.mjs?v=' + version))
    )
    assert.ok(
        graph.some((text) => text.includes('/assembly-worker.mjs?v=' + version))
    )
    assert.match(graph[1], /postMessage/u)
    assert.match(graph[2], /postMessage/u)
    assert.ok(
        (await readFile(path.join(outputRoot, 'demo/models.zip'))).length >
            50000
    )
    for (const worker of [
        'PcbScene3dGeometryWorker',
        'import-worker',
        'mesh-worker'
    ]) {
        assert.match(await read('chunks/' + worker + '.mjs'), /postMessage/u)
    }
    // Exercise the runtime entry points without a development server or import map.
    for (const [file, api] of [
        ['three', 'WebGLRenderer'],
        ['OrbitControls', 'OrbitControls'],
        ['VRMLLoader', 'VRMLLoader'],
        ['3MFLoader', 'ThreeMFLoader'],
        ['trislate', 'ReadStepFile']
    ]) {
        const url = pathToFileURL(
            path.join(outputRoot, 'chunks', file + '.mjs')
        )
        const module = await import(url.href)
        assert.equal(typeof module[api], 'function', file)
    }
    const licenses = await read('licenses.txt')
    assert.ok(licenses.includes('@w3c/webmcp-polyfill/LICENSE'))
    assert.match(licenses, /GNU AFFERO GENERAL PUBLIC LICENSE/u)
    assert.match(licenses, /Arjun Barrett/u)
    assert.match(licenses, /PCB Scene3D Viewer/u)
    assert.match(licenses, /three\.js authors/u)
    assert.match(licenses, /Trislate/u)
    assert.match(licenses, /Alexander Milevski/u)
    const policy = await read('.htaccess')
    assert.match(policy, /Cache-Control.*no-store/u)
    assert.ok(policy.includes('Header set Origin-Agent-Cluster "?1"'))
    assert.match(policy, /AddType text\/javascript \.mjs/u)
    assert.match(
        await read('robots.txt'),
        /^Sitemap: https:\/\/pcb-styler\.app\/sitemap\.xml$/m
    )
    assert.match(
        await read('sitemap.xml'),
        /<loc>https:\/\/pcb-styler\.app\/<\/loc>/u
    )
})

/** Versioning must never mutate fragments, remote URLs, or embedded data. */
test('HTML and CSS cache keys are local, idempotent and preserve URL fragments', () => {
    const html =
        '<use href="#chip"/><img src="/board.svg?lang=en&v=0#layer"/><a href="/terms.html"/><a href="//example.org/a.js"/>'
    const rewritten = ServerAssetVersioner.rewriteHtmlDocument(html, '2')
    assert.equal(rewritten, html.replace('v=0', 'v=2'))
    assert.equal(
        ServerAssetVersioner.rewriteHtmlDocument(rewritten, '2'),
        rewritten
    )
    const css =
        '@import "./legal.css";src:url(./font.woff2);mask:url(#icon);mask:url("data:image/svg+xml,text");background:url(https://example.org/a.png)'
    assert.equal(
        ServerAssetVersioner.rewriteStylesheet(css, '2'),
        css
            .replace('./legal.css', './legal.css?v=2')
            .replace('./font.woff2', './font.woff2?v=2')
    )
})
