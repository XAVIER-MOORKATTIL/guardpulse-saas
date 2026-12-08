const mongoose = require('mongoose')

const gatekeeperLogSchema = new mongoose.Schema({
  siteKey: String,
  ruleName: String,
  inspectedPayload: String,
  latencyMs: Number,
  peakCpuPercent: Number,
  decision: {
    type: String,
    enum: ['ALLOW', 'BLOCK_403', 'TIMEOUT_504', 'FAIL_OPEN_BYPASS', 'CANARY_BYPASS'],
  },
  createdAt: { type: Date, default: Date.now },
})

module.exports = mongoose.model('GatekeeperLog', gatekeeperLogSchema)
