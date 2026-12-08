import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  Check,
  CircleCheck,
  Clock3,
  Code2,
  LoaderCircle,
  Play,
  RefreshCw,
  ScanSearch,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  Zap,
} from 'lucide-react'
import {
  activateRule,
  auditRegex,
  createRule,
  getRules,
  updateRuleCanary,
} from '../api/guardpulseApi'

const STARTER_PATTERN = '.*(?:.*=.*)'

function getLinearPatch(pattern) {
  if (pattern === '.*(?:.*=.*)') return '[^=]*=.*'

  const nestedQuantifier = /\((\[[^\]]+\]|\\[dDsSwW]|[A-Za-z0-9])([+*])\)([+*])/g
  const patched = pattern.replace(nestedQuantifier, (_match, atom, inner, outer) => {
    return `${atom}${inner === '*' || outer === '*' ? '*' : '+'}`
  })

  return patched === pattern ? null : patched
}

function RuleAuditorTab() {
  const [pattern, setPattern] = useState(STARTER_PATTERN)
  const [targetField, setTargetField] = useState('url')
  const [audit, setAudit] = useState(null)
  const [rules, setRules] = useState([])
  const [loadingRules, setLoadingRules] = useState(true)
  const [scanning, setScanning] = useState(false)
  const [deploying, setDeploying] = useState(false)
  const [activating, setActivating] = useState('')
  const [rolloutUpdating, setRolloutUpdating] = useState('')
  const [error, setError] = useState('')
  const [rulesError, setRulesError] = useState('')
  const [success, setSuccess] = useState('')

  const loadRules = async () => {
    setLoadingRules(true)
    try {
      setRules(await getRules())
      setRulesError('')
      setError('')
    } catch (requestError) {
      setRulesError(requestError.message)
      setError(requestError.message)
    } finally {
      setLoadingRules(false)
    }
  }

  useEffect(() => {
    loadRules()
  }, [])

  const linearPatch = useMemo(() => getLinearPatch(pattern), [pattern])

  const runScan = async (value = pattern) => {
    setScanning(true)
    setError('')
    setSuccess('')
    try {
      const result = await auditRegex(value)
      setAudit(result)
    } catch (requestError) {
      setAudit(null)
      setError(requestError.message)
    } finally {
      setScanning(false)
    }
  }

  const patchAndDeploy = async () => {
    if (!linearPatch || !audit?.isVulnerable) return
    setDeploying(true)
    setError('')
    setSuccess('')
    try {
      const patchAudit = await auditRegex(linearPatch)
      if (patchAudit.isVulnerable) {
        throw new Error('The proposed patch is still classified as vulnerable. No rule was deployed.')
      }

      const created = await createRule({
        name: `Linear patch for ${targetField}`,
        pattern: linearPatch,
        targetField,
        description: `Auto-patched from: ${pattern}`,
      })
      const deployedRule = await activateRule(created.rule._id)
      setPattern(deployedRule.pattern)
      setAudit(patchAudit)
      setSuccess(`Linear rule deployed and active: ${deployedRule.name}`)
      await loadRules()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setDeploying(false)
    }
  }

  const setActiveRule = async (rule) => {
    setActivating(rule._id)
    setError('')
    setSuccess('')
    try {
      const activated = await activateRule(rule._id)
      setRules((current) => current.map((item) => ({
        ...item,
        isActive: item._id === activated._id,
      })))
      setSuccess(`${activated.name} is now the active firewall rule.`)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setActivating('')
    }
  }

  const deployWithRollout = async (rule, rolloutPercent) => {
    const operationId = `${rule._id}-${rolloutPercent}`
    setRolloutUpdating(operationId)
    setError('')
    setSuccess('')
    try {
      const updatedRule = await updateRuleCanary(rule._id, {
        rolloutPercent,
        autoRollbackOnSpike: rolloutPercent === 1,
      })
      if (rule.isActive) {
        setRules((current) => current.map((item) => (
          item._id === rule._id ? { ...item, ...updatedRule } : item
        )))
      } else {
        await activateRule(rule._id)
      }
      await loadRules()
      setSuccess(`${rule.name} deployed at ${rolloutPercent}%${rolloutPercent === 1 ? ' with canary auto-rollback' : ' global rollout'}.`)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setRolloutUpdating('')
    }
  }

  const riskTone = audit?.riskScore >= 70 ? 'high' : audit?.riskScore >= 40 ? 'medium' : 'low'
  const complexityLabel = audit?.complexityClass?.includes('2^n') ? 'O(2^n)' : 'O(n)'

  return (
    <div className="dashboard-stack rules-stack">
      <div className="section-intro">
        <div>
          <div className="section-kicker">POLICY CONTROL <span>/</span> REGEX AUDITOR</div>
          <h2>Rule intelligence</h2>
          <p>Catch catastrophic backtracking before it reaches your edge.</p>
        </div>
        <div className="sync-state"><span className="sync-dot" /> LIVE RULESET</div>
      </div>

      {(error || success) && (
        <div className={`inline-message ${error ? 'inline-error' : 'inline-success'}`} role={error ? 'alert' : 'status'}>
          {error ? <ShieldAlert size={16} /> : <CircleCheck size={16} />}
          <span>{error || success}</span>
          <button type="button" onClick={() => { setError(''); setSuccess('') }} aria-label="Dismiss message">×</button>
        </div>
      )}

      <div className="auditor-layout">
        <section className="panel scanner-panel">
          <div className="panel-heading">
            <div>
              <div className="panel-overline"><ScanSearch size={13} /> INTERACTIVE SCANNER</div>
              <h3>Regex vulnerability scan</h3>
            </div>
            <span className="scanner-tag"><span /> REGEX ENGINE</span>
          </div>

          <label className="field-label" htmlFor="regex-pattern">REGULAR EXPRESSION</label>
          <div className="regex-editor">
            <span className="regex-slash">/</span>
            <textarea
              id="regex-pattern"
              value={pattern}
              onChange={(event) => {
                setPattern(event.target.value)
                setAudit(null)
                setSuccess('')
              }}
              spellCheck="false"
              maxLength={2000}
              aria-describedby="regex-hint"
            />
            <span className="regex-slash">/</span>
          </div>
          <div className="editor-meta" id="regex-hint"><span>Max 2,000 characters · evaluated in an isolated worker</span><span>{pattern.length} / 2000</span></div>

          <div className="scanner-controls">
            <label className="select-field">
              <span className="field-label">INSPECT FIELD</span>
              <select value={targetField} onChange={(event) => setTargetField(event.target.value)}>
                <option value="url">Request URL</option>
                <option value="cookie">Cookie payload</option>
                <option value="userAgent">User-Agent</option>
              </select>
            </label>
            <button type="button" className="scan-button" onClick={() => runScan()} disabled={scanning || !pattern}>
              {scanning ? <LoaderCircle size={15} className="spin" /> : <Play size={14} fill="currentColor" />}
              {scanning ? 'SCANNING…' : 'RUN SCAN'}
            </button>
          </div>

          {audit && (
            <div className="audit-result">
              <div className={`risk-score risk-${riskTone}`}>
                <div className="risk-ring" style={{ '--risk-angle': `${audit.riskScore * 3.6}deg` }}>
                  <div><strong>{audit.riskScore}</strong><span>RISK</span></div>
                </div>
                <span className={`complexity-badge ${audit.isVulnerable ? 'complexity-danger' : 'complexity-safe'}`}>
                  {audit.isVulnerable ? <AlertTriangle size={12} /> : <Check size={12} />}
                  {complexityLabel} {audit.isVulnerable ? 'EXPONENTIAL' : 'LINEAR'}
                </span>
              </div>
              <div className="findings-panel">
                <div className="findings-title">
                  <strong>{audit.findings.length ? 'Scanner findings' : 'No vulnerabilities found'}</strong>
                  <span>{audit.findings.length} {audit.findings.length === 1 ? 'issue' : 'issues'}</span>
                </div>
                {audit.findings.length ? (
                  <ul className="findings-list">
                    {audit.findings.map((finding) => <li key={finding}><AlertTriangle size={13} /> {finding}</li>)}
                  </ul>
                ) : (
                  <div className="safe-finding"><ShieldCheck size={14} /> {audit.safeSuggestion}</div>
                )}
              </div>
              {audit.isVulnerable && (
                <div className="patch-box">
                  {linearPatch ? (
                    <>
                      <div className="patch-preview">
                        <span>PROPOSED LINEAR PATCH</span>
                        <code>/{linearPatch}/</code>
                      </div>
                      <button type="button" className="patch-button" onClick={patchAndDeploy} disabled={deploying}>
                        {deploying ? <LoaderCircle size={15} className="spin" /> : <Zap size={15} />}
                        {deploying ? 'Patching & deploying…' : 'Auto-Patch to Linear Regex & Deploy'}
                      </button>
                      <small>Review the candidate pattern above. This patch is a targeted rewrite for recognized nested quantifiers and the known wildcard rule.</small>
                    </>
                  ) : (
                    <div className="patch-unavailable">
                      <AlertTriangle size={15} />
                      <span>{audit.safeSuggestion} Automatic patching is unavailable for this pattern; edit it manually and scan again.</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
          {!audit && !scanning && (
            <div className="scanner-hint"><Code2 size={14} /> Run a scan to inspect complexity, risk, and backtracking signals.</div>
          )}
        </section>

        <aside className="panel auditor-side-panel">
          <div className="panel-overline"><Terminal size={13} /> AUDIT CONTEXT</div>
          <h3>Backtracking, contained.</h3>
          <p>Patterns are checked against GuardPulse's ReDoS heuristics. Production evaluation runs in a bounded worker thread.</p>
          <div className="side-metric">
            <div className="side-metric-icon"><Clock3 size={15} /></div>
            <div><strong>500 ms</strong><span>FAIL-OPEN WORKER LIMIT</span></div>
          </div>
          <div className="side-metric">
            <div className="side-metric-icon purple"><Shield size={15} /></div>
            <div><strong>2,000 chars</strong><span>MAXIMUM PATTERN SIZE</span></div>
          </div>
          <div className="side-callout">
            <div><Zap size={13} /> DEPLOY TIP</div>
            <span>Activating a linear rule immediately replaces the current active rule across all tenants.</span>
          </div>
          <button type="button" className="refresh-rules" onClick={loadRules} disabled={loadingRules}>
            {loadingRules ? <LoaderCircle size={14} className="spin" /> : <RefreshCw size={14} />}
            Refresh rules
          </button>
        </aside>
      </div>

      <section className="panel rules-panel">
        <div className="panel-heading">
          <div>
            <div className="panel-overline"><Shield size={13} /> FIREWALL POLICY</div>
            <h3>Deployed rules <span className="count-badge">{rules.length}</span></h3>
          </div>
          <span className="rules-caption">{rulesError ? 'ATLAS UNAVAILABLE' : 'MONGODB ATLAS · FIREWALLRULE'}</span>
        </div>
        <div className="table-scroll">
          <table className="rules-table">
            <thead>
              <tr><th>RULE NAME</th><th>PATTERN</th><th>TARGET</th><th>COMPLEXITY</th><th>STATUS</th><th>ROLLOUT</th><th>DEPLOY</th><th /></tr>
            </thead>
            <tbody>
              {loadingRules && rules.length === 0 && (
                <tr><td colSpan="8" className="table-message"><LoaderCircle size={16} className="spin" /> Loading FirewallRule documents…</td></tr>
              )}
              {!loadingRules && rulesError && (
                <tr><td colSpan="8" className="table-message">FirewallRule documents are unavailable until the Atlas connection recovers.</td></tr>
              )}
              {!loadingRules && !rulesError && rules.length === 0 && (
                <tr><td colSpan="8" className="table-message">No firewall rules found.</td></tr>
              )}
              {rules.map((rule) => (
                <tr key={rule._id}>
                  <td>
                    <div className="rule-name-cell"><span className={`rule-status-dot ${rule.isActive ? 'active' : ''}`} /><strong>{rule.name}</strong></div>
                    <small>{rule.description || 'No description'}</small>
                    {rule.rollbackReason && (
                      <span className="rollback-reason" role="status">
                        <ShieldAlert size={11} /> {rule.rollbackReason}
                      </span>
                    )}
                  </td>
                  <td><code className="pattern-chip" title={rule.pattern}>{rule.pattern}</code></td>
                  <td><span className="target-chip">{rule.targetField || 'url'}</span></td>
                  <td><span className={`table-complexity ${rule.isVulnerable ? 'vulnerable' : 'linear'}`}>{rule.complexityClass?.startsWith('O(2^n)') ? 'O(2^n)' : 'O(n)'}</span></td>
                  <td><span className={`active-status ${rule.isActive ? 'is-active' : ''}`}>{rule.isActive ? 'ACTIVE' : 'STANDBY'}</span></td>
                  <td>
                    <span className={`rollout-badge ${Number(rule.rolloutPercent ?? 100) < 100 ? 'rollout-canary' : 'rollout-global'}`}>
                      {Number(rule.rolloutPercent ?? 100)}% {Number(rule.rolloutPercent ?? 100) < 100 ? 'CANARY' : 'GLOBAL'}
                    </span>
                  </td>
                  <td className="rollout-actions">
                    <button
                      type="button"
                      className="canary-deploy-button"
                      onClick={() => deployWithRollout(rule, 1)}
                      disabled={Boolean(rolloutUpdating)}
                    >
                      {rolloutUpdating === `${rule._id}-1` ? <LoaderCircle size={12} className="spin" /> : null}
                      1% Canary (Auto-Rollback)
                    </button>
                    <button
                      type="button"
                      className="global-deploy-button"
                      onClick={() => deployWithRollout(rule, 100)}
                      disabled={Boolean(rolloutUpdating)}
                    >
                      {rolloutUpdating === `${rule._id}-100` ? <LoaderCircle size={12} className="spin" /> : null}
                      100% Global Push
                    </button>
                  </td>
                  <td className="activate-cell">
                    {!rule.isActive && (
                      <button type="button" onClick={() => setActiveRule(rule)} disabled={activating === rule._id}>
                        {activating === rule._id ? <LoaderCircle size={13} className="spin" /> : <Play size={12} />}
                        Set Active Rule
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}

export default RuleAuditorTab
