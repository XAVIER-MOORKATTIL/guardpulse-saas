const path = require('node:path')
const { Worker } = require('node:worker_threads')
const mongoose = require('mongoose')
const Tenant = require('../models/Tenant')
const FirewallRule = require('../models/FirewallRule')
const GatekeeperLog = require('../models/GatekeeperLog')
const auditRegex = require('../services/regexAuditor')

const workerPath = path.join(__dirname, '..', 'workers', 'regexWorker.js')
const activeWorkers = new Set()
const validTargetFields = new Set(['url', 'cookie', 'userAgent'])
const validFailModes = new Set(['FAIL_CLOSED', 'FAIL_OPEN'])

const runRegexWorker = (pattern, payload, timeoutMs) =>
  new Promise((resolve, reject) => {
    const worker = new Worker(workerPath, {
      workerData: { pattern, payload },
    })
    let settled = false

    activeWorkers.add(worker)

    const cleanup = () => {
      clearTimeout(timer)
      activeWorkers.delete(worker)
    }

    const fail = (error) => {
      if (settled) return
      settled = true
      cleanup()
      reject(error)
    }

    const timer = setTimeout(() => {
      if (settled) return
      settled = true
      cleanup()
      worker.terminate().then(
        () => resolve({ timedOut: true }),
        reject,
      )
    }, timeoutMs)

    worker.once('message', (result) => {
      if (settled) return
      settled = true
      cleanup()
      resolve({ ...result, timedOut: false })
    })
    worker.once('error', fail)
    worker.once('exit', (code) => {
      if (!settled) {
        fail(new Error(`Regex worker exited before returning a result (code ${code}).`))
      }
    })
  })

const writeDecisionLog = (values) => GatekeeperLog.create(values)

const getGatekeeperScript = async (req, res) => {
  const { siteKey } = req.query
  const clientTimeoutMs =
    req.query.clientTimeoutMs === undefined ? 0 : Number(req.query.clientTimeoutMs)
  if (typeof siteKey !== 'string' || siteKey.length === 0) {
    return res.status(400).json({ error: 'A siteKey query parameter is required.' })
  }
  if (!Number.isFinite(clientTimeoutMs) || clientTimeoutMs < 0) {
    return res.status(400).json({ error: 'clientTimeoutMs must be a non-negative number.' })
  }

  const tenant = await Tenant.findOne({ siteKey }).lean()
  if (!tenant) {
    return res.status(404).json({ error: 'Tenant not found.' })
  }

  const config = {
    siteKey: tenant.siteKey,
    failMode: tenant.failMode,
    cookieBannerEnabled: tenant.cookieBannerEnabled,
    clientTimeoutMs,
    verifyUrl: `${process.env.PUBLIC_API_URL || `${req.protocol}://${req.get('host')}`}/api/gatekeeper/verify`,
  }

  const requestBody =
    'JSON.stringify({siteKey:c.siteKey,url:location.href,cookie:document.cookie,userAgent:navigator.userAgent})'
  const verification =
    clientTimeoutMs > 0
      ? `var controller=new AbortController();var timer=setTimeout(function(){controller.abort()},c.clientTimeoutMs);fetch(c.verifyUrl,{method:'POST',headers:{'Content-Type':'application/json'},body:${requestBody},signal:controller.signal}).then(function(r){clearTimeout(timer);if(r.status===200){return r.json().then(function(d){window.GuardPulse={siteKey:c.siteKey,cookieBannerEnabled:c.cookieBannerEnabled,decision:d.decision};s.remove()})}if(r.status===403){block('This request was blocked by GuardPulse.')}else if(c.failMode==='FAIL_OPEN'){s.remove()}else{block('GuardPulse could not verify this request.')}}).catch(function(e){clearTimeout(timer);if(e.name==='AbortError'||c.failMode==='FAIL_OPEN'){s.remove()}else{block('GuardPulse could not verify this request.')}});`
      : `try{var x=new XMLHttpRequest();x.open('POST',c.verifyUrl,false);x.setRequestHeader('Content-Type','application/json');x.send(${requestBody});if(x.status===200){window.GuardPulse={siteKey:c.siteKey,cookieBannerEnabled:c.cookieBannerEnabled,decision:JSON.parse(x.responseText).decision};s.remove()}else if(x.status===403){block('This request was blocked by GuardPulse.')}else if(c.failMode==='FAIL_OPEN'){s.remove()}else{block('GuardPulse could not verify this request.')}}catch(e){if(c.failMode==='FAIL_OPEN'){s.remove()}else{block('GuardPulse could not verify this request.')}}`
  const script = `(function(c){var s=document.createElement('style');s.textContent='html{visibility:hidden!important}';(document.head||document.documentElement).appendChild(s);function block(m){s.textContent='html{visibility:visible!important}body{display:none!important}';var e=document.createElement('div');e.style.cssText='position:fixed;inset:0;z-index:2147483647;display:grid;place-items:center;background:#fff;color:#222;font:16px sans-serif';e.textContent=m;document.documentElement.appendChild(e)}${verification}})(${JSON.stringify(config)});`

  return res.type('application/javascript').send(script)
}

const verifyRequest = async (req, res) => {
  const { siteKey, url, cookie, userAgent } = req.body || {}
  if (
    typeof siteKey !== 'string' ||
    !siteKey ||
    [url, cookie, userAgent].some((value) => typeof value !== 'string')
  ) {
    return res.status(400).json({
      error: 'siteKey, url, cookie, and userAgent must be provided as strings.',
    })
  }

  const tenant = await Tenant.findOne({ siteKey }).lean()
  if (!tenant) {
    return res.status(404).json({ error: 'Tenant not found.' })
  }

  const rule = await FirewallRule.findOne({ isActive: true })
    .sort({ createdAt: -1 })
    .lean()
  if (!rule) {
    return res.status(503).json({ error: 'No active firewall rule is configured.' })
  }

  const payload = req.body[rule.targetField || 'url']
  const inspectedPayload =
    rule.targetField === 'cookie' ? '[redacted cookie payload]' : payload.slice(0, 500)
  const rolloutPercent = typeof rule.rolloutPercent === 'number' ? rule.rolloutPercent : 100
  if (rolloutPercent < 100 && Math.random() * 100 >= rolloutPercent) {
    await writeDecisionLog({
      siteKey,
      ruleName: rule.name,
      inspectedPayload,
      latencyMs: 1,
      peakCpuPercent: 5,
      decision: 'CANARY_BYPASS',
    })
    return res.status(200).json({ decision: 'CANARY_BYPASS' })
  }

  const timeoutMs = tenant.failMode === 'FAIL_CLOSED' ? 2500 : 500
  const startedAt = process.hrtime.bigint()
  const result = await runRegexWorker(rule.pattern, payload, timeoutMs)
  const elapsedMs = Number(process.hrtime.bigint() - startedAt) / 1e6

  if (result.timedOut) {
    if (rolloutPercent < 100 && rule.autoRollbackOnSpike !== false) {
      await FirewallRule.findByIdAndUpdate(
        rule._id,
        {
          $set: {
            rolloutPercent: 0,
            rollbackTriggered: true,
            rollbackReason: 'Auto-halted canary ring after ReDoS worker timeout',
          },
        },
        { runValidators: true },
      )
    }

    const decision =
      tenant.failMode === 'FAIL_CLOSED' ? 'TIMEOUT_504' : 'FAIL_OPEN_BYPASS'
    await writeDecisionLog({
      siteKey,
      ruleName: rule.name,
      inspectedPayload,
      latencyMs: elapsedMs,
      ...(decision === 'TIMEOUT_504' ? { peakCpuPercent: 100 } : {}),
      decision,
    })

    if (decision === 'TIMEOUT_504') {
      return res.status(504).json({
        error: 'Gateway Timeout: Inline WAF CPU Saturated',
        decision,
      })
    }

    return res.status(200).json({ decision })
  }

  if (result.matched) {
    await writeDecisionLog({
      siteKey,
      ruleName: rule.name,
      inspectedPayload,
      latencyMs: result.durationMs,
      decision: 'BLOCK_403',
    })
    return res.status(403).json({ decision: 'BLOCK_403' })
  }

  await writeDecisionLog({
    siteKey,
    ruleName: rule.name,
    inspectedPayload,
    latencyMs: result.durationMs,
    decision: 'ALLOW',
  })
  return res.status(200).json({
    decision: 'ALLOW',
    cookieBannerEnabled: tenant.cookieBannerEnabled,
  })
}

const killSwitch = async (_req, res) => {
  const safeRule = await FirewallRule.findOne({
    complexityClass: 'O(n) Linear',
    isVulnerable: false,
  }).sort({ createdAt: -1 })

  if (!safeRule) {
    return res.status(409).json({ error: 'No linear safe firewall rule is available.' })
  }

  await Promise.all(Array.from(activeWorkers, (worker) => worker.terminate()))
  activeWorkers.clear()

  await FirewallRule.updateMany({ isActive: true }, { $set: { isActive: false } })
  safeRule.isActive = true
  await safeRule.save()

  return res.json({ message: 'Kill switch activated.', activeRule: safeRule })
}

const getTenants = async (_req, res) => {
  const tenants = await Tenant.find().sort({ createdAt: -1 }).lean()
  return res.json(tenants)
}

const updateFailMode = async (req, res) => {
  const { failMode } = req.body || {}
  if (!validFailModes.has(failMode)) {
    return res.status(400).json({ error: 'failMode must be FAIL_CLOSED or FAIL_OPEN.' })
  }
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ error: 'Invalid tenant id.' })
  }

  const tenant = await Tenant.findByIdAndUpdate(
    req.params.id,
    { $set: { failMode } },
    { new: true, runValidators: true },
  )
  if (!tenant) {
    return res.status(404).json({ error: 'Tenant not found.' })
  }
  return res.json(tenant)
}

const getRules = async (_req, res) => {
  const rules = await FirewallRule.find().sort({ createdAt: -1 }).lean()
  return res.json(rules)
}

const createRule = async (req, res) => {
  const { name, pattern, targetField = 'url', description } = req.body || {}
  if (typeof name !== 'string' || !name.trim()) {
    return res.status(400).json({ error: 'Rule name is required.' })
  }
  if (typeof pattern !== 'string' || !pattern || pattern.length > 2000) {
    return res.status(400).json({ error: 'Pattern must be a non-empty string up to 2000 characters.' })
  }
  if (!validTargetFields.has(targetField)) {
    return res.status(400).json({ error: 'targetField must be url, cookie, or userAgent.' })
  }

  const audit = auditRegex(pattern)
  if (audit.findings.some((finding) => finding.startsWith('Invalid regular expression:'))) {
    return res.status(400).json({ error: 'Pattern is not a valid regular expression.', audit })
  }

  const rule = await FirewallRule.create({
    name: name.trim(),
    pattern,
    targetField,
    complexityClass: audit.complexityClass,
    isVulnerable: audit.isVulnerable,
    isActive: false,
    description: typeof description === 'string' ? description : '',
  })
  return res.status(201).json({ rule, audit })
}

const activateRule = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ error: 'Invalid rule id.' })
  }
  const rule = await FirewallRule.findById(req.params.id)
  if (!rule) {
    return res.status(404).json({ error: 'Firewall rule not found.' })
  }

  await FirewallRule.updateMany({ isActive: true }, { $set: { isActive: false } })
  rule.isActive = true
  await rule.save()
  return res.json(rule)
}

const updateRuleCanary = async (req, res) => {
  const { rolloutPercent, autoRollbackOnSpike } = req.body || {}
  if (
    typeof rolloutPercent !== 'number' ||
    !Number.isFinite(rolloutPercent) ||
    rolloutPercent < 0 ||
    rolloutPercent > 100
  ) {
    return res.status(400).json({ error: 'rolloutPercent must be a number from 0 to 100.' })
  }
  if (autoRollbackOnSpike !== undefined && typeof autoRollbackOnSpike !== 'boolean') {
    return res.status(400).json({ error: 'autoRollbackOnSpike must be a boolean.' })
  }
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ error: 'Invalid rule id.' })
  }

  const updates = {
    rolloutPercent,
    rollbackTriggered: false,
    rollbackReason: '',
  }
  if (autoRollbackOnSpike !== undefined) {
    updates.autoRollbackOnSpike = autoRollbackOnSpike
  }
  const rule = await FirewallRule.findByIdAndUpdate(
    req.params.id,
    { $set: updates },
    { new: true, runValidators: true },
  )
  if (!rule) {
    return res.status(404).json({ error: 'Firewall rule not found.' })
  }
  return res.json(rule)
}

const auditRegexRoute = (req, res) => {
  const { pattern } = req.body || {}
  if (typeof pattern !== 'string' || pattern.length > 2000) {
    return res.status(400).json({ error: 'pattern must be a string up to 2000 characters.' })
  }
  return res.json(auditRegex(pattern))
}

const getTelemetry = async (_req, res) => {
  const logs = await GatekeeperLog.find().sort({ createdAt: -1 }).limit(30).lean()
  const summary = logs.reduce(
    (result, log) => {
      result.totalRequests += 1
      if (log.decision === 'ALLOW') result.allowedCount += 1
      if (log.decision === 'BLOCK_403') result.blockedCount += 1
      if (log.decision === 'TIMEOUT_504') result.timeoutCount += 1
      if (log.decision === 'FAIL_OPEN_BYPASS') result.failOpenCount += 1
      result.totalLatencyMs += log.latencyMs || 0
      result.peakCpuPercent = Math.max(result.peakCpuPercent, log.peakCpuPercent || 0)
      return result
    },
    {
      totalRequests: 0,
      allowedCount: 0,
      blockedCount: 0,
      timeoutCount: 0,
      failOpenCount: 0,
      totalLatencyMs: 0,
      averageLatencyMs: 0,
      peakCpuPercent: 0,
    },
  )
  summary.averageLatencyMs =
    summary.totalRequests > 0
      ? Number((summary.totalLatencyMs / summary.totalRequests).toFixed(2))
      : 0
  delete summary.totalLatencyMs

  return res.json({ logs, summary })
}

module.exports = {
  getGatekeeperScript,
  verifyRequest,
  killSwitch,
  getTenants,
  updateFailMode,
  getRules,
  createRule,
  activateRule,
  updateRuleCanary,
  auditRegexRoute,
  getTelemetry,
}
