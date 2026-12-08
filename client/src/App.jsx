import { lazy, Suspense, useEffect, useState } from 'react'
import {
  Activity,
  ArrowUpRight,
  CircleHelp,
  Command,
  Globe,
  LoaderCircle,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Siren,
  Store,
  TerminalSquare,
} from 'lucide-react'
import {
  getTelemetry,
  triggerKillSwitch,
} from './api/guardpulseApi'
import './App.css'

const TenantDashboard = lazy(() => import('./components/TenantDashboard'))
const RuleAuditorTab = lazy(() => import('./components/RuleAuditorTab'))
const StorefrontSimulator = lazy(() => import('./components/StorefrontSimulator'))
const HyperscaleFleetTab = lazy(() => import('./components/HyperscaleFleetTab'))

const tabs = [
  { id: 'tenants', label: '1. Tenant Embed & Telemetry', icon: Activity },
  { id: 'rules', label: '2. Regex Auditor & Rules', icon: Shield },
  { id: 'storefront', label: '3. Live Customer Storefront Demo', icon: Store },
  { id: 'hyperscale', label: '4. Hyperscale Fleet (5M Sites)', icon: Globe },
]

function App() {
  const [activeTab, setActiveTab] = useState('tenants')
  const [edgeStatus, setEdgeStatus] = useState('loading')
  const [killState, setKillState] = useState('idle')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let active = true
    const refreshStatus = async () => {
      try {
        const telemetry = await getTelemetry()
        if (active) {
          setEdgeStatus(telemetry.summary.timeoutCount > 0 ? 'risk' : 'healthy')
        }
      } catch {
        if (active) setEdgeStatus('risk')
      }
    }

    refreshStatus()
    const intervalId = window.setInterval(refreshStatus, 30000)
    return () => {
      active = false
      window.clearInterval(intervalId)
    }
  }, [])

  const handleKillSwitch = async () => {
    setKillState('loading')
    setNotice('')
    try {
      const result = await triggerKillSwitch()
      setKillState('success')
      setNotice(result.message || 'Kill switch activated. Linear safe rule is now active.')
      setEdgeStatus('healthy')
    } catch (error) {
      setKillState('error')
      setNotice(error.message)
    }
  }

  const activeTabInfo = tabs.find((tab) => tab.id === activeTab)

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#" aria-label="GuardPulse home">
          <span className="brand-mark"><ShieldCheck size={19} strokeWidth={2.2} /></span>
          <span className="brand-name">GuardPulse</span>
          <span className="brand-divider">//</span>
          <span className="brand-product">Inline WAF &amp; Cookie SaaS</span>
        </a>
        <div className="topbar-actions">
          <div className={`edge-pill edge-${edgeStatus}`} role="status">
            <span className="edge-dot" />
            {edgeStatus === 'risk' ? 'CASCADE OUTAGE RISK' : edgeStatus === 'loading' ? 'CHECKING EDGE' : 'HEALTHY'}
          </div>
          <button
            type="button"
            className="kill-button"
            onClick={handleKillSwitch}
            disabled={killState === 'loading'}
          >
            {killState === 'loading'
              ? <LoaderCircle size={15} className="spin" />
              : <Siren size={15} />}
            <span>GLOBAL KILL SWITCH</span>
          </button>
        </div>
      </header>

      <main className="workspace">
        <section className="page-heading">
          <div>
            <div className="eyebrow"><span className="eyebrow-line" /> SECURITY OPERATIONS CENTER</div>
            <h1>Edge control, <span>in real time.</span></h1>
            <p>Monitor tenant protection, tune your rules, and keep every request moving.</p>
          </div>
          <div className="workspace-meta">
            <div className="meta-icon"><Command size={15} /></div>
            <div><span className="meta-label">WORKSPACE</span><strong>Production / Global</strong></div>
            <ArrowUpRight size={14} className="meta-arrow" />
          </div>
        </section>

        <nav className="tab-bar" aria-label="Security operations sections">
          {tabs.map(({ id, label, icon: Icon }) => (
            <button
              type="button"
              key={id}
              className={`tab-button ${activeTab === id ? 'active' : ''}`}
              onClick={() => setActiveTab(id)}
              aria-current={activeTab === id ? 'page' : undefined}
            >
              <Icon size={16} strokeWidth={1.8} />
              <span>{label}</span>
            </button>
          ))}
          <div className="tab-spacer" />
          <div className="environment-tag"><span /> LIVE ENVIRONMENT</div>
        </nav>

        {notice && (
          <div className={`notice notice-${killState}`} role="status">
            {killState === 'error' ? <ShieldAlert size={16} /> : <ShieldCheck size={16} />}
            <span>{notice}</span>
            <button type="button" onClick={() => setNotice('')} aria-label="Dismiss notification">×</button>
          </div>
        )}

        <section className="tab-content" aria-label={activeTabInfo?.label}>
          <Suspense fallback={<div className="tab-loading"><LoaderCircle size={17} className="spin" /> Loading workspace…</div>}>
            {activeTab === 'tenants' && <TenantDashboard />}
            {activeTab === 'rules' && <RuleAuditorTab />}
            {activeTab === 'storefront' && <StorefrontSimulator />}
            {activeTab === 'hyperscale' && <HyperscaleFleetTab />}
          </Suspense>
        </section>

        <footer className="app-footer">
          <span><span className="footer-live-dot" /> GUARDPULSE EDGE <b>v1.8.4</b></span>
          <span><TerminalSquare size={13} /> All systems observable <i /> <CircleHelp size={13} /> Docs</span>
        </footer>
      </main>
    </div>
  )
}

export default App
