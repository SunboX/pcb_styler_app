// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import { build } from 'esbuild'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { ServerAssetVersioner } from './ServerAssetVersioner.mjs'

// These URLs are assembled at runtime by the scene viewer, so esbuild cannot
// discover them from imports. Bundle only these entry points and their imports.
const sceneEntries = {
    three: 'three/build/three.module.js',
    OrbitControls: 'three/examples/jsm/controls/OrbitControls.js',
    VRMLLoader: 'three/examples/jsm/loaders/VRMLLoader.js',
    '3MFLoader': 'three/examples/jsm/loaders/3MFLoader.js',
    trislate: 'trislate/src/index.mjs',
    'import-worker': 'trislate/src/browser/import-worker.mjs',
    // Both workers are located by name next to their importing chunk.
    'mesh-worker': 'trislate/src/mesh/jobs/mesh-worker.mjs',
    PcbScene3dGeometryWorker:
        'pcb-scene3d-viewer/src/PcbScene3dGeometryWorker.mjs'
}

/**
 * Builds the same self-hosted application, legal pages and module workers for
 * both the local development server and the static release.
 */
export class BrowserBundle {
    /**
     * Creates entry modules and content-hashed chunks in memory. esbuild
     * follows package exports even for module workers, which have no import map.
     * @param {string} sourceRoot
     * @param {string} version
     * @returns {Promise<Map<string, Uint8Array>>} Root-relative browser URLs.
     */
    static async create(sourceRoot, version) {
        const { outputFiles } = await build({
            absWorkingDir: sourceRoot,
            entryPoints: [
                'main.mjs',
                'render-worker.mjs',
                'assembly-worker.mjs',
                'legal/main.mjs',
                ...Object.entries(sceneEntries).map(([name, file]) => ({
                    in: path.resolve(sourceRoot, '../node_modules', file),
                    out: 'chunks/' + name
                }))
            ],
            plugins: [
                { name: 'local-scene-modules', setup: BrowserBundle.#sceneUrls }
            ],
            outbase: '.',
            outdir: 'dist',
            outExtension: { '.js': '.mjs' },
            format: 'esm',
            platform: 'browser',
            target: 'es2022',
            bundle: true,
            splitting: true,
            chunkNames: 'chunks/[name]-[hash]',
            define: {
                'import.meta.assemblyWorker': JSON.stringify(
                    ServerAssetVersioner.appendVersionQuery(
                        '/assembly-worker.mjs',
                        version
                    )
                ),
                'import.meta.renderWorker': JSON.stringify(
                    ServerAssetVersioner.appendVersionQuery(
                        '/render-worker.mjs',
                        version
                    )
                )
            },
            banner: {
                js: '/*! PCB Styler · © 2026 André Fiedler · AGPL-3.0-or-later · https://github.com/SunboX/pcb_styler_app · /licenses.txt */'
            },
            minify: true,
            write: false
        })
        const files = new Map()
        for (const file of outputFiles) {
            const fileName = path.relative(
                path.join(sourceRoot, 'dist'),
                file.path
            )
            files.set('/' + fileName.split(path.sep).join('/'), file.contents)
        }
        return files
    }

    /**
     * Redirects the viewer's runtime URLs to local bundles without exposing
     * node_modules or requiring an import map inside module workers.
     * @param {import('esbuild').PluginBuild} builder
     */
    static #sceneUrls(builder) {
        builder.onLoad(
            {
                filter: /pcb-scene3d-viewer[/\\]src[/\\]PcbScene3d(?:RuntimeModules|ExternalModelGroupLoader|GeometryWorkerClient|StepLoader)\.mjs$/
            },
            async ({ path: file }) => {
                let contents = await readFile(file, 'utf8')
                for (const [name, module] of Object.entries(sceneEntries)) {
                    contents = contents.replaceAll(
                        '/node_modules/' + module,
                        '/chunks/' + name + '.mjs'
                    )
                }
                return { contents, loader: 'js' }
            }
        )
    }

    /**
     * Preserves licenses of the application and bundled dependencies.
     * @param {string} projectRoot
     * @returns {Promise<string>}
     */
    static async licenses(projectRoot) {
        const paths = [
            'LICENSE',
            'node_modules/@w3c/webmcp-polyfill/LICENSE',
            'node_modules/altium-toolkit/LICENSE',
            'node_modules/kicad-toolkit/LICENSE',
            'node_modules/kicad-toolkit/LICENSES/GPL-3.0-or-later.txt',
            'node_modules/circuitjson-toolkit/LICENSE',
            'node_modules/fflate/LICENSE',
            'node_modules/fzstd/LICENSE',
            'node_modules/pcb-scene3d-viewer/LICENSE',
            'node_modules/pcb-scene3d-viewer/NOTICE.md',
            'node_modules/three/LICENSE',
            'node_modules/earcut/LICENSE',
            'node_modules/polygon-clipping/LICENSE.md',
            'node_modules/robust-predicates/LICENSE',
            'node_modules/splaytree/Readme.md',
            'node_modules/trislate/LICENSE.md',
            'node_modules/trislate/NOTICE.md',
            'node_modules/trislate/LICENSES/MIT.txt',
            'node_modules/trislate/src/brep/surfaces/analytic/numeric/circular-coefficients.mjs'
        ]
        const texts = await Promise.all(
            paths.map(async (file) => {
                let text = await readFile(path.join(projectRoot, file), 'utf8')
                // These packages ship the notices inside the README and source.
                if (file.endsWith('/Readme.md'))
                    text = text.slice(text.lastIndexOf('## License'))
                if (file.endsWith('.mjs'))
                    text = text
                        .split('\n')
                        .filter((line) => line.startsWith('//'))
                        .join('\n')
                return file + '\n\n' + text
            })
        )
        return texts.join('\n\n')
    }
}
