import { useEffect, useState } from 'react'
import { Store, Save, MapPin, Phone, CreditCard, UserRound, CheckCircle2, LoaderCircle } from 'lucide-react'
import { getSettings, saveSettings } from '../services/api'

const empty = {shop_name:'My SmartDukaan', owner_name:'Shop Owner', address:'', phone:'', upi_id:''}
export default function Settings({onShopNameChange, onOwnerNameChange}) {
  const [form,setForm]=useState(empty)
  const [loading,setLoading]=useState(true)
  const [saving,setSaving]=useState(false)
  const [message,setMessage]=useState('')
  const [error,setError]=useState('')
  useEffect(()=>{getSettings().then(data=>{setForm(data);onShopNameChange?.(data.shop_name);onOwnerNameChange?.(data.owner_name)}).catch(()=>setError('Could not connect to the backend. Make sure FastAPI is running on port 8000.')).finally(()=>setLoading(false))},[])
  const change=e=>setForm({...form,[e.target.name]:e.target.value})
  const submit=async e=>{
    e.preventDefault();setSaving(true);setMessage('');setError('')
    try{const data=await saveSettings(form);setForm(data);onShopNameChange?.(data.shop_name);onOwnerNameChange?.(data.owner_name);setMessage('Shop settings saved successfully.')}
    catch(err){setError(err.message || 'Unable to save settings.')}
    finally{setSaving(false)}
  }
  if(loading)return <div className="settings-loading"><LoaderCircle className="spin"/> Loading shop settings…</div>
  return <div className="page-stack settings-page">
    <div className="welcome-row"><div><div className="eyebrow">MAKE IT YOURS</div><h1>Shop settings</h1><p>Manage the details that appear across your SmartDukaan workspace.</p></div></div>
    <form className="settings-card glass-card" onSubmit={submit}>
      <div className="settings-card-head"><div className="settings-icon"><Store size={20}/></div><div><h2>Shop information</h2><p>Your shop name can be changed whenever you need.</p></div></div>
      <div className="settings-fields">
        <div className="field-group"><label htmlFor="shop_name">Shop name <span>*</span></label><div className="field-with-icon"><Store size={17}/><input id="shop_name" name="shop_name" value={form.shop_name} onChange={change} required maxLength={120} placeholder="e.g. Shree General Store"/></div></div>
        <div className="field-group"><label htmlFor="owner_name">Owner name <span>*</span></label><div className="field-with-icon"><UserRound size={17}/><input id="owner_name" name="owner_name" value={form.owner_name} onChange={change} required maxLength={120} placeholder="Your name"/></div></div>
        <div className="field-group full-field"><label htmlFor="address">Shop address</label><div className="field-with-icon"><MapPin size={17}/><input id="address" name="address" value={form.address} onChange={change} maxLength={300} placeholder="Shop address"/></div></div>
        <div className="field-group"><label htmlFor="phone">Phone number</label><div className="field-with-icon"><Phone size={17}/><input id="phone" name="phone" value={form.phone} onChange={change} maxLength={30} placeholder="+91 XXXXX XXXXX"/></div></div>
        <div className="field-group"><label htmlFor="upi_id">Shop UPI ID</label><div className="field-with-icon"><CreditCard size={17}/><input id="upi_id" name="upi_id" value={form.upi_id} onChange={change} maxLength={120} placeholder="shop@upi"/></div><small>Used in a future phase for payment setup.</small></div>
      </div>
      {message&&<div className="success-message"><CheckCircle2 size={16}/>{message}</div>}
      {error&&<div className="form-error settings-error">{error}</div>}
      <div className="settings-actions"><span>Changes are saved to your local SQLite database.</span><button className="primary-btn" type="submit" disabled={saving}><Save size={16}/>{saving?'Saving…':'Save changes'}</button></div>
    </form>
    <div className="settings-tip"><span>✦</span><div><b>Next up: make your counter smarter</b><p>Product inventory, QR labels, camera scanning and billing will be added in the next phases.</p></div></div>
  </div>
}
