import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { AlertTriangle, CalendarClock, CheckCircle2, Clock3, Package, RefreshCw, Search } from 'lucide-react'
import { getProducts } from '../services/api'

const DAY = 86400000
const money = value => `₹ ${Number(value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const dateValue = value => value ? new Date(`${value}T00:00:00`) : null
const dateLabel = value => value ? dateValue(value).toLocaleDateString('en-IN', { day:'2-digit', month:'short', year:'numeric' }) : '—'
const todayStart = () => { const d = new Date(); d.setHours(0,0,0,0); return d }

function expiryStatus(product, today) {
  if (!product.expiry_date || Number(product.stock_quantity) <= 0) return null
  const expiry = dateValue(product.expiry_date)
  const days = Math.ceil((expiry - today) / DAY)
  if (days < 0) return { key:'expired', label:'Expired', days, tone:'expired' }
  if (days <= 7) return { key:'week', label:days === 0 ? 'Expires today' : `Within ${days} day${days===1?'':'s'}`, days, tone:'urgent' }
  if (days <= 30) return { key:'month', label:`Within ${days} days`, days, tone:'soon' }
  return { key:'safe', label:'Not due soon', days, tone:'safe' }
}

export default function ExpiryTracking() {
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('attention')
  const [search, setSearch] = useState('')
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()

  const load = useCallback(async () => {
    setLoading(true); setError('')
    try { setProducts(await getProducts()) }
    catch (e) { setError(e.message || 'Unable to load expiry information.') }
    finally { setLoading(false) }
  }, [])
  useEffect(() => { load() }, [load])
  useEffect(() => {
    const requested = searchParams.get('status')
    if (requested === 'expired') setFilter('expired')
    else if (requested === 'expiring') setFilter('attention')
    else if (requested === 'out-of-stock') setFilter('out-of-stock')
  }, [searchParams])

  const today = todayStart()
  const rows = useMemo(() => products.map(product => {
    const quantity = Number(product.stock_quantity || 0)
    if (quantity <= 0) return { product, status:{ key:'out-of-stock', label:'Out of stock', days:null, tone:'expired' } }
    return { product, status:expiryStatus(product, today) }
  }).filter(row => row.status)
    .sort((a,b) => {
      if (a.status.key === 'out-of-stock') return -1
      if (b.status.key === 'out-of-stock') return 1
      return a.status.days - b.status.days
    }), [products])
  const counts = useMemo(() => ({
    expired: rows.filter(r=>r.status.key==='expired').length,
    outOfStock: products.filter(p=>Number(p.stock_quantity || 0)<=0).length,
    week: rows.filter(r=>r.status.key==='week').length,
    month: rows.filter(r=>r.status.key==='month').length,
    total: rows.length,
  }), [rows])
  const visible = rows.filter(({product,status}) => {
    const q = search.trim().toLowerCase()
    const matchesSearch = !q || [product.name,product.brand,product.category,product.product_code].some(v=>String(v||'').toLowerCase().includes(q))
    const matchesFilter = filter==='all' || (filter==='attention' && status.key!=='safe' && status.key!=='out-of-stock') || (filter==='expired' && status.key==='expired') || (filter==='week' && status.key==='week') || (filter==='month' && status.key==='month') || (filter==='out-of-stock' && status.key==='out-of-stock')
    return matchesSearch && matchesFilter
  })

  return <div className="page-stack expiry-page">
    <div className="welcome-row">
      <div><div className="eyebrow">INVENTORY CONTROL</div><h1>Expiry tracking</h1><p>Monitor expired and soon-to-expire stock before it becomes a loss.</p></div>
      <button type="button" className="date-pill" onClick={load} disabled={loading}><RefreshCw size={15} className={loading?'dashboard-spin':''}/> Refresh inventory</button>
    </div>

    <div className="expiry-summary-grid">
      <article className="expiry-summary glass-card"><span className="expiry-summary-icon expired"><AlertTriangle size={19}/></span><small>EXPIRED STOCK ITEMS</small><strong>{loading?'—':counts.expired}</strong><span>Remove from sale immediately</span></article>
      <article className="expiry-summary glass-card"><span className="expiry-summary-icon urgent"><Clock3 size={19}/></span><small>EXPIRING IN 7 DAYS</small><strong>{loading?'—':counts.week}</strong><span>Requires urgent attention</span></article>
      <article className="expiry-summary glass-card"><span className="expiry-summary-icon soon"><CalendarClock size={19}/></span><small>EXPIRING IN 8–30 DAYS</small><strong>{loading?'—':counts.month}</strong><span>Plan stock rotation</span></article>
      <article className="expiry-summary glass-card"><span className="expiry-summary-icon safe"><Package size={19}/></span><small>TRACKED STOCK ITEMS</small><strong>{loading?'—':counts.total}</strong><span>Products with expiry dates and stock</span></article>
      <article className="expiry-summary glass-card"><span className="expiry-summary-icon expired"><AlertTriangle size={19}/></span><small>OUT OF STOCK</small><strong>{loading?'—':counts.outOfStock}</strong><span>Products with zero available quantity</span></article>
    </div>

    {error && <div className="dashboard-alert" role="alert"><AlertTriangle size={17}/><span>{error}</span><button onClick={load}>Try again</button></div>}
    <section className="panel glass-card expiry-panel">
      <div className="panel-heading"><div><h3>Expiry inventory</h3><p>Review expiry risks and products that have no available stock.</p></div><CalendarClock size={19} className="muted-icon"/></div>
      <div className="expiry-toolbar">
        <div className="product-search"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search product, brand or barcode..."/></div>
        <div className="expiry-filters">
          {[['attention','Needs attention'],['out-of-stock','Out of stock'],['expired','Expired'],['week','7 days'],['month','8–30 days'],['all','All tracked']].map(([key,label])=><button key={key} className={filter===key?'selected':''} onClick={()=>setFilter(key)}>{label}</button>)}
        </div>
      </div>
      {loading ? <div className="dashboard-empty">Checking product expiry dates…</div> : visible.length ? <div className="table-scroll"><table className="dashboard-table expiry-table"><thead><tr><th>PRODUCT</th><th>AVAILABLE STOCK</th><th>EXPIRY DATE</th><th>DAYS LEFT</th><th>STOCK VALUE</th><th>STATUS</th><th>ACTION</th></tr></thead><tbody>
        {visible.map(({product,status})=><tr key={product.id}>
          <td><div className="expiry-product-name"><b>{product.name}</b><small>{product.brand || product.category} · {product.product_code || 'No barcode'}</small></div></td>
          <td>{product.stock_quantity} {product.unit}</td><td>{dateLabel(product.expiry_date)}</td>
          <td>{status.key==='out-of-stock'?'—':status.days<0?`${Math.abs(status.days)} day${Math.abs(status.days)===1?'':'s'} overdue`:status.days===0?'Today':`${status.days} days`}</td>
          <td>{money(Number(product.purchase_price||0)*Number(product.stock_quantity||0))}</td>
          <td><span className={`expiry-status-badge ${status.tone}`}>{status.label}</span></td>
          <td><button className="expiry-action" onClick={()=>navigate(`/products?search=${encodeURIComponent(product.name)}`)}>View product</button></td>
        </tr>)}
      </tbody></table></div> : <div className="dashboard-empty expiry-empty"><CheckCircle2 size={24}/><strong>{filter==='attention'?'No expiry alerts right now':filter==='out-of-stock'?'No products are out of stock':'No matching inventory items'}</strong><span>{filter==='attention'?'No products are expired or due within the next 30 days.':filter==='out-of-stock'?'All products currently have available stock.':'Try another filter or search term.'}</span></div>}
      <div className="inventory-footer"><span>{visible.length} of {rows.length} inventory item{rows.length===1?'':'s'}</span><span>Expiry and zero-stock alerts use your saved inventory quantities and dates.</span></div>
    </section>
    <div className="expiry-guidance"><AlertTriangle size={16}/><span><b>Important:</b> Expired products are flagged for attention, but SmartDukaan does not automatically remove stock or block sales. Verify and update inventory before selling.</span></div>
  </div>
}
