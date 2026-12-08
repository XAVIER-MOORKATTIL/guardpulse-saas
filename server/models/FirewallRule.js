const mongoose = require('mongoose')

const firewallRuleSchema = new mongoose.Schema({
  name: String,
  pattern: String,
  targetField: {
    type: String,
    enum: ['url', 'cookie', 'userAgent'],
    default: 'url',
  },
  complexityClass: {
    type: String,
    enum: ['O(n) Linear', 'O(2^n) Exponential'],
  },
  isVulnerable: Boolean,
  isActive: Boolean,
  description: String,
  rolloutPercent: { type: Number, min: 0, max: 100, default: 100 },
  autoRollbackOnSpike: { type: Boolean, default: true },
  rollbackTriggered: { type: Boolean, default: false },
  rollbackReason: { type: String, default: '' },
  createdAt: { type: Date, default: Date.now },
})

module.exports = mongoose.model('FirewallRule', firewallRuleSchema)
