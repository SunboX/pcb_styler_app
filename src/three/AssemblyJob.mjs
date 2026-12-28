// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

/** A cancellable worker that owns a snapshot of the board and releases it after export. */
export class AssemblyJob {
    #reject

    /** Run expensive mesh conversion off the UI thread, without detaching the viewer's assets. */
    async run(options, progress) {
        const worker = new Worker(import.meta.assemblyWorker, {
            type: 'module'
        })
        try {
            return await new Promise((resolve, reject) => {
                this.#reject = reject
                worker.onerror = (event) => reject(new Error(event.message))
                worker.onmessageerror = () =>
                    reject(new Error('Invalid assembly result.'))
                worker.onmessage = ({ data }) => {
                    if (Number.isFinite(data.percent)) progress?.(data.percent)
                    else if (data.error) reject(new Error(data.error))
                    else resolve(data)
                }
                worker.postMessage(options)
            })
        } finally {
            worker.terminate()
            this.#reject = null
        }
    }

    /** Cancel promptly when the user stops the export or opens another board. */
    cancel() {
        this.#reject?.(new DOMException('Export cancelled.', 'AbortError'))
    }
}
