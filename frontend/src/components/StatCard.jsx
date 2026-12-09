export default function StatCard({ icon: Icon, label, value, note, tone = 'violet', trend }) {
  return <article className="stat-card glass-card">
    <div className="stat-top"><span className={`stat-icon ${tone}`}><Icon size={19}/></span><span className="stat-period">TODAY</span></div>
    <p className="stat-label">{label}</p>
    <div className="stat-value">{value}</div>
    <div className="stat-foot"><span className={trend === 'neutral' ? 'neutral-text' : 'positive-text'}>{note}</span><span className="stat-foot-muted">vs. yesterday</span></div>
  </article>
}
