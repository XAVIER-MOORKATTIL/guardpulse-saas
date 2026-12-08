const mongoose = require('mongoose')

const tenantSchema = new mongoose.Schema({
  siteKey: { type: String, unique: true },
  siteName: String,
  domain: String,
  failMode: {
    type: String,
    enum: ['FAIL_CLOSED', 'FAIL_OPEN'],
    default: 'FAIL_CLOSED',
  },
  cookieBannerEnabled: { type: Boolean, default: true },
  createdAt: { type: Date, default: Date.now },
})

module.exports = mongoose.model('Tenant', tenantSchema)
