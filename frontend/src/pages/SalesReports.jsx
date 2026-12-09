import { useCallback, useEffect, useState } from 'react'
import { CalendarDays, RefreshCw, IndianRupee, ReceiptText, Wallet, TrendingUp, LoaderCircle, BarChart3 } from 'lucide-react'
import { CartesianGrid, Line, LineChart, Pie, PieChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend } from 'recharts'
import { getSalesReport } from '../services/api'

const todayISO = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const daysAgoISO = days => {
  const d = new Date()
  d.setDate(d.getDate() - days)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const money = value => `₹ ${Number(value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const shortDate = value => value === 'Unknown' ? value : new Date(`${value}T00:00:00`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })
const COLORS = ['#8b7cff', '#35c6a3', '#f3b65c', '#5da9ff', '#e77cae']

function ReportStat({ icon: Icon, label, value, hint }) {
  return <article className="report-stat glass-card"><span className="report-stat-icon"><Icon size={18}/></span><span className="report-stat-label">{label}</span><strong>{value}</strong><small>{hint}</small></article>
}

export default function SalesReports() {
  const [startDate, setStartDate] = useState(daysAgoISO(29))
  const [endDate, setEndDate] = useState(todayISO())
  const [report, setReport] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadReport = useCallback(async () => {
    setLoading(true); setError('')
    try { setReport(await getSalesReport(startDate, endDate)) }
    catch (e) { setError(e.message || 'Unable to load sales report.') }
    finally { setLoading(false) }
  }, [startDate, endDate])

  useEffect(() => { loadReport() }, [loadReport])

  const daily = (report?.daily_sales || []).map(item => ({ ...item, label: shortDate(item.date) }))
  const methods = report?.payment_methods || []
  const topProducts = report?.top_products || []

  return <div className="page-stack sales-reports-page">
    <div className="page-heading-row">
      <div><div className="eyebrow">BUSINESS PERFORMANCE</div><h1>Sales reports</h1><p>Track paid sales, discounts, payment methods and best-selling products from your saved bills.</p></div>
      <button type="button" className="text-action" onClick={loadReport} disabled={loading}><RefreshCw size={15}/> Refresh</button>
    </div>

    <section className="report-filter glass-card">
      <div className="report-filter-title"><CalendarDays size={17}/><b>Report period</b></div>
      <label>From <input type="date" value={startDate} max={endDate || undefined} onChange={e => setStartDate(e.target.value)}/></label>
      <label>To <input type="date" value={endDate} min={startDate || undefined} max={todayISO()} onChange={e => setEndDate(e.target.value)}/></label>
      <button type="button" className="report-apply-btn" onClick={loadReport} disabled={loading}>Apply dates</button>
    </section>

    {error && <div className="dashboard-alert" role="alert">{error}</div>}
    {loading && !report ? <div className="all-bills-empty"><LoaderCircle className="payment-spin"/> Loading sales report...</div> : <>
      <section className="report-stats-grid">
        <ReportStat icon={IndianRupee} label="Net sales" value={money(report?.total_sales)} hint="Paid invoices only"/>
        <ReportStat icon={ReceiptText} label="Paid bills" value={report?.paid_bills ?? 0} hint={`${report?.pending_bills ?? 0} pending payment`}/>
        <ReportStat icon={Wallet} label="Average bill value" value={money(report?.average_bill)} hint="Net sales ÷ paid bills"/>
        <ReportStat icon={TrendingUp} label="Discount given" value={money(report?.discount_total)} hint="Discounts on paid bills"/>
      </section>

      <section className="report-charts-grid">
        <article className="glass-card report-chart-card"><div className="report-card-heading"><div><span className="eyebrow">SALES TREND</span><h2>Daily sales</h2></div><BarChart3 size={18}/></div>
          {daily.length ? <div className="report-chart"><ResponsiveContainer width="100%" height="100%"><LineChart data={daily} margin={{ top: 12, right: 12, left: 4, bottom: 4 }}><CartesianGrid stroke="#ffffff12" strokeDasharray="3 3"/><XAxis dataKey="label" tick={{ fill: '#9299b4', fontSize: 10 }} axisLine={false} tickLine={false}/><YAxis tick={{ fill: '#9299b4', fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={v => `₹${Number(v).toLocaleString('en-IN')}`}/><Tooltip formatter={v => money(v)} contentStyle={{ background: '#17172b', border: '1px solid #ffffff20', borderRadius: 10, color: '#f0edff' }}/><Line type="monotone" dataKey="sales" name="Sales" stroke="#9a8cff" strokeWidth={2.5} dot={{ r: 3, fill: '#9a8cff' }} activeDot={{ r: 5 }}/></LineChart></ResponsiveContainer></div> : <div className="report-no-data">No paid sales in this period.</div>}
        </article>
        <article className="glass-card report-chart-card"><div className="report-card-heading"><div><span className="eyebrow">COLLECTION MIX</span><h2>Payment methods</h2></div><Wallet size={18}/></div>
          {methods.length ? <div className="report-pie-wrap"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={methods} dataKey="amount" nameKey="method" innerRadius="56%" outerRadius="82%" paddingAngle={3}>{methods.map((entry, index) => <Cell key={entry.method} fill={COLORS[index % COLORS.length]}/>)}</Pie><Tooltip formatter={v => money(v)} contentStyle={{ background: '#17172b', border: '1px solid #ffffff20', borderRadius: 10, color: '#f0edff' }}/><Legend verticalAlign="bottom" formatter={value => <span style={{ color: '#b8bad0', fontSize: 11 }}>{value}</span>}/></PieChart></ResponsiveContainer></div> : <div className="report-no-data">No payment data in this period.</div>}
        </article>
      </section>

      <section className="glass-card report-products-card"><div className="report-card-heading"><div><span className="eyebrow">PRODUCT PERFORMANCE</span><h2>Top-selling products</h2></div><span className="report-muted">By sales value</span></div>
        {topProducts.length ? <div className="table-scroll"><table className="dashboard-table report-products-table"><thead><tr><th>#</th><th>Product</th><th>Quantity sold</th><th>Sales value</th></tr></thead><tbody>{topProducts.map((item, index) => <tr key={item.name}><td>{index + 1}</td><td><b>{item.name}</b></td><td>{Number(item.quantity).toLocaleString('en-IN')}</td><td><b>{money(item.revenue)}</b></td></tr>)}</tbody></table></div> : <div className="report-no-data">No product sales found for this period.</div>}
      </section>
      <p className="report-footnote">Reports are calculated from saved invoices. Pending bills are excluded from sales revenue. Profit is not shown because historical purchase costs are not stored with each bill item.</p>
    </>}
  </div>
}
