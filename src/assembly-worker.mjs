// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import { StudioAssembly } from './three/StudioAssembly.mjs'

/** One export per worker. Send only changed integer percentages across the thread boundary. */
async function exportAssembly({ data }) {
    let last = -1
    try {
        const { bytes, contentType, diagnostics } = await StudioAssembly.create(
            {
                ...data,
                /** Avoid repeated worker messages within a single percentage point. */
                onProgress(value) {
                    const percent = Math.round(value)
                    if (percent > last) {
                        self.postMessage({ percent })
                        last = percent
                    }
                }
            }
        )
        const warnings = diagnostics.filter((item) => item.severity !== 'info')
        self.postMessage({ bytes, contentType, warnings }, [bytes.buffer])
    } catch (error) {
        self.postMessage({ error: error?.message || 'Assembly export failed.' })
    }
}

self.addEventListener('message', exportAssembly, { once: true })
