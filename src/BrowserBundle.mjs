// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import { build } from 'esbuild'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { ServerAssetVersioner } from './ServerAssetVersioner.mjs'

/**
 * Builds the same self-hosted application, legal pages and module worker for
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
            entryPoints: ['main.mjs', 'render-worker.mjs', 'legal/main.mjs'],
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
     * Preserves licenses of the application and bundled dependencies.
     * @param {string} projectRoot
     * @returns {Promise<string>}
     */
    static async licenses(projectRoot) {
        const paths = [
            'LICENSE',
            'node_modules/altium-toolkit/LICENSE',
            'node_modules/kicad-toolkit/LICENSE',
            'node_modules/kicad-toolkit/LICENSES/GPL-3.0-or-later.txt',
            'node_modules/circuitjson-toolkit/LICENSE',
            'node_modules/fflate/LICENSE',
            'node_modules/fzstd/LICENSE'
        ]
        const texts = await Promise.all(
            paths.map(
                async (file) =>
                    file +
                    '\n\n' +
                    (await readFile(path.join(projectRoot, file), 'utf8'))
            )
        )
        return texts.join('\n\n')
    }
}
