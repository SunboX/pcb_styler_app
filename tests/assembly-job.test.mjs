// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import assert from 'node:assert/strict'
import test from 'node:test'
import { AssemblyJob } from '../src/three/AssemblyJob.mjs'

/** Stand in for a browser worker. Do not copy or detach the scene in the test. */
function workerStub(t) {
    const workers = []
    const original = globalThis.Worker
    t.after(() => {
        if (original) globalThis.Worker = original
        else delete globalThis.Worker
    })
    globalThis.Worker = class {
        /** Keep each job's worker separate. */
        constructor(_, options) {
            assert.equal(options.type, 'module')
            workers.push(this)
        }
        /** Capture the conversion request. */
        postMessage(message) {
            this.request = message
        }
        /** Mark as closed for lifecycle assertions. */
        terminate() {
            this.closed = true
        }
    }
    return workers
}

test('A local assembly job reports progress and frees its worker on completion', async (t) => {
    const workers = workerStub(t)
    const job = new AssemblyJob()
    const progress = []
    const request = { name: 'board', format: 'step' }
    const result = job.run(request, (percent) => progress.push(percent))
    const [worker] = workers
    assert.deepEqual(worker.request, request)
    const data = {
        bytes: new Uint8Array([5, 6]),
        contentType: 'model/step',
        warnings: []
    }
    worker.onmessage({ data: { percent: 42 } })
    worker.onmessage({ data })
    assert.deepEqual(await result, data)
    assert.deepEqual(progress, [42])
    assert.equal(worker.closed, true)
})

test('Stopping an export leaves no worker active and allows a new request', async (t) => {
    const workers = workerStub(t)
    const job = new AssemblyJob()
    const result = job.run({ format: 'glb' })
    job.cancel()
    await assert.rejects(result, { name: 'AbortError' })
    assert.equal(workers[0].closed, true)
    const next = job.run({ format: 'step' })
    workers[1].onmessage({ data: { error: 'No geometry' } })
    await assert.rejects(next, /No geometry/)
    assert.equal(workers[1].closed, true)
})
