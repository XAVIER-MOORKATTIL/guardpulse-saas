import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  Cpu,
  Globe,
  LoaderCircle,
  Radio,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Zap,
} from 'lucide-react'
import { getRules } from '../api/guardpulseApi'
import './HyperscaleFleetTab.css'

const EDGE_POPS = [
  'IAD Virginia',
  'LHR London',
  'FRA Frankfurt',
  'BOM Mumbai',
  'SIN Singapore',
  'NRT Tokyo',
  'SYD Sydney',
  'GRU São Paulo',
  'ORD Chicago',
  'SJC San Jose',
  'CDG Paris',
  'DXB Dubai',
]

const SITE_SCALES = {
  standard: { websites: 50_000, requestsPerMinute: 1_000_000 },
  hyperscale: { websites: 5_000_000, requestsPerMinute: 90_000_000 },
}

const numberFormat = new Intl.NumberFormat('en-US')

function isVulnerableRule(rule) {
  return rule?.isVulnerable === true || String(rule?.complexityClass || '').includes('2^n')
}

function HyperscaleFleetTab() {
  const [activeRule, setActiveRule] = useState(null)
  const [loadingRule, setLoadingRule] = useState(true)
  const [ruleError, setRuleError] = useState('')
  const [customerScale, setCustomerScale] = useState('hyperscale')
  const [deploymentStrategy, setDeploymentStrategy] = useState('global')
  const [headShield, setHeadShield] = useState('disabled')
  const [phase, setPhase] = useState('idle')
  const [simulationMessage, setSimulationMessage] = useState('')
  const transitionTimeout = useRef(null)

  const loadActiveRule = async () => {
    setLoadingRule(true)
    try {
      const rules = await getRules()
      setActiveRule(rules.find((rule) => rule.isActive) || null)
      setRuleError('')
    } catch (error) {
      setRuleError(error.message)
      setActiveRule(null)
    } finally {
      setLoadingRule(false)
    }
  }

  useEffect(() => {
    loadActiveRule()
    const intervalId = window.setInterval(loadActiveRule, 30_000)
    return () => {
      window.clearInterval(intervalId)
      if (transitionTimeout.current) window.clearTimeout(transitionTimeout.current)
    }
  }, [])

  const vulnerable = isVulnerableRule(activeRule)
  const scale = SITE_SCALES[customerScale]
  const sites = scale.websites
  const requestsPerSecond = scale.requestsPerMinute / 60
  const isFailure = phase === 'global-saturated' || phase === 'global-retry-storm' || phase === 'control-starved'
  const isCanary = phase === 'canary-isolated'
  const isRecovered = phase === 'recovered'
  const headShieldEnabled = headShield === 'enabled'

  const fleetMetrics = useMemo(() => {
    let cpuPercent = vulnerable ? (customerScale === 'hyperscale' ? 32 : 18) : (customerScale === 'hyperscale' ? 24 : 14)
    let retryMultiplier = 1
    let frozenSites = 0

    if (isFailure) {
      cpuPercent = 100
      retryMultiplier = phase === 'global-saturated' ? 1 : 8.4
      frozenSites = headShieldEnabled ? 0 : Math.round(sites * (customerScale === 'hyperscale' ? 0.82 : 0.56))
    } else if (isCanary) {
      cpuPercent = 14
      retryMultiplier = 1.02
    } else if (isRecovered) {
      cpuPercent = customerScale === 'hyperscale' ? 24 : 14
    }

    return {
      onlineSites: sites - frozenSites,
      frozenSites,
      cpuPercent,
      retryMultiplier,
    }
  }, [customerScale, headShieldEnabled, isCanary, isFailure, isRecovered, phase, sites, vulnerable])

  const popStatus = (index) => {
    if (isCanary) return index < 2 ? 'CANARY ISOLATED' : 'HEALTHY'
    if (phase === 'global-saturated') return 'CPU SATURATED (100%)'
    if (phase === 'global-retry-storm') return index < 8 ? 'RETRY STORM' : 'CPU SATURATED (100%)'
    if (phase === 'control-starved') return index < 10 ? 'RETRY STORM' : 'CPU SATURATED (100%)'
    return 'HEALTHY'
  }

  const clearTransition = () => {
    if (transitionTimeout.current) {
      window.clearTimeout(transitionTimeout.current)
      transitionTimeout.current = null
    }
  }

  const simulateTrafficWave = () => {
    if (!activeRule) return
    clearTransition()

    if (!vulnerable) {
      setPhase('safe')
      setSimulationMessage(`${activeRule.name} is O(n) linear: the traffic wave stays within a healthy edge envelope.`)
      return
    }

    if (deploymentStrategy === 'canary') {
      setPhase('canary-isolated')
      setSimulationMessage('Canary circuit breaker tripped. The 1% ring is isolated before the vulnerable rule reaches the global fleet.')
      return
    }

    setPhase('global-saturated')
    setSimulationMessage('Global sync pushed the O(2^n) rule to every POP. Edge workers are saturating; retry pressure is building.')
    transitionTimeout.current = window.setTimeout(() => {
      setPhase('global-retry-storm')
      setSimulationMessage('Retries are amplifying the traffic wave. The inline head check is now blocking customer rendering.')
    }, 900)
  }

  const attemptEmergencyRollback = () => {
    if (!activeRule) return
    clearTransition()

    if (!vulnerable || deploymentStrategy === 'canary') {
      setPhase('recovered')
      setSimulationMessage(
        vulnerable
          ? 'Canary Auto-Rollback isolated the ring and recovered the fleet immediately.'
          : 'The active O(n) linear rule keeps the control plane responsive; rollback completed instantly.',
      )
      return
    }

    setPhase('control-starved')
    setSimulationMessage('Rollback command is queued but cannot reach saturated edge CPUs. The global control plane is starved until edge load subsides.')
  }

  const resetFleet = () => {
    clearTransition()
    setPhase('idle')
    setSimulationMessage('')
  }

  const complexityLabel = loadingRule
    ? 'SYNCING RULE'
    : ruleError
      ? 'ATLAS UNAVAILABLE'
      : activeRule
        ? vulnerable ? 'O(2^n) VULNERABLE' : 'O(n) LINEAR'
        : 'NO ACTIVE RULE'

  return (
    <div className="fleet-stack">
      <section className="fleet-intro">
        <div>
          <div className="fleet-kicker"><span /> GLOBAL EDGE SIMULATION <i>/</i> ANYCAST FLEET</div>
          <h2>Hyperscale fleet resilience</h2>
          <p>Model rule rollout behavior across a 12-POP edge fleet. Values are illustrative simulation output, not live production telemetry.</p>
        </div>
        <div className={`fleet-rule-state ${vulnerable ? 'fleet-rule-risk' : ''}`}>
          {loadingRule ? <LoaderCircle size={14} className="spin" /> : vulnerable ? <AlertTriangle size={14} /> : <ShieldCheck size={14} />}
          <span>
            <small>ACTIVE ATLAS RULE</small>
            <strong>{loadingRule ? 'Loading active rule…' : activeRule?.name || (ruleError ? 'Rule state unavailable' : 'No active rule')}</strong>
            <em>
              {complexityLabel}
              {activeRule && ` · ${Number(activeRule.rolloutPercent ?? 100)}% ROLLOUT`}
            </em>
          </span>
          <button type="button" className="fleet-refresh" onClick={loadActiveRule} disabled={loadingRule} aria-label="Refresh active rule">
            {loadingRule ? <LoaderCircle size={13} className="spin" /> : <RotateCcw size={13} />}
          </button>
        </div>
      </section>

      {ruleError && (
        <div className="fleet-message fleet-message-error" role="alert">
          <ShieldAlert size={15} /> Could not load the active firewall rule from Atlas: {ruleError}
        </div>
      )}

      <section className="fleet-kpis" aria-label="Live fleet simulation metrics" aria-live="polite">
        <article className="fleet-kpi">
          <div className="fleet-kpi-top"><span><Globe size={15} /></span><small>01 / AVAILABILITY</small></div>
          <strong>{numberFormat.format(fleetMetrics.onlineSites)}</strong>
          <label>Websites Online</label>
          <em>of {numberFormat.format(sites)} simulated sites</em>
        </article>
        <article className={`fleet-kpi ${fleetMetrics.frozenSites ? 'fleet-kpi-danger' : ''}`}>
          <div className="fleet-kpi-top"><span><AlertTriangle size={15} /></span><small>02 / CUSTOMER IMPACT</small></div>
          <strong>{numberFormat.format(fleetMetrics.frozenSites)}</strong>
          <label>Websites Frozen / 504</label>
          <em>{headShieldEnabled && isFailure ? '200ms browser abort shield active' : 'Synchronous head render blocks'}</em>
        </article>
        <article className={`fleet-kpi ${fleetMetrics.cpuPercent >= 90 ? 'fleet-kpi-danger' : ''}`}>
          <div className="fleet-kpi-top"><span><Cpu size={15} /></span><small>03 / EDGE CAPACITY</small></div>
          <strong>{fleetMetrics.cpuPercent}<small>%</small></strong>
          <label>Global Fleet CPU</label>
          <em>{fleetMetrics.cpuPercent >= 90 ? 'Control plane may be unreachable' : 'Fleet within modeled capacity'}</em>
        </article>
        <article className={`fleet-kpi ${fleetMetrics.retryMultiplier > 1 ? 'fleet-kpi-warn' : ''}`}>
          <div className="fleet-kpi-top"><span><Activity size={15} /></span><small>04 / INGRESS</small></div>
          <strong>{numberFormat.format(Math.round(requestsPerSecond * fleetMetrics.retryMultiplier))}<small>/sec</small></strong>
          <label>Incoming Req/sec</label>
          <em>{fleetMetrics.retryMultiplier.toFixed(fleetMetrics.retryMultiplier % 1 ? 2 : 1)}x retry storm multiplier</em>
        </article>
      </section>

      <section className="panel fleet-controls">
        <div className="fleet-panel-heading">
          <div>
            <div className="panel-overline"><Radio size={13} /> SIMULATION CONFIGURATION</div>
            <h3>Traffic and deployment controls</h3>
          </div>
          <span className="fleet-sim-label"><i /> LOCAL SIMULATION</span>
        </div>

        <div className="fleet-control-grid">
          <label className="fleet-select">
            <span>CUSTOMER SCALE</span>
            <select value={customerScale} onChange={(event) => setCustomerScale(event.target.value)}>
              <option value="standard">50,000 Websites (1M req/min)</option>
              <option value="hyperscale">5,000,000 Websites (90M req/min)</option>
            </select>
          </label>
          <label className="fleet-select">
            <span>DEPLOYMENT STRATEGY</span>
            <select value={deploymentStrategy} onChange={(event) => setDeploymentStrategy(event.target.value)}>
              <option value="global">100% Instant Global Sync (2019 Cloudflare Mode)</option>
              <option value="canary">1% Canary Ring + Auto-Rollback</option>
            </select>
          </label>
          <label className="fleet-select">
            <span>BROWSER &lt;HEAD&gt; TIMEOUT SHIELD</span>
            <select value={headShield} onChange={(event) => setHeadShield(event.target.value)}>
              <option value="disabled">Disabled (Sync Render-Block)</option>
              <option value="enabled">Enabled (200ms AbortController)</option>
            </select>
          </label>
        </div>

        <div className="fleet-actions">
          <button type="button" className="fleet-action-primary" onClick={simulateTrafficWave} disabled={loadingRule || !activeRule || Boolean(ruleError)}>
            <Zap size={15} /> Simulate Traffic Wave
          </button>
          <button type="button" className="fleet-action-danger" onClick={attemptEmergencyRollback} disabled={loadingRule || !activeRule || Boolean(ruleError)}>
            <ShieldAlert size={15} /> Attempt Emergency Rollback
          </button>
          <button type="button" className="fleet-action-reset" onClick={resetFleet}>
            <RotateCcw size={14} /> Reset Fleet
          </button>
        </div>

        {simulationMessage && (
          <div className={`fleet-message ${phase === 'control-starved' || isFailure ? 'fleet-message-error' : 'fleet-message-ok'}`} role="status">
            {phase === 'control-starved' || isFailure ? <AlertTriangle size={15} /> : <ShieldCheck size={15} />}
            {simulationMessage}
          </div>
        )}
      </section>

      <section className="panel fleet-pop-panel">
        <div className="fleet-panel-heading">
          <div>
            <div className="panel-overline"><Globe size={13} /> GLOBAL ANYCAST</div>
            <h3>Global Anycast Edge POP Grid <span className="fleet-pop-count">12 NODES</span></h3>
          </div>
          <div className="fleet-legend"><span className="legend-healthy" /> HEALTHY <span className="legend-canary" /> CANARY ISOLATED <span className="legend-failure" /> DEGRADED</div>
        </div>

        <div className="fleet-pop-grid">
          {EDGE_POPS.map((pop, index) => {
            const status = popStatus(index)
            const statusClass = status === 'HEALTHY'
              ? 'healthy'
              : status === 'CANARY ISOLATED'
                ? 'canary'
                : status.startsWith('CPU')
                  ? 'saturated'
                  : 'retry'
            return (
              <article className={`fleet-pop-node pop-${statusClass}`} key={pop}>
                <div className="fleet-pop-top"><span className="fleet-pop-dot" /><span>POP-{String(index + 1).padStart(2, '0')}</span><small>{status}</small></div>
                <strong>{pop}</strong>
                <div className="fleet-pop-load"><i style={{ width: `${status === 'HEALTHY' ? 19 : statusClass === 'canary' ? 100 : statusClass === 'saturated' ? 100 : 94}%` }} /></div>
              </article>
            )
          })}
        </div>

        <div className="fleet-pop-footnote">
          <ShieldCheck size={13} />
          <span>Fleet state follows the selected traffic scenario and the active rule fetched from <code>/api/rules</code>.</span>
          <span className="fleet-state-indicator">{loadingRule ? 'SYNCING' : ruleError ? 'STALE / ERROR' : 'RULE SYNCED'}</span>
        </div>
      </section>
    </div>
  )
}

export default HyperscaleFleetTab
