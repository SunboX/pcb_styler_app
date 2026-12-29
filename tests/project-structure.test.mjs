// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import assert from 'node:assert/strict'
import { access, readFile, readdir } from 'node:fs/promises'
import { constants } from 'node:fs'
import test from 'node:test'
import { StylePresets } from '../src/ui/StylePresets.mjs'
import { StudioControls } from '../src/ui/StudioControls.mjs'

const root = new URL('../', import.meta.url)

/**
 * Checks whether a project-relative file exists.
 * @param {string} relativePath
 * @returns {Promise<boolean>}
 */
async function exists(relativePath) {
    try {
        await access(new URL(relativePath, root), constants.F_OK)
        return true
    } catch {
        return false
    }
}

/**
 * Verifies mandatory project files.
 */
test('required project files exist', async () => {
    const required = [
        'README.md',
        'AGENTS.md',
        'LICENSE',
        'LICENSES/AGPL-3.0-or-later.txt',
        'LICENSES/CC-BY-SA-4.0.txt',
        'COMMERCIAL-LICENSE.md',
        'NOTICE.md',
        'CONTRIBUTING.md',
        'package.json',
        'spec/web-app-specification.md',
        'docs/getting-started.md',
        'docs/architecture.md',
        'docs/testing.md',
        'docs/security.md',
        'docs/troubleshooting.md',
        'docs/search-indexing.md',
        '.github/workflows/deploy-ftp.yml',
        'api/.htaccess',
        'api/app-meta.php',
        'scripts/build-static-deploy.mjs',
        'src/index.html',
        'src/robots.txt',
        'src/sitemap.xml',
        'src/main.mjs',
        'src/BrowserBundle.mjs',
        'src/AnalyticsConsent.mjs',
        'src/legal/LegalDialogController.mjs',
        'src/legal/LegalDocuments.mjs',
        'src/ui/ViewMessages.mjs',
        'src/ui/StylerShell.mjs',
        'src/ui/StylePresets.mjs',
        'src/ui/ViewportZoom.mjs',
        'scripts/sync-legal-pages.mjs',
        'LICENSES/Tabler-MIT.txt',
        'src/demo/NOTICE.md',
        'src/demo/LICENSE-MIT.txt',
        'src/demo/LICENSE-BSD-3-Clause.txt',
        'src/style.css',
        'src/server.mjs',
        'src/ServerAssetVersioner.mjs',
        'src/StaticDeployBuilder.mjs',
        'src/core/BoardFileLoader.mjs',
        'src/core/AppState.mjs',
        'src/core/ProjectArchive.mjs',
        'src/integrations/WebMcpBridge.mjs',
        'src/ui/BoardSvgRenderer.mjs',
        'src/ui/AltiumPcbSvgRenderer.mjs',
        'src/ui/AppView.mjs',
        'src/ui/BadgeControls.mjs',
        'src/ui/PcbSvgRendererDecorator.mjs',
        'tests/board-toolkit.test.mjs',
        'tests/app-controller.test.mjs',
        'tests/app-state.test.mjs',
        'tests/altium-app-renderer.test.mjs',
        'tests/kicad-app-renderer.test.mjs',
        'tests/pcb-svg-renderer-decorator.test.mjs',
        'tests/project-archive.test.mjs',
        'tests/deploy-ftp-workflow.test.mjs',
        'tests/php-app-meta-endpoint.test.mjs',
        'tests/project-structure.test.mjs',
        'tests/static-deploy-builder.test.mjs',
        'tests/mjs-line-limit.test.mjs'
    ]

    for (const relativePath of required) {
        assert.equal(
            await exists(relativePath),
            true,
            'Missing file: ' + relativePath
        )
    }
})

/**
 * Verifies licensing metadata follows the SunboX dual-license policy.
 */
test('project declares AGPL and commercial licensing notices', async () => {
    const pkg = JSON.parse(
        await readFile(new URL('package.json', root), 'utf8')
    )
    const readme = await readFile(new URL('README.md', root), 'utf8')
    const commercial = await readFile(
        new URL('COMMERCIAL-LICENSE.md', root),
        'utf8'
    )
    const notice = await readFile(new URL('NOTICE.md', root), 'utf8')
    const contributing = await readFile(
        new URL('CONTRIBUTING.md', root),
        'utf8'
    )

    assert.equal(pkg.license, 'AGPL-3.0-or-later')
    assert.match(readme, /AGPL-3\.0-or-later/)
    assert.match(readme, /CC-BY-SA-4\.0/)
    assert.match(readme, /Commercial\s+licensing\s+contact/)
    assert.match(commercial, /not itself a commercial license grant/)
    assert.match(notice, /https:\/\/github\.com\/SunboX\/pcb_styler_app/)
    assert.match(contributing, /commercial\/proprietary license offerings/)
})

/**
 * Verifies npm package metadata and dependency names.
 */
test('package metadata uses unscoped toolkit dependencies', async () => {
    const raw = await readFile(new URL('package.json', root), 'utf8')
    const pkg = JSON.parse(raw)
    const rawLock = await readFile(new URL('package-lock.json', root), 'utf8')

    assert.equal(typeof pkg.scripts?.start, 'string')
    assert.equal(
        pkg.scripts?.['build:static'],
        'node scripts/build-static-deploy.mjs'
    )
    assert.equal(typeof pkg.scripts?.test, 'string')
    assert.equal(typeof pkg.dependencies?.['kicad-toolkit'], 'string')
    assert.equal(
        Object.keys(pkg.dependencies || {}).some((name) =>
            name.startsWith('@sunbox/')
        ),
        false
    )
    assert.equal(typeof pkg.dependencies?.['altium-toolkit'], 'string')
    assert.doesNotMatch(rawLock, /@sunbox\//)
})

/**
 * Verifies parser and renderer internals are provided by toolkit packages.
 */
test('app imports PCB parsing and rendering from toolkit packages', async () => {
    const controller = await readFile(
        new URL('src/AppController.mjs', root),
        'utf8'
    )
    const boardLoader = await readFile(
        new URL('src/core/BoardFileLoader.mjs', root),
        'utf8'
    )
    const boardRenderer = await readFile(
        new URL('src/ui/BoardSvgRenderer.mjs', root),
        'utf8'
    )
    const altiumRenderer = await readFile(
        new URL('src/ui/AltiumPcbSvgRenderer.mjs', root),
        'utf8'
    )
    const kicadRenderer = await readFile(
        new URL('src/ui/KicadPcbSvgRenderer.mjs', root),
        'utf8'
    )
    const decorator = await readFile(
        new URL('src/ui/PcbSvgRendererDecorator.mjs', root),
        'utf8'
    )
    const state = await readFile(new URL('src/core/AppState.mjs', root), 'utf8')
    const view = await readFile(new URL('src/ui/AppView.mjs', root), 'utf8')
    const badgeControls = await readFile(
        new URL('src/ui/BadgeControls.mjs', root),
        'utf8'
    )
    assert.match(controller, /BoardFileLoader/)
    assert.match(controller, /BoardSvgRenderer/)
    assert.match(controller, /from '\.\/core\/ProjectArchive\.mjs'/)
    assert.doesNotMatch(controller, /from '(?:kicad|altium)-toolkit\//)
    assert.match(boardLoader, /from 'kicad-toolkit\/extensions'/)
    assert.match(boardLoader, /from 'altium-toolkit\/extensions'/)
    assert.match(boardLoader, /from '\.\/ProjectArchive\.mjs'/)
    assert.match(boardRenderer, /from '\.\/KicadPcbSvgRenderer\.mjs'/)
    assert.match(boardRenderer, /from '\.\/AltiumPcbSvgRenderer\.mjs'/)
    assert.match(altiumRenderer, /from 'altium-toolkit\/extensions'/)
    assert.match(altiumRenderer, /\bPcbSvgRenderer\b/)
    assert.match(altiumRenderer, /from '\.\/PcbSvgRendererDecorator\.mjs'/)
    assert.match(kicadRenderer, /from 'kicad-toolkit\/extensions'/)
    assert.match(kicadRenderer, /\bKicadPlainSvgRenderer\b/)
    assert.match(kicadRenderer, /\bGeometry\b/)
    assert.match(boardLoader, /from 'altium-toolkit\/parser'/)
    assert.doesNotMatch(
        boardLoader,
        /from '(?:kicad-toolkit\/parser|(?:altium|kicad)-toolkit\/renderers)'/
    )
    for (const component of [altiumRenderer, kicadRenderer]) {
        assert.doesNotMatch(
            component,
            /from '(?:kicad|altium)-toolkit\/(?:parser|renderers)'/
        )
    }
    assert.match(kicadRenderer, /from '\.\/PcbSvgRendererDecorator\.mjs'/)
    assert.match(decorator, /from '\.\/RenderPalette\.mjs'/)
    assert.match(decorator, /from '\.\/BadgeRenderer\.mjs'/)
    assert.match(decorator, /from '\.\/ComponentHighlight\.mjs'/)
    assert.match(state, /from '\.\.\/ui\/BadgeStyle\.mjs'/)
    assert.match(state, /from '\.\.\/ui\/RenderPalette\.mjs'/)
    assert.match(view, /from '\.\/RenderPalette\.mjs'/)
    assert.match(badgeControls, /from '\.\/BadgeStyle\.mjs'/)
    assert.equal(await exists('src/ui/BadgeRenderer.mjs'), true)
    assert.equal(await exists('src/ui/BadgeStyle.mjs'), true)
    assert.equal(await exists('src/ui/ComponentHighlight.mjs'), true)
    assert.equal(await exists('src/ui/PcbSvgRendererDecorator.mjs'), true)
    assert.equal(await exists('src/ui/AltiumPcbSvgRenderer.mjs'), true)
    assert.equal(await exists('src/ui/KicadPcbSvgRenderer.mjs'), true)
    assert.equal(await exists('src/ui/RenderPalette.mjs'), true)
    assert.equal(await exists('src/core/ProjectArchive.mjs'), true)
    assert.equal(await exists('src/core/KicadPcbParser.mjs'), false)
    assert.equal(await exists('src/ui/PcbSvgRenderer.mjs'), false)
    assert.equal(await exists('tests/kicad-pcb-parser.test.mjs'), false)
    assert.equal(await exists('tests/pcb-svg-renderer.test.mjs'), false)
})

/** Keep project identity independent of clone directory and worktree names. */
test('source notices and the public link identify the PCB Styler repository', async () => {
    const repository = 'https://github.com/SunboX/pcb_styler_app'
    const notice = await readFile(new URL('NOTICE.md', root), 'utf8')
    assert.ok(notice.includes(repository))
    assert.ok(tags(await shell(), 'a').some((link) => link.href === repository))
})

/** Verify every visible picker points at the right hidden file input. */
test('landing and editor accept local board, project ZIP and folder inputs', async () => {
    const html = await shell()
    const inputs = tags(html, 'input')
    const file = inputs.find((input) => input.id === 'fileInput')
    const folder = inputs.find((input) => input.id === 'folderInput')
    assert.equal(file.type, 'file')
    assert.ok('multiple' in file)
    assert.equal(folder.type, 'file')
    assert.ok('webkitdirectory' in folder && 'multiple' in folder)
    const accepted = file.accept
        .toLowerCase()
        .split(',')
        .map((ext) => ext.trim())
    for (const ext of ['.kicad_pcb', '.pcbdoc', '.zip'])
        assert.ok(accepted.includes(ext))
    // Safari on iOS greys out board files whose extensions have no registered type.
    assert.ok(accepted.includes('application/octet-stream'))
    const pickers = tags(html, 'button').map((button) => button['data-pick'])
    assert.ok(pickers.filter((target) => target === file.id).length >= 2)
    assert.ok(pickers.includes(folder.id))
    assert.match(html, /id="intakeStatus"/)
})

/** Both example buttons should load bundled boards and use the same style choices as the editor. */
test('example projects, artwork and shared color schemes are available locally', async () => {
    const html = await shell()
    const buttons = tags(html, 'button')
    const examples = buttons
        .map((button) => button['data-example'])
        .filter(Boolean)
    assert.ok(examples.some((name) => /\.kicad_pcb$/i.test(name)))
    assert.ok(examples.some((name) => /\.pcbdoc$/i.test(name)))
    for (const file of examples) {
        assert.match(file, /^[\w.-]+$/)
        assert.ok(await exists('src/demo/' + file), file)
    }
    const artwork = tags(html, 'img').find((image) =>
        image.src.startsWith('/demo/')
    )
    assert.ok(await exists('src' + artwork.src))
    const schemes = buttons.filter((button) => button['data-palette'])
    const flat = StudioControls.schemes('2d')
    const studio = StudioControls.schemes('3d')
    assert.equal(flat.replaceAll('data-layer-scheme', 'data-scheme'), studio)
    assert.doesNotMatch(html, /<select\s+id="stylePalette"/)
    const tiles = tags(flat, 'button')
    assert.deepEqual(
        tiles.map((tile) => tile['data-layer-scheme']),
        schemes.map((scheme) => scheme['data-palette'])
    )
    assert.ok(schemes.length >= 2)
    assert.equal(
        schemes.filter((button) => button['aria-pressed'] === 'true').length,
        1
    )
    for (const scheme of schemes) {
        const name = scheme['data-palette']
        const { board, traces } = StylePresets.create(name)
        assert.ok(
            studio.includes(
                `--mask:${board.fillColor};--copper:${traces.borderColor}`
            )
        )
        assert.equal(StylePresets.identify(StylePresets.create(name)), name)
    }
})

/** The initial icon set must render from the document with no CDN dependency. */
test('all SVG icons use local symbols and app styles use local assets', async () => {
    const html = await shell()
    const icons = tags(html, 'symbol').map((symbol) => '#' + symbol.id)
    const uses = tags(html, 'use')
    assert.ok(icons.length && uses.length)
    assert.equal(new Set(icons).size, icons.length)
    for (const use of uses) {
        assert.ok(
            icons.includes(use.href),
            'Unresolved or external icon ' + use.href
        )
    }
    for (const name of ['script', 'img', 'link']) {
        for (const tag of tags(html, name)) {
            const url = tag.src || tag.href
            if (url)
                assert.equal(
                    new URL(url, 'https://pcb-styler.app').origin,
                    'https://pcb-styler.app'
                )
        }
    }
    const styles = await readdir(new URL('src/styles/', root))
    for (const file of [
        'style.css',
        ...styles
            .filter((file) => file.endsWith('.css'))
            .map((file) => 'styles/' + file)
    ]) {
        const css = await readFile(new URL('src/' + file, root), 'utf8')
        assert.doesNotMatch(
            css,
            /(?:@import\s+|url\(\s*)['"]?(?:https?:)?\/\//i,
            file
        )
    }
})

/** Theme and language choices must stay available across both views. */
test('shared header includes DE and EN, theme switch and local help', async () => {
    const html = await shell()
    const header = html.match(/<header\b[^>]*>(.*?)<\/header\s*>/)?.[1]
    assert.ok(header)
    assert.match(header, /id="locale"/)
    assert.deepEqual(
        tags(header, 'option')
            .map((item) => item.value)
            .sort(),
        ['de', 'en']
    )
    assert.match(header, /id="themeSwitch"/)
    assert.match(header, /id="showHelp"/)
    assert.ok(tags(html, 'dialog').some((dialog) => dialog.id === 'help'))
    assert.match(html, /data-label-de=/)
    assert.match(html, /data-de=/)
    const view = await readFile(new URL('src/ui/AppView.mjs', root), 'utf8')
    assert.match(view, /['"]styler-language['"]/)
    assert.match(view, /ViewMessages/)
    const controls = await readFile(
        new URL('src/ui/StylerShell.mjs', root),
        'utf8'
    )
    assert.match(controls, /['"]styler-language['"]/)
    const main = await readFile(new URL('src/main.mjs', root), 'utf8')
    assert.match(main, /new StylerShell\s*\(/)
})

/**
 * Verifies the project uses the PCB Styler product name.
 */
test('project uses the PCB Styler name', async () => {
    const pkg = JSON.parse(
        await readFile(new URL('package.json', root), 'utf8')
    )
    const indexSource = await shell()
    const readme = await readFile(new URL('README.md', root), 'utf8')
    const spec = await readFile(
        new URL('spec/web-app-specification.md', root),
        'utf8'
    )
    const agents = await readFile(new URL('AGENTS.md', root), 'utf8')

    assert.equal(pkg.name, 'pcb-styler')
    assert.match(pkg.description, /PCB styler/i)
    assert.match(
        indexSource,
        /<title>\s*PCB Styler\b[^<]*KiCad[^<]*Altium[^<]*<\/title\s*>/
    )
    assert.match(indexSource, /<h1\b[^>]*>\s*PCB Styler\s*<\/h1\s*>/)
    assert.match(readme, /^# PCB Styler/m)
    assert.match(spec, /^# PCB Styler Specification/m)
    assert.match(agents, /Repository: `PCB Styler` web application\./)
    assert.doesNotMatch(indexSource, /PCB Marker/)
    assert.doesNotMatch(readme, /PCB Marker/)
    assert.doesNotMatch(spec, /PCB Marker/)
})

/**
 * Verifies the deployed browser shell exposes crawl-safe SEO metadata.
 */
test('browser shell declares indexable canonical metadata', async () => {
    const source = await shell()

    assert.match(
        source,
        /<title>\s*PCB Styler\b[^<]*KiCad[^<]*Altium[^<]*<\/title\s*>/
    )
    const meta = tags(source, 'meta')
    assert.ok(meta.find((tag) => tag.name === 'description')?.content)
    assert.equal(
        meta.find((tag) => tag.name === 'robots')?.content,
        'index, follow'
    )
    assert.equal(
        tags(source, 'link').find((link) => link.rel === 'canonical')?.href,
        'https://pcb-styler.app/'
    )
    assert.doesNotMatch(source, /noindex/i)
})

/** Social crawlers can read the full card before the app starts. */
test('Open Graph and Twitter share one accessible large preview', async () => {
    const meta = tags((await shell()).split('</head>')[0], 'meta')
    const og = Object.fromEntries(
        meta.map((tag) => [tag.property, tag.content])
    )
    const twitter = Object.fromEntries(
        meta.map((tag) => [tag.name, tag.content])
    )
    assert.equal(og['og:type'], 'website')
    assert.equal(og['og:url'], 'https://pcb-styler.app/')
    assert.equal(og['og:image:type'], 'image/png')
    assert.equal(og['og:image:width'], '1200')
    assert.equal(og['og:image:height'], '630')
    assert.equal(twitter['twitter:card'], 'summary_large_image')
    for (const field of ['title', 'description', 'image', 'image:alt']) {
        assert.ok(og['og:' + field]?.trim(), field)
        assert.equal(twitter['twitter:' + field], og['og:' + field])
    }
})

/**
 * Verifies crawler control files allow the public app and list the sitemap.
 */
test('crawler control files allow app indexing', async () => {
    const robots = await readFile(new URL('src/robots.txt', root), 'utf8')
    const sitemap = await readFile(new URL('src/sitemap.xml', root), 'utf8')

    assert.match(robots, /^User-agent: \*/m)
    assert.match(robots, /^Allow: \/$/m)
    assert.match(robots, /^Sitemap: https:\/\/pcb-styler\.app\/sitemap\.xml$/m)
    assert.doesNotMatch(robots, /Disallow:\s*\//)
    assert.match(sitemap, /<loc>https:\/\/pcb-styler\.app\/<\/loc>/)
})

/**
 * Verifies the left sidebar no longer carries the board drop prompt.
 */
test('left sidebar omits the board drop zone', async () => {
    const source = await shell()
    const leftPanel = aside(source, 'side-panel')

    assert.doesNotMatch(source, /id="dropZone"/)
    assert.doesNotMatch(leftPanel, /class="drop-zone"/)
    assert.doesNotMatch(leftPanel, />\s*Drop board file\s*</)
})

/**
 * Verifies the center canvas handles drag-and-drop board opening.
 */
test('center PCB canvas is the board drop target', async () => {
    const source = await readFile(new URL('src/ui/AppView.mjs', root), 'utf8')

    assert.doesNotMatch(source, /querySelector\('#dropZone'\)/)
    assert.match(source, /#canvasNode\?\.addEventListener\('dragover'/)
    assert.match(source, /#canvasNode\?\.addEventListener\('drop'/)
})

/** Verify the canvas toolbar is independent of the two inspector panels. */
test('board view has side selection, zoom, fit and expand controls', async () => {
    const html = await shell()
    const start = html.indexOf('id="layerColorControls"')
    const end = html.indexOf(aside(html, 'action-panel'))
    assert.ok(start >= 0 && end > start)
    const viewer = html.slice(start, end)
    assert.match(viewer, /id="pcbCanvas"/)
    const buttons = tags(viewer, 'button')
    for (const id of ['zoomIn', 'zoomOut', 'zoomValue', 'expand']) {
        assert.ok(
            buttons.some((button) => button.id === id && button['aria-label']),
            id
        )
    }
    assert.deepEqual(
        buttons
            .map((button) => button['data-side'])
            .filter(Boolean)
            .sort(),
        ['back', 'front']
    )
})

/**
 * Verifies transparency is exposed as a single slider control.
 */
test('layer transparency controls use only the range slider', async () => {
    const source = await readFile(new URL('src/ui/AppView.mjs', root), 'utf8')

    assert.match(source, /'fillOpacity',\s+'Transparency',\s+'range'/)
    assert.doesNotMatch(source, /'Transp\.'/)
    assert.doesNotMatch(source, /'fillTransparent'/)
    assert.doesNotMatch(source, /'Transparent'/)
})

/**
 * Verifies annotation tools and export controls live in the right sidebar.
 */
test('annotation and export controls render in a right sidebar', async () => {
    const source = await shell()
    const badgeControls = await readFile(
        new URL('src/ui/BadgeControls.mjs', root),
        'utf8'
    )
    const viewSource = await readFile(
        new URL('src/ui/AppView.mjs', root),
        'utf8'
    )
    const leftPanel = aside(source, 'side-panel')
    const rightPanel = aside(source, 'action-panel')
    const rightControls = [
        'highlightColorInput',
        'clearHighlightsButton',
        'addBadgeButton',
        'badgeControls',
        'badgeStyleControls',
        'exportSvgButton',
        'exportPngButton',
        'exportProjectButton',
        'hoveredComponentInfo'
    ]
    for (const id of rightControls) {
        assert.ok(rightPanel.includes(`id="${id}"`), id)
        assert.ok(!leftPanel.includes(`id="${id}"`), id)
    }
    assert.ok(
        rightPanel.indexOf('id="exportProjectButton"') <
            rightPanel.indexOf('id="hoveredComponentInfo"')
    )
    assert.match(viewSource, /#hoveredComponentInfoNode/)
    assert.match(viewSource, /#renderHoveredComponentInfo/)
    assert.match(viewSource, /createElement\('dt'\)/)
    assert.match(viewSource, /createElement\('dd'\)/)
    assert.match(badgeControls, /data-badge-field'\)\s*!==\s*'rotation'/)
    assert.match(badgeControls, /Badge rotation/)
    assert.match(rightPanel, /Project\s+ZIP/i)
})

/** File information belongs in the shared status bar under the editor. */
test('layer controls and file status are separate and ordered', async () => {
    const source = await shell()
    const left = aside(source, 'side-panel')
    for (const id of [
        'renderPresetControls',
        'stylePalette',
        'layerColorControls'
    ]) {
        assert.ok(left.includes(`id="${id}"`), id)
    }
    const status = source.indexOf('class="file-status"')
    assert.ok(status > source.indexOf(aside(source, 'action-panel')))
    const bar = source.slice(status, source.indexOf('<footer'))
    for (const id of ['activeFileName', 'boardSummary', 'statusMessage']) {
        assert.ok(bar.includes(`id="${id}"`), id)
    }
    assert.ok(
        tags(bar, 'p').some(
            (node) => node.id === 'statusMessage' && node.role === 'status'
        )
    )
})

/** The editor and the independent legal documents carry the same local flag. */
test('all footers show the localized hosting statement and inline German flag', async () => {
    for (const page of ['index', 'impressum', 'terms', 'refunds', 'privacy']) {
        const html = await readFile(
            new URL('src/' + page + '.html', root),
            'utf8'
        )
        const footer = html.match(/<footer\b[^>]*>(.*?)<\/footer>/su)?.[1]
        assert.ok(footer, page)
        assert.match(footer, /In Deutschland entwickelt und gehostet/u)
        assert.match(footer, /Built and hosted in Germany/u)
        const flag = tags(footer, 'svg').find(
            (svg) => svg.class === 'germany-flag'
        )
        assert.equal(flag?.['aria-hidden'], 'true')
        assert.deepEqual(
            tags(footer, 'path').map((path) => path.fill),
            ['#14171d', '#d00', '#ffce00']
        )
    }
})

/** Verify the footer remains navigable with JavaScript disabled. */
test('legal footer links real localized pages, settings, contacts and the app version', async () => {
    const source = await shell()
    const main = await readFile(new URL('src/main.mjs', root), 'utf8')
    const view = await readFile(new URL('src/ui/AppView.mjs', root), 'utf8')
    assert.match(main, /new LegalDialogController\s*\(/)
    const footer = source.match(/<footer\b[^>]*>(.*?)<\/footer\s*>/)?.[1]
    assert.ok(footer)
    const links = tags(footer, 'a')
    const sitemap = await readFile(new URL('src/sitemap.xml', root), 'utf8')
    for (const page of ['impressum', 'terms', 'refunds', 'privacy']) {
        const href = `/${page}.html`
        const link = links.find((link) => link.href === href)
        assert.ok(
            link && 'data-legal-document' in link && link['data-de'],
            href
        )
        assert.ok(sitemap.includes(`https://pcb-styler.app${href}`), href)
        const doc = await readFile(new URL('src' + href, root), 'utf8')
        assert.ok(doc.includes('PCB Styler'))
        assert.match(doc, /lang="de"/)
        assert.match(doc, /lang="en"/)
    }
    const imprint = await readFile(new URL('src/impressum.html', root), 'utf8')
    assert.match(imprint, /Andr(?:é|&eacute;)\s+Fiedler/)
    assert.match(imprint, /R(?:ä|&auml;)delstra(?:ß|&szlig;)e\s+7/)
    assert.ok(links.some((link) => link.href === 'mailto:mail@andrefiedler.de'))
    assert.ok(
        links.some(
            (link) => link.href === 'https://mastodon.social/@sonnenkiste'
        )
    )
    assert.ok(
        tags(footer, 'button').some(
            (item) => item.id === 'analyticsSettings' && item['data-de']
        )
    )
    assert.equal(source.match(/\bdata-app-version\b/g)?.length, 1)
    assert.ok(
        tags(footer, 'span').some(
            (item) =>
                item.id === 'footerAppVersion' && 'data-app-version' in item
        )
    )
    assert.match(view, /\[data-app-version\]/)
    assert.match(main, /\/api\/app-meta/)
    assert.match(main, /\/api\/app-meta\.php/)
})

/**
 * Verifies WebMCP integration is wired at bootstrap.
 */
test('app registers WebMCP tools at bootstrap', async () => {
    const mainSource = await readFile(new URL('src/main.mjs', root), 'utf8')
    const bridgeSource = await readFile(
        new URL('src/integrations/WebMcpBridge.mjs', root),
        'utf8'
    )
    const specSource = await readFile(
        new URL('spec/web-app-specification.md', root),
        'utf8'
    )

    assert.match(mainSource, /WebMcpBridge/)
    assert.match(mainSource, /register\(\)/)
    assert.match(bridgeSource, /WebMcpRuntime\.resolve\(\)/)
    assert.match(bridgeSource, /registerTool/)
    assert.match(bridgeSource, /pcb_styler_get_state/)
    assert.match(bridgeSource, /pcb_styler_export_png/)
    assert.match(specSource, /WebMCP/)
    assert.match(specSource, /transparent\s+PNG/i)
})

/** Normalize formatting whitespace in static markup before comparing structure. */
async function shell() {
    return (await readFile(new URL('src/index.html', root), 'utf8')).replace(
        /\s+/g,
        ' '
    )
}

/** Collect attributes of a simple static tag regardless of line breaks or attribute order. */
function tags(source, name) {
    const opening = new RegExp(`<${name}\\b([^>]*)>`, 'gi')
    return Array.from(source.matchAll(opening), ([, attributes]) =>
        Object.fromEntries(
            Array.from(
                attributes.matchAll(/\s+([\w:-]+)(?:="([^"]*)")?/g),
                ([, key, value]) => [key, value ?? '']
            )
        )
    )
}

/** Extract the requested top-level aside, allowing additional attributes. */
function aside(source, name) {
    const block = source
        .match(/<aside\b[^>]*>.*?<\/aside\s*>/g)
        ?.find((item) =>
            tags(item, 'aside')[0].class?.split(' ').includes(name)
        )
    assert.ok(block, 'Missing aside ' + name)
    return block
}
