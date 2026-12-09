import { useCallback, useEffect, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { useSearchParams } from 'react-router-dom'
import {
  Plus, Search, Package, AlertTriangle, IndianRupee, Boxes, Pencil, Trash2,
  X, Save, LoaderCircle, CalendarDays, Filter, RefreshCw, QrCode, Printer
} from 'lucide-react'
import { createProduct, createLooseBarcode, deleteProduct, generateProductQrCode, getProducts, getProductSummary, updateProduct } from '../services/api'

const blank = {
  name:'', category:'Chawal', brand:'', product_code:'', unit:'kg', mrp:'', purchase_price:'',
  selling_price:'', stock_quantity:'', min_stock:'5', manufacturing_date:'',
  expiry_date:'', description:''
}
const categories = ['Chawal','Daal','Milk','Spices','Oil','Sugar','Snacks','Other']
const money = n => `₹ ${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits:2, maximumFractionDigits:2 })}`
const looseBlank = { name:'', category:'Chawal', unit:'kg', price_per_unit:'' }
const EAN_L = ['0001101','0011001','0010011','0111101','0100011','0110001','0101111','0111011','0110111','0001011']
const EAN_G = ['0100111','0110011','0011011','0100001','0011101','0111001','0000101','0010001','0001001','0010111']
const EAN_R = ['1110010','1100110','1101100','1000010','1011100','1001110','1010000','1000100','1001000','1110100']
const EAN_PARITY = ['LLLLLL','LLGLGG','LLGGLG','LLGGGL','LGLLGG','LGGLLG','LGGGLL','LGLGLG','LGLGGL','LGGLGL']
const ean13Bits = code => {
  const digits = String(code || '')
  if (!/^\d{13}$/.test(digits)) return ''
  const parity = EAN_PARITY[Number(digits[0])]
  let bits = '101'
  for (let i=1;i<=6;i++) bits += (parity[i-1] === 'L' ? EAN_L : EAN_G)[Number(digits[i])]
  bits += '01010'
  for (let i=7;i<=12;i++) bits += EAN_R[Number(digits[i])]
  return bits + '101'
}
function EAN13Barcode({ value }) {
  const bits = ean13Bits(value)
  return <svg className="loose-ean-svg" viewBox="0 0 110 58" role="img" aria-label={`EAN-13 barcode ${value}`}>
    {bits.split('').map((bit,i)=>bit==='1' ? <rect key={i} x={7+i} y="1" width="1" height={(i<3 || (i>=45 && i<50) || i>=92)?46:40} fill="#080808"/> : null)}
    <text x="3" y="55" fontSize="8" fill="#080808">{String(value).slice(0,1)}</text>
    <text x="42" y="55" fontSize="8" fill="#080808" textAnchor="middle">{String(value).slice(1,7)}</text>
    <text x="84" y="55" fontSize="8" fill="#080808" textAnchor="middle">{String(value).slice(7)}</text>
  </svg>
}
const dateLabel = value => value ? new Date(`${value}T00:00:00`).toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'}) : '—'

export default function Products() {
  const [searchParams] = useSearchParams()
  const [products,setProducts] = useState([])
  const [summary,setSummary] = useState({total_products:0,total_units:0,low_stock_count:0,inventory_cost_value:0})
  const [search,setSearch] = useState(searchParams.get('search') || '')
  const [category,setCategory] = useState('All')
  const [lowOnly,setLowOnly] = useState(false)
  const [loading,setLoading] = useState(true)
  const [saving,setSaving] = useState(false)
  const [error,setError] = useState('')
  const [notice,setNotice] = useState('')
  const [modal,setModal] = useState(false)
  const [editing,setEditing] = useState(null)
  const [form,setForm] = useState(blank)
  const [confirmDelete,setConfirmDelete] = useState(null)
  const [qrProduct,setQrProduct] = useState(null)
  const [qrLoading,setQrLoading] = useState(false)
  const [looseOpen,setLooseOpen] = useState(false)
  const [looseSaving,setLooseSaving] = useState(false)
  const [looseForm,setLooseForm] = useState(looseBlank)
  const [looseBarcode,setLooseBarcode] = useState(null)

  const load = useCallback(async () => {
    setLoading(true); setError('')
    try {
      const [items,stats] = await Promise.all([
        getProducts({search,category:category === 'All' ? '' : category,low_stock:lowOnly}),
        getProductSummary()
      ])
      setProducts(items); setSummary(stats)
    } catch (e) { setError(e.message || 'Unable to load products. Check the backend connection.') }
    finally { setLoading(false) }
  },[search,category,lowOnly])

  useEffect(()=>{ const t=setTimeout(load,250); return ()=>clearTimeout(t) },[load])
  useEffect(()=>{ setSearch(searchParams.get('search') || '') },[searchParams])

  const openAdd = () => { setEditing(null); setForm(blank); setNotice(''); setModal(true) }
  const openEdit = p => {
    setEditing(p.id)
    setForm({
      name:p.name,category:p.category,brand:p.brand || '',product_code:p.product_code || '',unit:p.unit,mrp:String(p.mrp),
      purchase_price:String(p.purchase_price),selling_price:String(p.selling_price),
      stock_quantity:String(p.stock_quantity),min_stock:String(p.min_stock),
      manufacturing_date:p.manufacturing_date || '',expiry_date:p.expiry_date || '',
      description:p.description || ''
    })
    setNotice(''); setModal(true)
  }
  const change = e => setForm(old=>({...old,[e.target.name]:e.target.value}))
  const submit = async e => {
    e.preventDefault(); setSaving(true); setError(''); setNotice('')
    const payload = {
      ...form,
      mrp:Number(form.mrp),purchase_price:Number(form.purchase_price),
      selling_price:Number(form.selling_price),stock_quantity:Number(form.stock_quantity),
      min_stock:Number(form.min_stock),
      manufacturing_date:form.manufacturing_date || null,
      expiry_date:form.expiry_date || null
    }
    try {
      if(editing) await updateProduct(editing,payload)
      else await createProduct(payload)
      setModal(false); setNotice(editing ? 'Product updated successfully.' : 'Product added successfully.')
      await load()
    } catch(err) {
      const detail = Array.isArray(err.message) ? err.message.map(x=>x.msg).join(', ') : err.message
      setError(typeof detail === 'string' ? detail : 'Unable to save product.')
    } finally { setSaving(false) }
  }
  const remove = async id => {
    try { await deleteProduct(id); setConfirmDelete(null); setNotice('Product deleted.'); await load() }
    catch(e) { setError(e.message) }
  }
  const openQrLabel = async product => {
    setQrLoading(true); setError('')
    try {
      const updated = await generateProductQrCode(product.id)
      setQrProduct(updated)
      // Refresh the table so the generated internal code is visible in future edits.
      await load()
    } catch (e) {
      setError(e.message || 'Could not generate a QR label for this product.')
    } finally {
      setQrLoading(false)
    }
  }
  const printQrLabel = () => window.print()
  const createLooseLabel = async e => {
    e.preventDefault()
    setLooseSaving(true); setError(''); setNotice('')
    try {
      const created = await createLooseBarcode({
        name: looseForm.name.trim(),
        category: looseForm.category,
        unit: looseForm.unit,
        price_per_unit: Number(looseForm.price_per_unit),
      })
      setLooseBarcode(created)
      setLooseOpen(false)
      setLooseForm(looseBlank)
      setNotice('Loose-product barcode label generated. Print and attach it to the loose-product container.')
    } catch (err) {
      setError(err.message || 'Could not generate loose-product barcode.')
    } finally { setLooseSaving(false) }
  }

  const lowCount = products.filter(p=>Number(p.stock_quantity)<=Number(p.min_stock)).length

  return <div className="page-stack products-page">
    <div className="welcome-row">
      <div><div className="eyebrow">INVENTORY MANAGEMENT</div><h1>Products</h1><p>Add, organise and keep track of your shop inventory.</p></div>
      <div className="products-header-actions">
        <button className="secondary-btn" onClick={()=>{setLooseForm(looseBlank);setLooseOpen(true)}}><QrCode size={16}/> Loose barcode sticker</button>
        <button className="primary-btn" onClick={openAdd}><Plus size={17}/> Add product</button>
      </div>
    </div>

    {notice && <div className="success-message product-notice">{notice}<button onClick={()=>setNotice('')}><X size={14}/></button></div>}
    {error && <div className="product-error"><AlertTriangle size={16}/><span>{error}</span><button onClick={()=>setError('')}><X size={14}/></button></div>}

    <div className="product-summary-grid">
      <div className="product-summary glass-card"><span className="summary-icon p-violet"><Package size={18}/></span><small>TOTAL PRODUCTS</small><strong>{summary.total_products}</strong><span>Unique items in catalogue</span></div>
      <div className="product-summary glass-card"><span className="summary-icon p-blue"><Boxes size={18}/></span><small>AVAILABLE STOCK</small><strong>{summary.total_units.toLocaleString('en-IN')}</strong><span>Total units across products</span></div>
      <div className="product-summary glass-card"><span className="summary-icon p-amber"><AlertTriangle size={18}/></span><small>LOW STOCK ITEMS</small><strong>{summary.low_stock_count}</strong><span>At or below minimum level</span></div>
      <div className="product-summary glass-card"><span className="summary-icon p-teal"><IndianRupee size={18}/></span><small>STOCK COST VALUE</small><strong>{money(summary.inventory_cost_value)}</strong><span>Based on purchase price</span></div>
    </div>

    <section className="panel glass-card inventory-panel">
      <div className="inventory-toolbar">
        <div><h3>Product inventory</h3><p>All products saved in your local database</p></div>
        <button className="icon-btn refresh-btn" onClick={load} title="Refresh"><RefreshCw size={16}/></button>
      </div>
      <div className="product-filters">
        <div className="product-search"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search product or brand..."/></div>
        <div className="category-select"><Filter size={15}/><select value={category} onChange={e=>setCategory(e.target.value)}><option>All</option>{categories.map(c=><option key={c}>{c}</option>)}</select></div>
        <button className={`low-stock-filter ${lowOnly?'selected':''}`} onClick={()=>setLowOnly(v=>!v)}><AlertTriangle size={14}/> Low stock</button>
      </div>

      {loading ? <div className="products-empty"><LoaderCircle className="spin" size={22}/> Loading inventory…</div> :
       products.length === 0 ? <div className="products-empty"><div className="empty-icon"><Package size={24}/></div><b>{search || category!=='All' || lowOnly ? 'No matching products' : 'Your inventory is empty'}</b><p>{search || category!=='All' || lowOnly ? 'Try changing your search or filters.' : 'Add your first product to start managing your shop inventory.'}</p>{!search && category==='All' && !lowOnly && <button className="primary-btn" onClick={openAdd}><Plus size={16}/> Add your first product</button>}</div> :
       <div className="product-table-wrap"><table className="product-table"><thead><tr><th>PRODUCT</th><th>CATEGORY</th><th>MRP</th><th>SELLING PRICE</th><th>STOCK</th><th>EXPIRY DATE</th><th>STATUS</th><th>ACTIONS</th></tr></thead><tbody>
        {products.map(p=>{
          const isLow=Number(p.stock_quantity)<=Number(p.min_stock)
          const expired=p.expiry_date && new Date(`${p.expiry_date}T23:59:59`)<new Date()
          return <tr key={p.id}>
            <td><div className="product-name-cell"><span className="product-avatar">{p.name.slice(0,1).toUpperCase()}</span><span><b>{p.name}</b><small>{p.brand || p.unit}</small></span></div></td>
            <td><span className="category-tag">{p.category}</span></td>
            <td>{money(p.mrp)}</td><td className="selling-price">{money(p.selling_price)}</td>
            <td><b>{p.stock_quantity} {p.unit}</b></td><td>{dateLabel(p.expiry_date)}</td>
            <td>{expired?<span className="stock-status expired">Expired</span>:isLow?<span className="stock-status low">Low stock</span>:<span className="stock-status healthy">In stock</span>}</td>
            <td><div className="row-actions"><button onClick={()=>openQrLabel(p)} title="Generate / print QR label" disabled={qrLoading}><QrCode size={15}/></button><button onClick={()=>openEdit(p)} title="Edit product"><Pencil size={15}/></button><button className="delete-action" onClick={()=>setConfirmDelete(p)} title="Delete product"><Trash2 size={15}/></button></div></td>
          </tr>
        })}
       </tbody></table></div>}
      <div className="inventory-footer"><span>Showing {products.length} product{products.length===1?'':'s'}</span><span>Stock value is calculated using purchase price</span></div>
    </section>

    {modal && <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setModal(false)}}>
      <form className="product-modal glass-card" onSubmit={submit}>
        <div className="modal-head"><div><span className="eyebrow">{editing?'UPDATE INVENTORY':'NEW INVENTORY ITEM'}</span><h2>{editing?'Edit product':'Add product'}</h2><p>Enter the product details below.</p></div><button type="button" className="icon-btn" onClick={()=>setModal(false)}><X size={19}/></button></div>
        <div className="modal-fields">
          <div className="field-group"><label>Product name *</label><input className="plain-field" name="name" value={form.name} onChange={change} placeholder="e.g. Basmati Chawal" required maxLength="160"/></div>
          <div className="field-group"><label>Category *</label><select className="plain-field" name="category" value={form.category} onChange={change}>{categories.map(c=><option key={c}>{c}</option>)}</select></div>
          <div className="field-group"><label>Brand / Company</label><input className="plain-field" name="brand" value={form.brand} onChange={change} placeholder="e.g. India Gate"/></div>
          <div className="field-group"><label>QR / Barcode value</label><input className="plain-field" name="product_code" value={form.product_code} onChange={change} placeholder="Scan or enter product code"/></div>
          <div className="field-group"><label>Unit *</label><select className="plain-field" name="unit" value={form.unit} onChange={change}>{['kg','g','litre','ml','pcs','packet','dozen','bag'].map(u=><option key={u}>{u}</option>)}</select></div>
          <div className="field-group"><label>MRP (₹) *</label><input className="plain-field" type="number" min="0" step="0.01" name="mrp" value={form.mrp} onChange={change} placeholder="0.00" required/></div>
          <div className="field-group"><label>Purchase price (₹) *</label><input className="plain-field" type="number" min="0" step="0.01" name="purchase_price" value={form.purchase_price} onChange={change} placeholder="0.00" required/></div>
          <div className="field-group"><label>Selling price (₹) *</label><input className="plain-field" type="number" min="0" step="0.01" name="selling_price" value={form.selling_price} onChange={change} placeholder="0.00" required/></div>
          <div className="field-group"><label>Available stock *</label><input className="plain-field" type="number" min="0" step="0.01" name="stock_quantity" value={form.stock_quantity} onChange={change} placeholder="e.g. 25" required/></div>
          <div className="field-group"><label>Low-stock alert at</label><input className="plain-field" type="number" min="0" step="0.01" name="min_stock" value={form.min_stock} onChange={change} required/></div>
          <div className="field-group"><label>Manufacturing date</label><input className="plain-field" type="date" name="manufacturing_date" value={form.manufacturing_date} onChange={change}/></div>
          <div className="field-group"><label>Expiry date</label><input className="plain-field" type="date" name="expiry_date" value={form.expiry_date} onChange={change}/></div>
          <div className="field-group full-field"><label>Description / Notes</label><textarea className="plain-field" name="description" rows="2" value={form.description} onChange={change} placeholder="Optional product notes"/></div>
        </div>
        <div className="modal-actions"><span>* Required fields</span><button type="button" className="cancel-btn" onClick={()=>setModal(false)}>Cancel</button><button className="primary-btn" type="submit" disabled={saving}><Save size={15}/>{saving?'Saving…':editing?'Update product':'Save product'}</button></div>
      </form>
    </div>}

    {confirmDelete && <div className="modal-backdrop"><div className="confirm-card glass-card"><div className="confirm-icon"><Trash2 size={21}/></div><h3>Delete {confirmDelete.name}?</h3><p>This will permanently remove this product from your inventory. This action cannot be undone.</p><div className="modal-actions"><button className="cancel-btn" onClick={()=>setConfirmDelete(null)}>Cancel</button><button className="danger-btn" onClick={()=>remove(confirmDelete.id)}>Delete product</button></div></div></div>}

    {looseOpen && <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setLooseOpen(false)}}>
      <form className="product-modal glass-card" onSubmit={createLooseLabel}>
        <div className="modal-head"><div><span className="eyebrow">LOOSE PRODUCT LABEL</span><h2>Create barcode sticker</h2><p>This creates a scan label and rate record, not an inventory product.</p></div><button type="button" className="icon-btn" onClick={()=>setLooseOpen(false)}><X size={19}/></button></div>
        <div className="modal-fields">
          <div className="field-group"><label>Product name *</label><input className="plain-field" value={looseForm.name} onChange={e=>setLooseForm(v=>({...v,name:e.target.value}))} required maxLength="160" placeholder="e.g. Loose Basmati Chawal"/></div>
          <div className="field-group"><label>Category *</label><select className="plain-field" value={looseForm.category} onChange={e=>setLooseForm(v=>({...v,category:e.target.value}))}>{categories.map(c=><option key={c}>{c}</option>)}</select></div>
          <div className="field-group"><label>Price unit *</label><select className="plain-field" value={looseForm.unit} onChange={e=>setLooseForm(v=>({...v,unit:e.target.value}))}><option value="kg">Per kilogram (kg)</option><option value="litre">Per litre (L)</option></select></div>
          <div className="field-group"><label>Selling price per {looseForm.unit === 'kg' ? 'kg' : 'litre'} (₹) *</label><input className="plain-field" type="number" min="0.01" step="0.01" value={looseForm.price_per_unit} onChange={e=>setLooseForm(v=>({...v,price_per_unit:e.target.value}))} required placeholder="e.g. 70"/></div>
        </div>
        <div className="modal-actions"><span>Not added to inventory</span><button type="button" className="cancel-btn" onClick={()=>setLooseOpen(false)}>Cancel</button><button className="primary-btn" type="submit" disabled={looseSaving}><QrCode size={15}/>{looseSaving?'Generating…':'Generate sticker'}</button></div>
      </form>
    </div>}

    {looseBarcode && <div className="modal-backdrop qr-modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setLooseBarcode(null)}}>
      <section className="qr-label-modal glass-card loose-barcode-modal">
        <div className="modal-head qr-modal-head no-print"><div><span className="eyebrow">LOOSE PRODUCT BARCODE</span><h2>Barcode sticker ready</h2><p>Print this EAN-13 label and attach it to the loose-product container.</p></div><button type="button" className="icon-btn" onClick={()=>setLooseBarcode(null)}><X size={19}/></button></div>
        <div className="loose-barcode-print">
          <div className="loose-barcode-shop">SMARTDUKAAN</div>
          <h3>{looseBarcode.name}</h3>
          <p>{looseBarcode.category} · ₹{Number(looseBarcode.price_per_unit).toFixed(2)} / {looseBarcode.unit === 'kg' ? 'kg' : 'L'}</p>
          <EAN13Barcode value={looseBarcode.barcode}/>
          <small>Scan at billing counter</small>
        </div>
        <div className="qr-modal-actions no-print"><button className="cancel-btn" onClick={()=>setLooseBarcode(null)}>Close</button><button className="primary-btn" onClick={()=>window.print()}><Printer size={15}/> Print sticker</button></div>
      </section>
    </div>}

    {qrProduct && <div className="modal-backdrop qr-modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setQrProduct(null)}}>
      <section className="qr-label-modal glass-card">
        <div className="modal-head qr-modal-head">
          <div><span className="eyebrow">SMARTDUKAAN PRODUCT LABEL</span><h2>QR code label</h2><p>Print this label and attach it to the product or shelf.</p></div>
          <button type="button" className="icon-btn no-print" onClick={()=>setQrProduct(null)}><X size={19}/></button>
        </div>
        <div className="qr-print-area">
          <div className="qr-brand">SMARTDUKAAN</div>
          <QRCodeSVG value={qrProduct.product_code} size={220} level="M" includeMargin/>
          <h3>{qrProduct.name}</h3>
          <p>{qrProduct.brand || qrProduct.category}</p>
          <strong>{qrProduct.product_code}</strong>
          <small>Scan to identify this item in SmartDukaan</small>
        </div>
        <div className="qr-modal-actions no-print">
          <button className="cancel-btn" onClick={()=>setQrProduct(null)}>Close</button>
          <button className="primary-btn" onClick={printQrLabel}><Printer size={15}/> Print label</button>
        </div>
      </section>
    </div>}
  </div>
}
