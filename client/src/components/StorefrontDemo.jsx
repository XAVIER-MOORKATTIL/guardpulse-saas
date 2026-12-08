import { useEffect, useState } from 'react'
import {
  ArrowRight,
  Check,
  Cookie,
  Heart,
  LoaderCircle,
  LockKeyhole,
  Minus,
  Plus,
  ShieldCheck,
  ShieldAlert,
  ShoppingBag,
  Sparkles,
  Star,
} from 'lucide-react'
import { getTenants } from '../api/guardpulseApi'

const products = [
  { name: 'Cloud-knit cardigan', category: 'EVERYDAY LAYERS', price: 88, color: 'sand', initials: '01', swatches: ['#c5ad91', '#62705e', '#d2c8bc'] },
  { name: 'The weekender tote', category: 'MADE TO MOVE', price: 64, color: 'sage', initials: '02', swatches: ['#53675e', '#b88064', '#283848'] },
  { name: 'Linen studio set', category: 'SLOW MORNINGS', price: 112, color: 'rose', initials: '03', swatches: ['#bc8f8a', '#8e9b86', '#d0bb9d'] },
]

function StorefrontDemo() {
  const [tenants, setTenants] = useState([])
  const [tenantId, setTenantId] = useState('')
  const [error, setError] = useState('')
  const [quantities, setQuantities] = useState({})
  const [dismissedBanner, setDismissedBanner] = useState(false)
  const activeTenant = tenants.find((tenant) => tenant._id === tenantId) || tenants[0]

  useEffect(() => {
    getTenants()
      .then((items) => {
        setTenants(items)
        setTenantId(items[0]?._id || '')
      })
      .catch((requestError) => setError(requestError.message))
  }, [])

  useEffect(() => {
    setDismissedBanner(false)
  }, [tenantId])

  const changeQuantity = (index, delta) => {
    setQuantities((current) => {
      const next = Math.max(0, (current[index] || 0) + delta)
      return { ...current, [index]: next }
    })
  }
  const cartCount = Object.values(quantities).reduce((total, count) => total + count, 0)
  const cartTotal = products.reduce((total, product, index) => total + product.price * (quantities[index] || 0), 0)
  const showCookieBanner = activeTenant?.cookieBannerEnabled && !dismissedBanner

  return (
    <div className="storefront-shell">
      <div className="demo-toolbar">
        <div className="demo-toolbar-title"><span className="demo-live-dot" /> LIVE CUSTOMER STOREFRONT <span className="demo-divider">/</span> GUARDPULSE PREVIEW</div>
        <label className="demo-tenant-select">
          <span>PREVIEW TENANT</span>
          <select value={activeTenant?._id || ''} onChange={(event) => setTenantId(event.target.value)} disabled={!tenants.length}>
            {tenants.map((tenant) => <option value={tenant._id} key={tenant._id}>{tenant.siteName}</option>)}
          </select>
        </label>
      </div>
      {error && <div className="inline-error" role="alert"><ShieldAlert size={15} /><span>Storefront preview could not load tenant settings: {error}</span></div>}

      <div className="storefront-browser">
        <div className="browser-chrome">
          <div className="browser-controls"><i /><i /><i /></div>
          <div className="browser-address"><LockKeyhole size={12} /> {activeTenant?.domain || 'shopnova.demo'} <span>/</span></div>
          <div className="browser-protected"><ShieldCheck size={13} /> PROTECTED BY GUARDPULSE</div>
        </div>
        <div className="storefront-page">
          <div className="shop-announcement">A LITTLE SOMETHING FOR YOUR EVERYDAY <span>✦</span> COMPLIMENTARY SHIPPING OVER $100</div>
          <header className="shop-header">
            <button type="button" className="shop-menu" aria-label="Open menu"><span /><span /></button>
            <div className="shop-brand">morrow<span>.</span></div>
            <nav className="shop-nav"><a href="#collection">NEW IN</a><a href="#collection">CLOTHING</a><a href="#collection">OBJECTS</a><a href="#collection">OUR STORY</a></nav>
            <div className="shop-actions"><button type="button" aria-label="Favorites"><Heart size={17} /></button><button type="button" className="shop-bag" aria-label={`Shopping bag, ${cartCount} items`}><ShoppingBag size={17} /><span>{cartCount}</span></button></div>
          </header>
          <section className="shop-hero">
            <div className="shop-hero-copy">
              <span className="shop-eyebrow"><Sparkles size={12} /> MADE FOR THE IN-BETWEEN</span>
              <h1>Find your<br /><em>everyday</em> good.</h1>
              <p>Thoughtful pieces for all the little moments that make a life. Made slowly, worn often.</p>
              <a href="#collection" className="shop-cta">EXPLORE THE COLLECTION <ArrowRight size={14} /></a>
              <div className="shop-rating"><span><Star size={12} fill="currentColor" /><Star size={12} fill="currentColor" /><Star size={12} fill="currentColor" /><Star size={12} fill="currentColor" /><Star size={12} fill="currentColor" /></span> 4.9 from 2,400+ kind humans</div>
            </div>
            <div className="shop-hero-art" aria-label="Abstract editorial product art">
              <div className="art-sun" />
              <div className="art-orbit orbit-one" />
              <div className="art-orbit orbit-two" />
              <div className="art-vase"><span /></div>
              <div className="art-caption">OBJECTS FOR<br />SLOWER LIVING</div>
              <div className="art-number">N° 014</div>
            </div>
          </section>
          <section className="shop-collection" id="collection">
            <div className="collection-heading"><div><span className="shop-eyebrow">THE GOOD THINGS</span><h2>Considered, not complicated.</h2></div><a href="#collection">SHOP ALL <ArrowRight size={13} /></a></div>
            <div className="product-grid">
              {products.map((product, index) => (
                <article className="product-card" key={product.name}>
                  <div className={`product-art product-${product.color}`}>
                    <span className="product-number">{product.initials}</span>
                    <button type="button" className="product-favorite" aria-label={`Favorite ${product.name}`}><Heart size={15} /></button>
                    <div className="product-shape"><i /><b /></div>
                    <div className="product-swatches">{product.swatches.map((color) => <i key={color} style={{ backgroundColor: color }} />)}</div>
                  </div>
                  <div className="product-info"><div><span>{product.category}</span><strong>{product.name}</strong></div><b>${product.price}</b></div>
                  <div className="product-buy">
                    <span>In stock · Ships in 1–2 days</span>
                    {(quantities[index] || 0) > 0 ? (
                      <div className="quantity-control">
                        <button type="button" onClick={() => changeQuantity(index, -1)} aria-label={`Remove one ${product.name}`}><Minus size={12} /></button>
                        <span>{quantities[index]}</span>
                        <button type="button" onClick={() => changeQuantity(index, 1)} aria-label={`Add one ${product.name}`}><Plus size={12} /></button>
                      </div>
                    ) : (
                      <button type="button" className="add-button" onClick={() => changeQuantity(index, 1)}>QUICK ADD <Plus size={12} /></button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </section>
          <footer className="shop-footer"><span>MADE WITH INTENTION, WORN WITH EASE.</span><span>© MORROW STUDIO 2025</span></footer>
        </div>
      </div>

      {showCookieBanner && !dismissedBanner && (
        <div className="cookie-banner">
          <div className="cookie-icon"><Cookie size={17} /></div>
          <div><strong>A note about cookies</strong><span>We use cookies to keep your experience lovely and your cart right where you left it.</span></div>
          <button type="button" className="cookie-accept" onClick={() => setDismissedBanner(true)}><Check size={13} /> GOT IT</button>
          <button type="button" className="cookie-close" aria-label="Dismiss cookie banner" onClick={() => setDismissedBanner(true)}>×</button>
        </div>
      )}
      {!activeTenant && !error && (
        <div className="storefront-loading"><LoaderCircle size={16} className="spin" /> Connecting preview to a tenant…</div>
      )}
      {cartCount > 0 && (
        <div className={`cart-toast ${showCookieBanner ? 'cart-toast-above-cookie' : ''}`} role="status"><ShoppingBag size={15} /><span>{cartCount} {cartCount === 1 ? 'item' : 'items'} in your bag</span><strong>${cartTotal}</strong></div>
      )}
    </div>
  )
}

export default StorefrontDemo
