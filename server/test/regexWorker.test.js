const assert = require('node:assert/strict')
const path = require('node:path')
const test = require('node:test')
const { Worker } = require('node:worker_threads')

test('reports whether the regex matches and how long it took', async () => {
  const worker = new Worker(path.join(__dirname, '..', 'workers', 'regexWorker.js'), {
    workerData: { pattern: '^blocked$', payload: 'blocked' },
  })

  const result = await new Promise((resolve, reject) => {
    worker.once('message', resolve)
    worker.once('error', reject)
  })

  assert.equal(result.matched, true)
  assert.equal(typeof result.durationMs, 'number')
  assert.ok(result.durationMs >= 0)
})
