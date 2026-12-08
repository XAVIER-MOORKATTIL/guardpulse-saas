import { useEffect, useMemo, useState } from 'react'
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  Check,
  Clipboard,
  Clock3,
  Cpu,
  Gauge,
  LoaderCircle,
  ShieldAlert,
  ShieldCheck,
  Users,
} from 'lucide-react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { getTelemetry, getTenants, updateTenantFailMode } from '../api/guardpulseApi'

const EMBED_BASE = 'https://guardpulse.onrender.com/gatekeeper.js?siteKey='

function TenantDashboard() {
  const [tenants, setTenants] = useState([])
  const [telemetry, setTelemetry] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [updatingTenant, setUpdatingTenant] = useState('')
  const [copied, setCopied] = useState(false)
  const [copyError, setCopyError] = useState('')

  const refresh = async () => {
    setLoadError('')
    setLoading(true)
    try {
      const [tenantData, telemetryData] = await Promise.all([getTenants(), getTelemetry()])
      setTenants(tenantData)
      setTelemetry(telemetryData)
    } catch (error) {
      setLoadError(error.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    refresh()
  }, [])

  const chartData = useMemo(() => {
    const logs = telemetry?.logs || []
    return [...logs].reverse().map((log) => ({
      time: new Date(log.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      latency: Number(log.latencyMs || 0),
      cpu: Number(log.peakCpuPercent || 0),
    }))
  }, [telemetry])

  const summary = telemetry?.summary
  const kpis = [
    { label: 'Total Gatekeeper Checks', value: summary?.totalRequests ?? '—', icon: Activity, tone: 'blue', note: 'Last 30 edge events' },
    { label: '504 Cascade Timeouts', value: summary?.timeoutCount ?? '—', icon: ShieldAlert, tone: 'red', note: 'Render-blocking timeouts' },
    { label: 'Fail-Open Bypasses', value: summary?.failOpenCount ?? '—', icon: ShieldCheck, tone: 'amber', note: 'Requests kept moving' },
    { label: 'Avg Latency', value: summary ? `${summary.averageLatencyMs} ms` : '—', icon: Gauge, tone: 'green', note: 'Across recent checks' },
  ]

  const handleFailModeChange = async (tenant) => {
    const failMode = tenant.failMode === 'FAIL_OPEN' ? 'FAIL_CLOSED' : 'FAIL_OPEN'
    setUpdatingTenant(tenant._id)
    setLoadError('')
    try {
      const updatedTenant = await updateTenantFailMode(tenant._id, failMode)
      setTenants((current) => current.map((item) => item._id === tenant._id ? updatedTenant : item))
    } catch (error) {
      setLoadError(error.message)
    } finally {
      setUpdatingTenant('')
    }
  }

  const copyEmbed = async () => {
    const shopNova = tenants.find((tenant) => tenant.siteKey === 'gp_live_shopnova_01')
    const siteKey = shopNova?.siteKey || 'gp_live_shopnova_01'
    const snippet = `<script src="${EMBED_BASE}${siteKey}"></script>`
    try {
      await navigator.clipboard.writeText(snippet)
      setCopied(true)
      setCopyError('')
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setCopyError('Clipboard access is unavailable. Select and copy the embed snippet manually.')
    }
  }

  return (
    <div className="dashboard-stack">
      {loadError && (
        <div className="inline-error" role="alert">
          <ShieldAlert size={16} /><span>{loadError}</span>
          <button type="button" onClick={refresh}>Retry</button>
        </div>
      )}

      <div className="section-intro">
        <div>
          <div className="section-kicker">OVERVIEW <span>/</span> TENANT TELEMETRY</div>
          <h2>Tenant operations</h2>
          <p>Manage your edge behavior and see how every request is performing.</p>
        </div>
        <div className="sync-state">
          {loading ? <LoaderCircle size={14} className="spin" /> : !loadError && <span className="sync-dot" />}
          {loading ? 'SYNCING WITH ATLAS' : loadError ? 'ATLAS UNAVAILABLE' : 'LIVE DATA · MONGODB ATLAS'}
        </div>
      </div>

      <div className="kpi-grid">
        {kpis.map(({ label, value, icon: Icon, tone, note }, index) => (
          <article className="kpi-card" key={label}>
            <div className="kpi-top">
              <span className={`kpi-icon kpi-${tone}`}><Icon size={17} /></span>
              <span className="kpi-index">0{index + 1}</span>
            </div>
            <div className="kpi-value">{value}</div>
            <div className="kpi-label">{label}</div>
            <div className="kpi-note">{note}</div>
          </article>
        ))}
      </div>

      <div className="dashboard-columns">
        <section className="panel tenants-panel">
          <div className="panel-heading">
            <div>
              <div className="panel-overline"><Users size={13} /> TENANT CONFIGURATION</div>
              <h3>Protected properties <span className="count-badge">{tenants.length}</span></h3>
            </div>
            <span className="panel-status"><i /> ATLAS CONNECTED</span>
          </div>
          {loading && tenants.length === 0 ? (
            <div className="panel-loading"><LoaderCircle className="spin" size={18} /> Loading tenant records…</div>
          ) : loadError ? (
            <div className="empty-state">Tenant records are unavailable until the Atlas connection recovers.</div>
          ) : tenants.length === 0 ? (
            <div className="empty-state">No tenants found. Check the seeded tenant data.</div>
          ) : (
            <div className="tenant-list">
              {tenants.map((tenant) => {
                const failOpen = tenant.failMode === 'FAIL_OPEN'
                return (
                  <article className="tenant-row" key={tenant._id}>
                    <div className={`tenant-avatar ${failOpen ? 'avatar-purple' : ''}`}>
                      {tenant.siteName?.slice(0, 1) || 'T'}
                    </div>
                    <div className="tenant-info">
                      <strong>{tenant.siteName}</strong>
                      <span>{tenant.domain || 'Domain not configured'} <b>·</b> <code>{tenant.siteKey}</code></span>
                    </div>
                    <div className="fail-mode-cell">
                      <div className="fail-mode-copy">
                        <strong className={failOpen ? 'mode-open' : 'mode-closed'}>
                          {tenant.failMode}
                        </strong>
                        <span>{failOpen ? 'Resilient circuit breaker' : 'Render-blocking protection'}</span>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={failOpen}
                        aria-label={`Set ${tenant.siteName} to ${failOpen ? 'fail closed' : 'fail open'}`}
                        className={`mode-switch ${failOpen ? 'switch-on' : ''}`}
                        disabled={updatingTenant === tenant._id}
                        onClick={() => handleFailModeChange(tenant)}
                      >
                        {updatingTenant === tenant._id
                          ? <LoaderCircle size={13} className="spin" />
                          : <span />}
                      </button>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </section>

        <section className="panel embed-panel">
          <div className="panel-heading">
            <div>
              <div className="panel-overline"><Clipboard size={13} /> QUICK INSTALL</div>
              <h3>Deploy the edge snippet</h3>
            </div>
            <span className="embed-step">01 / 01</span>
          </div>
          <p className="embed-description">Add this script inside the <code>&lt;head&gt;</code> of your storefront to protect incoming traffic.</p>
          <div className="code-window">
            <div className="code-window-bar"><span /><span /><span /><label>HTML · HEAD</label></div>
            <pre><code><span className="code-muted">&lt;script src=</span><span className="code-green">"https://guardpulse.onrender.com/gatekeeper.js?siteKey=gp_live_shopnova_01"</span><span className="code-muted">&gt;&lt;/script&gt;</span></code></pre>
          </div>
          <button className={`copy-button ${copied ? 'copied' : ''}`} type="button" onClick={copyEmbed}>
            {copied ? <Check size={15} /> : <Clipboard size={15} />}
            {copied ? 'COPIED TO CLIPBOARD' : 'COPY EMBED SNIPPET'}
          </button>
            {copyError && <p className="copy-error" role="alert">{copyError}</p>}
          <div className="embed-footnote"><ShieldCheck size={14} /> Served from GuardPulse edge · no build step required</div>
        </section>
      </div>

      <section className="panel chart-panel">
        <div className="panel-heading chart-heading">
          <div>
            <div className="panel-overline"><Activity size={13} /> EDGE PERFORMANCE</div>
            <h3>Latency &amp; CPU telemetry</h3>
          </div>
          <div className="chart-legend">
            <span><i className="legend-latency" /> Latency <small>ms</small></span>
            <span><i className="legend-cpu" /> CPU <small>%</small></span>
            <span className="chart-range"><Clock3 size={13} /> RECENT EVENTS</span>
          </div>
        </div>
        {chartData.length ? (
          <div className="chart-wrap">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 10, right: 8, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="latencyFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#52a6ff" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#52a6ff" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="cpuFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#b58aff" stopOpacity={0.16} />
                    <stop offset="95%" stopColor="#b58aff" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#202a36" vertical={false} />
                <XAxis dataKey="time" tick={{ fill: '#69798a', fontSize: 10 }} tickLine={false} axisLine={false} minTickGap={26} />
                <YAxis tick={{ fill: '#69798a', fontSize: 10 }} tickLine={false} axisLine={false} />
                <Tooltip
                  contentStyle={{ background: '#111923', border: '1px solid #2a3746', borderRadius: 8, color: '#e5edf6', fontSize: 12 }}
                  labelStyle={{ color: '#93a4b7', marginBottom: 4 }}
                />
                <Area type="monotone" dataKey="latency" name="Latency (ms)" stroke="#52a6ff" strokeWidth={2} fill="url(#latencyFill)" />
                <Area type="monotone" dataKey="cpu" name="CPU (%)" stroke="#b58aff" strokeWidth={1.7} fill="url(#cpuFill)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="chart-empty">
            <div className="chart-empty-icon"><Activity size={20} /></div>
            <strong>{loading ? 'Loading edge telemetry…' : loadError ? 'Telemetry unavailable' : 'Waiting for edge events'}</strong>
            <span>{loadError ? 'Reconnect to MongoDB Atlas to load recent request samples.' : 'Latency and CPU samples appear here as requests reach your gatekeeper.'}</span>
          </div>
        )}
        <div className="chart-footer">
          <span><i className="footer-event-dot" /> Source: Gatekeeper request logs</span>
          <span>{chartData.length} data points <ArrowUpRight size={12} /></span>
        </div>
      </section>

      <div className="dashboard-insight">
        <div className="insight-icon"><Cpu size={15} /></div>
        <div><strong>Adaptive edge protection</strong><span>Fail-open tenants bypass the inline check when the rule engine exceeds its circuit-breaker threshold.</span></div>
        <div className="insight-metric"><ArrowDownRight size={13} /> {summary?.peakCpuPercent ?? 0}% <small>PEAK CPU</small></div>
      </div>
    </div>
  )
}

export default TenantDashboard
