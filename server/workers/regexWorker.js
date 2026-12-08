const { parentPort, workerData } = require('node:worker_threads')

const { pattern, payload } = workerData
const start = process.hrtime.bigint()
const matched = new RegExp(pattern).test(payload)
const durationMs = Number(process.hrtime.bigint() - start) / 1e6

parentPort.postMessage({ matched, durationMs })
