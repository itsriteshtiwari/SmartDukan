import { useCallback, useEffect, useMemo, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { Wallet, Banknote, Smartphone, RefreshCw, Search, CheckCircle2, AlertCircle, X, LoaderCircle, ArrowLeftRight, ReceiptText } from 'lucide-react'
import { getPayments, getSales, getSettings, recordSalePayment } from '../services/api'

const money = value => `₹ ${Number(value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

export default function Payments() {
  const [sales, setSales] = useState([])
  const [payments, setPayments] = useState([])
  const [settings, setSettings] = useState(null)
  const [tab, setTab] = useState('pending')
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState(null)
  const [method, setMethod] = useState('CASH')
  const [cashReceived, setCashReceived] = useState('')
  const [reference, setReference] = useState('')
  const [upiConfirmed, setUpiConfirmed] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    setLoading(true); setError('')
    try {
      const [saleRows, paymentRows, shop] = await Promise.all([getSales(300), getPayments(300), getSettings()])
      setSales(Array.isArray(saleRows) ? saleRows : [])
      setPayments(Array.isArray(paymentRows) ? paymentRows : [])
      setSettings(shop)
    } catch (e) { setError(e.message || 'Could not load payment records.') }
    finally { setLoading(false) }
  }, [])

  useEffect(() => { load() }, [load])

  const pending = useMemo(() => sales.filter(s => s.status !== 'PAID'), [sales])
  const paid = useMemo(() => sales.filter(s => s.status === 'PAID'), [sales])
  const rows = tab === 'pending' ? pending : paid
  const visible = rows.filter(s => `${s.invoice_number} ${s.customer_name}`.toLowerCase().includes(search.trim().toLowerCase()))
  const due = Number(selected?.total_amount || 0)
  const received = Number(cashReceived || 0)
  const change = Math.max(0, received - due)
  const upiId = settings?.upi_id?.trim() || ''
  const shopName = settings?.shop_name || 'SmartDukaan'
  const upiUri = selected && upiId
    ? `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(shopName)}&am=${due.toFixed(2)}&cu=INR&tn=${encodeURIComponent(selected.invoice_number || 'SmartDukaan bill')}`
    : ''

  const openPayment = sale => {
    setSelected(sale); setMethod('CASH'); setCashReceived(''); setReference(''); setUpiConfirmed(false); setError('')
  }

  const submitPayment = async e => {
    e.preventDefault()
    if (!selected) return
    if (method === 'CASH' && received < due) { setError('Cash received must be at least the bill total.'); return }
    if (method === 'UPI' && !upiConfirmed) { setError('Confirm that you checked the successful UPI payment in your bank or UPI app.'); return }
    setSaving(true); setError('')
    try {
      const result = await recordSalePayment(selected.id, {
        method,
        amount_received: method === 'CASH' ? received : null,
        reference: method === 'UPI' ? reference.trim() : '',
        confirmed: method === 'UPI' ? upiConfirmed : false,
      })
      setNotice(`${result.invoice_number} marked as paid via ${result.method}.`)
      setSelected(null)
      await load()
    } catch (e) { setError(e.message || 'Payment could not be recorded.') }
    finally { setSaving(false) }
  }

  return (
    <div className="page-stack payment-page">
      <div className="welcome-row">
        <div><div className="eyebrow">PHASE 7 · PAYMENT COUNTER</div><h1>Payments</h1><p>Collect cash or confirm UPI payments for saved bills.</p></div>
        <button type="button" className="date-pill" onClick={load} disabled={loading}><RefreshCw size={15}/> Refresh records</button>
      </div>

      {error && !selected && <div className="payment-alert error"><AlertCircle size={16}/><span>{error}</span><button onClick={()=>setError('')}><X size={14}/></button></div>}
      {notice && <div className="payment-alert success"><CheckCircle2 size={16}/><span>{notice}</span><button onClick={()=>setNotice('')}><X size={14}/></button></div>}

      <div className="payment-summary-grid">
        <article className="glass-card payment-summary"><span>Pending bills</span><strong>{pending.length}</strong><small>Awaiting payment</small></article>
        <article className="glass-card payment-summary"><span>Paid bills</span><strong>{paid.length}</strong><small>Payment completed</small></article>
        <article className="glass-card payment-summary"><span>Payments recorded</span><strong>{payments.length}</strong><small>Cash and UPI records</small></article>
      </div>

      <section className="panel glass-card payment-records">
        <div className="payment-tabs">
          <button className={tab==='pending'?'active':''} onClick={()=>setTab('pending')}>Pending ({pending.length})</button>
          <button className={tab==='paid'?'active':''} onClick={()=>setTab('paid')}>Paid ({paid.length})</button>
        </div>
        <div className="payment-toolbar"><div className="payment-search"><Search size={15}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search invoice or customer..."/></div><span>{visible.length} bills</span></div>
        {loading ? <div className="payment-empty"><LoaderCircle className="payment-spin"/> Loading payment records...</div> :
          visible.length ? <div className="payment-table-wrap"><table className="payment-table"><thead><tr><th>Invoice</th><th>Customer</th><th>Bill total</th><th>Status / method</th><th>Action</th></tr></thead><tbody>
            {visible.map(sale=><tr key={sale.id}><td><b>{sale.invoice_number}</b></td><td>{sale.customer_name}</td><td><strong>{money(sale.total_amount)}</strong></td><td><span className={`payment-status ${sale.status==='PAID'?'paid':'pending'}`}>{sale.status==='PAID'?`Paid · ${sale.payment_method}`:'Pending'}</span></td><td>{sale.status==='PAID'?<span className="payment-complete"><CheckCircle2 size={14}/> Completed</span>:<button className="payment-action-btn" onClick={()=>openPayment(sale)}>Collect payment</button>}</td></tr>)}
          </tbody></table></div> : <div className="payment-empty"><ReceiptText size={24}/><b>No {tab} bills</b><span>{tab==='pending'?'Bills saved from New Billing will appear here.':'Completed payments will appear here.'}</span></div>
        }
      </section>

      {selected && <div className="payment-modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setSelected(null)}}>
        <section className="payment-modal glass-card">
          <header className="payment-modal-head"><div><span className="eyebrow">COLLECT PAYMENT</span><h2>{selected.invoice_number}</h2><p>{selected.customer_name}</p></div><button type="button" onClick={()=>setSelected(null)}><X size={18}/></button></header>
          <div className="payment-due"><span>Amount due</span><strong>{money(due)}</strong></div>
          <div className="payment-method-switch">
            <button type="button" className={method==='CASH'?'active':''} onClick={()=>{setMethod('CASH');setError('')}}><Banknote size={17}/> Cash</button>
            <button type="button" className={method==='UPI'?'active':''} onClick={()=>{setMethod('UPI');setError('')}}><Smartphone size={17}/> UPI</button>
          </div>
          <form onSubmit={submitPayment} className="payment-form">
            {method==='CASH' ? <>
              <label>Cash received (₹)<input autoFocus type="number" min={due} step="0.01" value={cashReceived} onChange={e=>setCashReceived(e.target.value)} placeholder={`Enter at least ${due.toFixed(2)}`} required/></label>
              <div className="payment-change"><span><ArrowLeftRight size={14}/> Change to return</span><strong>{money(change)}</strong></div>
            </> : <>
              {upiUri ? <div className="payment-upi-box"><QRCodeSVG value={upiUri} size={190} bgColor="#ffffff" fgColor="#111827" level="M"/><b>Scan with any UPI app</b><span>{upiId}</span><small>Amount: {money(due)}</small></div> : <div className="payment-alert error"><AlertCircle size={15}/><span>Add your UPI ID in Shop Settings to display a payment QR.</span></div>}
              <label>UPI reference / transaction ID (optional)<input value={reference} onChange={e=>setReference(e.target.value)} maxLength={160} placeholder="Enter UPI transaction reference"/></label>
              <label className="payment-confirm-check"><input type="checkbox" checked={upiConfirmed} onChange={e=>setUpiConfirmed(e.target.checked)}/><span>I checked my bank / UPI app and confirm that the payment was received successfully.</span></label>
              <small className="payment-manual-note">UPI payment is manually confirmed. This app does not automatically verify bank transactions.</small>
            </>}
            {error && <div className="payment-alert error"><AlertCircle size={15}/><span>{error}</span></div>}
            <div className="payment-modal-actions"><button type="button" className="payment-cancel-btn" onClick={()=>setSelected(null)}>Cancel</button><button type="submit" className="payment-submit-btn" disabled={saving || (method==='UPI' && !upiConfirmed) || (method==='CASH' && received<due)}>{saving?<LoaderCircle size={16} className="payment-spin"/>:<CheckCircle2 size={16}/>} Confirm payment</button></div>
          </form>
        </section>
      </div>}
    </div>
  )
}
