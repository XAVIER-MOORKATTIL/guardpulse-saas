const assert = require('node:assert/strict')
const test = require('node:test')
const auditRegex = require('../services/regexAuditor')

test('flags overlapping greedy wildcard segments', () => {
  const result = auditRegex('.*(?:.*=.*)')

  assert.equal(result.isVulnerable, true)
  assert.equal(result.complexityClass, 'O(2^n) Exponential')
  assert.ok(result.riskScore >= 40 && result.riskScore <= 100)
  assert.ok(result.findings.some((finding) => finding.includes('overlap')))
})

test('flags nested quantifiers and accepts a bounded linear pattern', () => {
  assert.equal(auditRegex('^([a-zA-Z0-9]+)*Bot$').isVulnerable, true)

  const safeResult = auditRegex('^[a-zA-Z0-9]+$')
  assert.equal(safeResult.isVulnerable, false)
  assert.equal(safeResult.complexityClass, 'O(n) Linear')
  assert.deepEqual(safeResult.findings, [])
})

test('reports invalid regex syntax as a finding', () => {
  const result = auditRegex('(')

  assert.equal(result.isVulnerable, true)
  assert.equal(result.riskScore, 100)
  assert.match(result.findings[0], /^Invalid regular expression:/)
})
