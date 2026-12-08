import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  Check,
  Cookie,
  Heart,
  LoaderCircle,
  LockKeyhole,
  PackageCheck,
  RotateCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
} from 'lucide-react'
import { getTenants } from '../api/guardpulseApi'
import './StorefrontSimulator.css'

const INITIAL_URL = 'https://shopnova.demo/products/jacket?ref=newsletter_campaign_tracker_payload_v2'
const DEFAULT_COOKIE = 'shopnova_session=sn_8f24a1; consent=accepted; _ga=GA1.2.1842093.1732000000'

const products = [
  { name: 'The Weekend Jacket', detail: 'RECYCLED COTTON · SAND', price: '$148', className: 'jacket' },
  { name: 'Everyday Knit', detail: 'MERINO BLEND · OAT', price: '$96', className: 'knit' },
  { name: 'Studio Tote', detail: 'ORGANIC CANVAS · OLIVE', price: '$54', className: 'tote' },
]

const decisionLabels = {
  ALLOW: 'REQUEST VERIFIED · PAGE RENDERED',
  FAIL_OPEN_BYPASS: 'EDGE TIMEOUT · CIRCUIT BREAKER BYPASSED',
  BLOCK_403: 'REQUEST BLOCKED · BOT-FIREWALL',
  TIMEOUT_504: 'GATEWAY TIMEOUT · PAGE RENDER STALLED',
}

function StorefrontSimulator() {
  const [tenants, setTenants] = useState([])
  const [tenantId, setTenantId] = useState('')
  const [tenantError, setTenantError] = useState('')
  const [simulatedUrl, setSimulatedUrl] = useState(INITIAL_URL)
  const [userAgent, setUserAgent] = useState(() => navigator.userAgent)
  const [cookie, setCookie] = useState(DEFAULT_COOKIE)
  const [loading, setLoading] = useState(false)
  const [elapsedMs, setElapsedMs] = useState(0)
  const [decision, setDecision] = useState('')
  const [apiError, setApiError] = useState('')
  const [cookieDismissed, setCookieDismissed] = useState(false)
  const [cartCount, setCartCount] = useState(0)
  const [favorites, setFavorites] = useState([])
  const loadStartedAt = useRef(0)

  const activeTenant = tenants.find((tenant) => tenant._id === tenantId)

  useEffect(() => {
    let active = true
    getTenants()
      .then((items) => {
        if (!active) return
        setTenants(items)
        const preferredTenant = items.find((tenant) => tenant.siteKey === 'gp_live_shopnova_01')
        setTenantId(preferredTenant?._id || items[0]?._id || '')
      })
      .catch((error) => {
        if (active) setTenantError(error.message)
      })

    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!loading) return undefined

    const timerId = window.setInterval(() => {
      setElapsedMs(Math.floor(performance.now() - loadStartedAt.current))
    }, 16)
    return () => window.clearInterval(timerId)
  }, [loading])

  const updateTenant = (nextTenantId) => {
    const nextTenant = tenants.find((tenant) => tenant._id === nextTenantId)
    setTenantId(nextTenantId)
    if (!nextTenant?.domain) return

    setSimulatedUrl((currentUrl) => {
      try {
        const parsedUrl = new URL(currentUrl)
        if (['shopnova.demo', 'finpulse.demo'].includes(parsedUrl.hostname)) {
          parsedUrl.hostname = nextTenant.domain
          return parsedUrl.toString()
        }
      } catch {
        return currentUrl
      }
      return currentUrl
    })
  }

  const reloadCustomerPage = async () => {
    if (!activeTenant || loading) return

    setDecision('')
    setApiError('')
    setCookieDismissed(false)
    setLoading(true)
    loadStartedAt.current = performance.now()
    setElapsedMs(0)

    try {
      await new Promise((resolve) => window.requestAnimationFrame(resolve))
      const response = await fetch('/api/gatekeeper/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          siteKey: activeTenant.siteKey,
          url: simulatedUrl,
          cookie,
          userAgent,
        }),
      })
      const payload = await response.json()

      if (response.status === 200 && ['ALLOW', 'FAIL_OPEN_BYPASS'].includes(payload.decision)) {
        setDecision(payload.decision)
      } else if (response.status === 403 && payload.decision === 'BLOCK_403') {
        setDecision('BLOCK_403')
      } else if (response.status === 504 && payload.decision === 'TIMEOUT_504') {
        setDecision('TIMEOUT_504')
      } else {
        throw new Error(payload.error || `Gatekeeper verification failed with status ${response.status}.`)
      }
    } catch (error) {
      setApiError(error.message)
    } finally {
      setElapsedMs(Math.floor(performance.now() - loadStartedAt.current))
      setLoading(false)
    }
  }

  const useLongUrlPreset = () => {
    setSimulatedUrl(`https://${activeTenant?.domain || 'shopnova.demo'}/products/jacket?${'a'.repeat(20000)}`)
    setDecision('')
    setApiError('')
  }

  const toggleFavorite = (name) => {
    setFavorites((current) => current.includes(name)
      ? current.filter((item) => item !== name)
      : [...current, name])
  }

  const isFullStorefront = decision === 'ALLOW' || decision === 'FAIL_OPEN_BYPASS'

  return (
    <div className="simulator-stack">
      <section className="simulator-panel" aria-label="Customer page controls">
        <div className="simulator-panel-heading">
          <div>
            <div className="simulator-kicker"><span /> CUSTOMER PAGE SIMULATOR <i>/</i> SYNCHRONOUS HEAD EMBED</div>
            <h2>See what your customers see.</h2>
            <p>Replay a real Gatekeeper check against the selected tenant before the storefront can paint.</p>
          </div>
          <span className="simulator-tenant-badge"><ShieldCheck size={14} /> GUARDPULSE EDGE</span>
        </div>

        <div className="simulator-controls">
          <label className="simulator-field simulator-tenant-field">
            <span>PROTECTED TENANT</span>
            <select value={tenantId} onChange={(event) => updateTenant(event.target.value)} disabled={!tenants.length || loading}>
              {tenants.map((tenant) => (
                <option value={tenant._id} key={tenant._id}>
                  {tenant.siteKey === 'gp_live_shopnova_01' ? 'ShopNova' : tenant.siteKey === 'gp_live_finpulse_02' ? 'FinPulse' : tenant.siteName}
                </option>
              ))}
            </select>
          </label>
          <label className="simulator-field simulator-url-field">
            <span>SIMULATED CUSTOMER URL</span>
            <input value={simulatedUrl} onChange={(event) => setSimulatedUrl(event.target.value)} spellCheck="false" />
          </label>
          <label className="simulator-field">
            <span>USER-AGENT</span>
            <input value={userAgent} onChange={(event) => setUserAgent(event.target.value)} spellCheck="false" />
          </label>
          <label className="simulator-field">
            <span>DOCUMENT.COOKIE</span>
            <input value={cookie} onChange={(event) => setCookie(event.target.value)} spellCheck="false" />
          </label>
        </div>

        <div className="simulator-controls-footer">
          <div className="simulator-embed-snippet">
            <span className="snippet-indicator"><i /><i /><i /></span>
            <code>&lt;script src="https://guardpulse.onrender.com/gatekeeper.js?siteKey={activeTenant?.siteKey || '…'}"&gt;&lt;/script&gt;</code>
            <span className="snippet-sync">SYNC · HEAD</span>
          </div>
          <div className="simulator-buttons">
            <button type="button" className="long-url-button" onClick={useLongUrlPreset} disabled={loading}>
              <ShieldAlert size={14} /> Simulate Malicious/Long URL (No =)
            </button>
            <button type="button" className="reload-customer-button" onClick={reloadCustomerPage} disabled={!activeTenant || loading}>
              {loading ? <LoaderCircle size={15} className="spin" /> : <RotateCw size={15} />}
              {loading ? 'CHECKING EDGE…' : 'RELOAD CUSTOMER PAGE'}
            </button>
          </div>
        </div>
        {tenantError && (
          <div className="simulator-error" role="alert">
            <ShieldAlert size={15} /> Could not load tenant settings: {tenantError}
          </div>
        )}
      </section>

      <section className="customer-browser" aria-label="Simulated customer browser">
        <div className="customer-browser-chrome">
          <div className="customer-browser-dots"><i /><i /><i /></div>
          <div className="customer-browser-url">
            <LockKeyhole size={13} />
            <span>{simulatedUrl || 'Enter a customer URL'}</span>
          </div>
          <div className="customer-browser-security"><ShieldCheck size={13} /> {activeTenant?.domain || 'EDGE PROTECTED'}</div>
        </div>

        <div className={`customer-viewport ${decision === 'BLOCK_403' || decision === 'TIMEOUT_504' ? 'customer-viewport-system-page' : ''}`}>
          {loading && (
            <div className="render-block-overlay" role="status" aria-live="polite">
              <div className="render-block-card">
                <span className="render-block-icon"><LoaderCircle size={23} className="spin" /></span>
                <span className="render-block-label">SYNCHRONOUS SCRIPT · HTML HEAD</span>
                <h3>Render-Blocked on <code>&lt;head&gt;</code> script</h3>
                <p>Waiting for <code>guardpulse.onrender.com/gatekeeper.js</code>...</p>
                <div className="render-stopwatch"><span /> {elapsedMs.toLocaleString()} <small>ms</small></div>
                <span className="render-block-footnote">The browser cannot paint the customer page until this inline WAF check returns.</span>
              </div>
            </div>
          )}

          {!loading && !decision && !apiError && (
            <div className="customer-empty-state">
              <span><RotateCw size={20} /></span>
              <strong>Customer page ready to load</strong>
              <p>Reload the page to run its synchronous GuardPulse check.</p>
            </div>
          )}

          {!loading && apiError && (
            <div className="customer-error-page" role="alert">
              <ShieldAlert size={27} />
              <span>GATEKEEPER REQUEST FAILED</span>
              <h3>Customer page could not be verified.</h3>
              <p>{apiError}</p>
              <button type="button" onClick={reloadCustomerPage}>Try again <ArrowRight size={14} /></button>
            </div>
          )}

          {!loading && decision === 'BLOCK_403' && (
            <div className="firewall-page">
              <div className="firewall-shield"><ShieldAlert size={36} /></div>
              <span className="customer-page-eyebrow">GUARDPULSE BOT-FIREWALL <i /></span>
              <h2>403 Blocked by<br />GuardPulse Bot-Firewall</h2>
              <p>This request matched an active security rule. The customer storefront was not rendered.</p>
              <div className="firewall-reference"><span>DECISION</span><strong>BLOCK_403</strong><i /> <span>REQUEST DENIED AT THE EDGE</span></div>
            </div>
          )}

          {!loading && decision === 'TIMEOUT_504' && (
            <div className="timeout-page">
              <span className="timeout-code">504 <i>GATEWAY TIMEOUT</i></span>
              <h2>504 Gateway Timeout — Host Website Frozen by Inline WAF ReDoS Saturation</h2>
              <p className="timeout-lede">Inline WAF ReDoS saturation stalled the synchronous <code>&lt;head&gt;</code> script before the browser could render this page.</p>
              <div className="timeout-diagnostic">
                <div><span className="timeout-pulse" /> EDGE WORKER <strong>CPU SATURATED</strong></div>
                <div><span>RENDER STATUS</span><strong>BLOCKED BY INLINE SCRIPT</strong></div>
                <div><span>HTTP RESPONSE</span><strong>504 · GATEWAY TIMEOUT</strong></div>
              </div>
              <span className="timeout-footnote">A fail-closed policy keeps the check in the critical rendering path.</span>
            </div>
          )}

          {!loading && isFullStorefront && (
            <div className="shopnova-page">
              {decision === 'FAIL_OPEN_BYPASS' && (
                <div className="fail-open-diagnostic" role="status">
                  <ShieldAlert size={15} />
                  <strong>GuardPulse WAF Timed Out (&gt;500ms) — Fail-Open Circuit Breaker Kept Site Online!</strong>
                  <span>FAIL_OPEN_BYPASS</span>
                </div>
              )}
              <div className="shopnova-promo">A BETTER FIT FOR EVERY DAY <i>✳</i> FREE SHIPPING ON ORDERS OVER $100</div>
              <header className="shopnova-header">
                <button type="button" className="shopnova-menu" aria-label="Menu"><span /><span /></button>
                <a className="shopnova-wordmark" href="#shopnova-home">shopnova<span>®</span></a>
                <nav aria-label="ShopNova catalog"><a href="#shopnova-collection">NEW ARRIVALS</a><a href="#shopnova-collection">WOMEN</a><a href="#shopnova-collection">MEN</a><a href="#shopnova-collection">OUR STORY</a></nav>
                <div className="shopnova-actions">
                  <button type="button" aria-label="Search"><Search size={17} /></button>
                  <button type="button" aria-label="Favorites"><Heart size={17} /></button>
                  <button type="button" aria-label={`Shopping bag, ${cartCount} items`} className="shopnova-bag"><ShoppingBag size={17} /><span>{cartCount}</span></button>
                </div>
              </header>

              <main id="shopnova-home">
                <section className="shopnova-hero">
                  <div className="shopnova-hero-copy">
                    <span className="shopnova-eyebrow"><Sparkles size={13} /> THE NEW SEASON, MADE YOURS</span>
                    <h1>Good things<br />are <em>in season.</em></h1>
                    <p>Easy layers. Better basics. The pieces you reach for, made with a little more thought.</p>
                    <a href="#shopnova-collection" className="shopnova-cta">SHOP NEW ARRIVALS <ArrowRight size={14} /></a>
                    <div className="shopnova-rating"><span><Star size={12} fill="currentColor" /><Star size={12} fill="currentColor" /><Star size={12} fill="currentColor" /><Star size={12} fill="currentColor" /><Star size={12} fill="currentColor" /></span> 4.9 / 5 · Loved by 12,000+ customers</div>
                  </div>
                  <div className="shopnova-hero-art" aria-label="Editorial illustration of the new collection">
                    <div className="hero-art-sun" /><div className="hero-art-ribbon" /><div className="hero-art-coat"><i /><b /></div>
                    <span>FIELD NOTES<br />NO. 08 — AUTUMN</span>
                  </div>
                </section>

                <section className="shopnova-collection" id="shopnova-collection">
                  <div className="shopnova-collection-heading"><div><span className="shopnova-eyebrow">JUST LANDED</span><h2>New favorites, already.</h2></div><a href="#shopnova-collection">VIEW ALL <ArrowRight size={13} /></a></div>
                  <div className="shopnova-products">
                    {products.map((product) => (
                      <article className="shopnova-product" key={product.name}>
                        <div className={`shopnova-product-art art-${product.className}`}>
                          <span className="product-new-tag">JUST IN</span>
                          <button type="button" aria-label={`${favorites.includes(product.name) ? 'Remove' : 'Add'} ${product.name} ${favorites.includes(product.name) ? 'from' : 'to'} favorites`} onClick={() => toggleFavorite(product.name)}>
                            <Heart size={16} fill={favorites.includes(product.name) ? 'currentColor' : 'none'} />
                          </button>
                          <div className="product-silhouette"><i /><b /></div>
                        </div>
                        <div className="shopnova-product-info"><div><span>{product.detail}</span><strong>{product.name}</strong></div><b>{product.price}</b></div>
                        <button type="button" className="shopnova-add-button" onClick={() => setCartCount((count) => count + 1)}>ADD TO BAG <span>+</span></button>
                      </article>
                    ))}
                  </div>
                </section>
              </main>
              <footer className="shopnova-footer"><span>GOOD DESIGN. BETTER EVERYDAY.</span><span>© SHOPNOVA 2026</span><span><PackageCheck size={13} /> THOUGHTFUL SHIPPING, ALWAYS</span></footer>

              {decision === 'ALLOW' && !cookieDismissed && (
                <div className="shopnova-cookie-banner" role="dialog" aria-label="GuardPulse GDPR Cookie-Consent Banner">
                  <span className="shopnova-cookie-icon"><Cookie size={18} /></span>
                  <div><span className="cookie-banner-brand"><ShieldCheck size={12} /> GUARDPULSE CONSENT MANAGER</span><strong>Cookies make this feel like your kind of shop.</strong><p>We use cookies to keep your bag ready and make your ShopNova experience better.</p></div>
                  <button type="button" className="shopnova-cookie-accept" onClick={() => setCookieDismissed(true)}><Check size={13} /> ACCEPT ALL</button>
                </div>
              )}
            </div>
          )}
        </div>
        <footer className="customer-browser-status">
          <span>{loading ? <><i className="status-loading-dot" /> WAITING FOR EDGE RESPONSE</> : decision ? <><i className={`decision-dot decision-${decision.toLowerCase()}`} /> {decisionLabels[decision]}</> : apiError ? 'GATEKEEPER UNAVAILABLE' : 'CUSTOMER PREVIEW · AWAITING PAGE LOAD'}</span>
          <span>{loading ? `${elapsedMs.toLocaleString()} ms` : `${activeTenant?.siteName || 'TENANT'} · ${activeTenant?.failMode || '—'}`}</span>
        </footer>
      </section>
    </div>
  )
}

export default StorefrontSimulator
