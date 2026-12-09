import { useCallback, useEffect, useMemo, useState } from 'react'
import { Eye, Search, RefreshCw, ReceiptText, Download, Smartphone, X, CalendarDays, UserRound, Package, CreditCard } from 'lucide-react'
import { getSales, getSale, getSettings } from '../services/api'

const money = value => `₹ ${Number(value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const dateTime = value => value ? new Date(value).toLocaleString('en-IN') : '—'

export default function Bills() {
  const [sales, setSales] = useState([])
  const [settings, setSettings] = useState(null)
  const [selected, setSelected] = useState(null)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('ALL')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [detailLoading, setDetailLoading] = useState(false)

  const loadBills = useCallback(async () => {
    setLoading(true); setError('')
    try { setSales(await getSales(500)) }
    catch (e) { setError(e.message || 'Unable to load bills.') }
    finally { setLoading(false) }
  }, [])

  useEffect(() => { loadBills(); getSettings().then(setSettings).catch(() => setSettings(null)) }, [loadBills])

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return sales.filter(sale => {
      const matchesStatus = status === 'ALL' || String(sale.status || '').toUpperCase() === status
      const matchesSearch = !term || [sale.invoice_number, sale.customer_name, sale.payment_method, sale.id].some(v => String(v ?? '').toLowerCase().includes(term))
      return matchesStatus && matchesSearch
    })
  }, [sales, search, status])

  const openBill = async sale => {
    setDetailLoading(true); setError('')
    try { setSelected(await getSale(sale.id)) }
    catch (e) { setError(e.message || 'Unable to open bill details.') }
    finally { setDetailLoading(false) }
  }

  const receiptText = bill => {
    const shop = settings || {}
    return [shop.shop_name || 'SmartDukaan', shop.address, shop.phone ? `Phone: ${shop.phone}` : '', '', 'PURCHASE RECEIPT', `Invoice: ${bill.invoice_number || bill.id}`, `Date: ${dateTime(bill.created_at)}`, `Customer: ${bill.customer_name || 'Walk-in customer'}`, '', ...(bill.items || []).map((item, i) => `${i + 1}. ${item.product_name} × ${item.quantity} ${item.unit || ''} — ${money(item.line_total)}`), '', `Subtotal: ${money(bill.subtotal)}`, `Discount (${Number(bill.discount_percent || 0)}%): -${money(bill.discount_amount)}`, `Total: ${money(bill.total_amount)}`, `Payment: ${bill.payment_method || bill.status || '—'}`, '', 'Thank you for shopping with us!'].filter(Boolean).join('\n')
  }

  const savePdf = bill => {
    const shop = settings || {}
    const rows = (bill.items || []).map(item => `<tr><td>${escapeHtml(item.product_name)}</td><td>${escapeHtml(item.quantity)} ${escapeHtml(item.unit || '')}</td><td>${money(item.unit_price)}</td><td>${money(item.line_total)}</td></tr>`).join('')
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Receipt ${escapeHtml(bill.invoice_number || bill.id)}</title><style>body{font:13px Arial,sans-serif;color:#111;margin:24px auto;max-width:420px}h2,p{text-align:center;margin:4px 0}small{display:block;text-align:center;margin:4px 0 16px}hr{border:0;border-top:1px dashed #777;margin:12px 0}.meta{line-height:1.7}table{width:100%;border-collapse:collapse;margin:12px 0}th,td{text-align:left;padding:6px 2px;border-bottom:1px solid #ddd;font-size:11px}th:last-child,td:last-child{text-align:right}.totals div{display:flex;justify-content:space-between;padding:4px 0}.grand{font-weight:bold;font-size:16px}@media print{body{margin:0 auto}}</style></head><body><h2>${escapeHtml(shop.shop_name || 'SmartDukaan')}</h2><p>${escapeHtml(shop.address || '')}</p><small>${escapeHtml(shop.phone || '')}</small><hr><div class="meta">Invoice: ${escapeHtml(bill.invoice_number || bill.id)}<br>Date: ${escapeHtml(dateTime(bill.created_at))}<br>Customer: ${escapeHtml(bill.customer_name || 'Walk-in customer')}</div><table><thead><tr><th>Item</th><th>Qty</th><th>Rate</th><th>Total</th></tr></thead><tbody>${rows}</tbody></table><div class="totals"><div><span>Subtotal</span><b>${money(bill.subtotal)}</b></div><div><span>Discount (${Number(bill.discount_percent || 0)}%)</span><b>-${money(bill.discount_amount)}</b></div><div class="grand"><span>Total</span><b>${money(bill.total_amount)}</b></div><div><span>Payment</span><b>${escapeHtml(bill.payment_method || bill.status || '—')}</b></div></div><hr><p>Thank you for shopping with us!</p><script>window.onload=()=>window.print()</script></body></html>`
    const win = window.open('', '_blank', 'width=520,height=720')
    if (!win) { setError('Please allow pop-ups to print or save the receipt.'); return }
    win.document.write(html); win.document.close()
  }

  const shareWhatsApp = bill => window.open(`https://wa.me/?text=${encodeURIComponent(receiptText(bill))}`, '_blank', 'noopener,noreferrer')
  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])

  return <section className="bills-page">
    <div className="page-heading-row"><div><span className="eyebrow">SALES HISTORY</span><h2>All bills</h2><p className="page-subtitle">View every saved bill, check its items and reopen its receipt.</p></div><button className="bills-refresh-btn" onClick={loadBills} disabled={loading}><RefreshCw size={15}/> Refresh</button></div>
    <div className="bills-toolbar glass-card"><label className="bills-search"><Search size={16}/><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search invoice, customer or payment..."/></label><select className="bills-status" value={status} onChange={e => setStatus(e.target.value)}><option value="ALL">All statuses</option><option value="PAID">Paid</option><option value="PENDING_PAYMENT">Pending payment</option></select><span className="bills-count">{filtered.length} bills</span></div>
    {error && <div className="form-error">{error}</div>}
    <div className="bills-table-wrap glass-card"><div className="bills-table-scroll"><table className="bills-table"><thead><tr><th>Invoice</th><th>Customer</th><th>Date</th><th>Items</th><th>Amount</th><th>Status</th><th>Payment</th><th>Action</th></tr></thead><tbody>
      {loading ? <tr><td colSpan="8" className="bills-empty">Loading bills…</td></tr> : filtered.length === 0 ? <tr><td colSpan="8" className="bills-empty"><ReceiptText size={25}/><b>No bills found</b><span>Completed checkouts will appear here.</span></td></tr> : filtered.map(sale => <tr key={sale.id}><td><b>{sale.invoice_number || `INV-${sale.id}`}</b></td><td>{sale.customer_name || 'Walk-in customer'}</td><td>{dateTime(sale.created_at)}</td><td>{sale.items_count ?? '—'}</td><td><strong>{money(sale.total_amount)}</strong></td><td><span className={`bill-status ${String(sale.status).toLowerCase() === 'paid' ? 'paid' : 'pending'}`}>{sale.status === 'PAID' ? 'PAID' : 'PENDING'}</span></td><td>{sale.payment_method || '—'}</td><td><button className="bill-view-btn" onClick={() => openBill(sale)}><Eye size={14}/> View</button></td></tr>)}
    </tbody></table></div></div>

    {detailLoading && <div className="bill-loading glass-card">Loading bill details…</div>}
    {selected && <div className="bill-modal-backdrop" onClick={() => setSelected(null)}><section className="bill-detail-modal glass-card" onClick={e => e.stopPropagation()}><div className="bill-modal-head"><div><span className="eyebrow">BILL DETAILS</span><h3>{selected.invoice_number || `INV-${selected.id}`}</h3></div><button className="icon-btn" onClick={() => setSelected(null)} aria-label="Close"><X size={18}/></button></div><div className="bill-detail-meta"><span><UserRound size={15}/>{selected.customer_name || 'Walk-in customer'}</span><span><CalendarDays size={15}/>{dateTime(selected.created_at)}</span><span><CreditCard size={15}/>{selected.payment_method || selected.status}</span></div><div className="bill-items-list"><div className="bill-items-title"><Package size={15}/> Purchased items</div>{(selected.items || []).map((item, i) => <div className="bill-detail-item" key={`${item.product_id || item.product_name}-${i}`}><span><b>{item.product_name}</b><small>{item.quantity} {item.unit || ''} × {money(item.unit_price)}</small></span><strong>{money(item.line_total)}</strong></div>)}</div><div className="bill-detail-totals"><div><span>Subtotal</span><b>{money(selected.subtotal)}</b></div><div><span>Discount ({Number(selected.discount_percent || 0)}%)</span><b>-{money(selected.discount_amount)}</b></div><div className="bill-total-row"><span>Total</span><strong>{money(selected.total_amount)}</strong></div><div><span>Status</span><b>{selected.status}</b></div></div><div className="bill-detail-actions"><button className="primary-btn" onClick={() => savePdf(selected)}><Download size={15}/> Save PDF / Print</button><button className="secondary-btn" onClick={() => shareWhatsApp(selected)}><Smartphone size={15}/> WhatsApp</button></div></section></div>}
  </section>
}
