import { useEffect, useRef, useState } from 'react'
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode'
import {
  Camera, CameraOff, ScanLine, PackageCheck, AlertCircle, CheckCircle2,
  Plus, X, Save, LoaderCircle, RotateCcw, Keyboard
} from 'lucide-react'
import { createProduct, findScannedProduct, lookupBarcodeProduct } from '../services/api'

const blank = code => ({
  name:'',category:'Other',brand:'',product_code:code || '',unit:'pcs',
  mrp:'',purchase_price:'',selling_price:'',stock_quantity:'1',min_stock:'5',
  manufacturing_date:'',expiry_date:'',description:''
})

function decodeProductPayload(raw) {
  try {
    const data = JSON.parse(raw)
    if (data && typeof data === 'object') {
      const name = data.name || data.product_name || data.productName
      if (name) return {
        name,
        category:data.category || 'Other',
        brand:data.brand || data.company || '',
        mrp:data.mrp ?? data.price ?? '',
        selling_price:'',
        manufacturing_date:data.manufacturing_date || data.mfg_date || '',
        expiry_date:data.expiry_date || data.exp_date || '',
        product_code:data.product_code || data.code || raw
      }
    }
  } catch {}
  return null
}

export default function Scanner() {
  const scannerRef = useRef(null)
  const [scanner,setScanner] = useState(null)
  const [running,setRunning] = useState(false)
  const [starting,setStarting] = useState(false)
  const [message,setMessage] = useState('')
  const [error,setError] = useState('')
  const [lastCode,setLastCode] = useState('')
  const [found,setFound] = useState(null)
  const [manual,setManual] = useState(false)
  const [saving,setSaving] = useState(false)
  const [form,setForm] = useState(blank(''))
  const [manualCode,setManualCode] = useState('')

  useEffect(() => {
    return () => {
      if (scannerRef.current?.isScanning) scannerRef.current.stop().catch(()=>{})
    }
  },[])

  const stopScanner = async () => {
    if (scannerRef.current?.isScanning) {
      try { await scannerRef.current.stop() } catch {}
    }
    setRunning(false)
  }

  const handleScan = async decodedText => {
    if (decodedText === lastCode) return
    setLastCode(decodedText)
    await stopScanner()
    setError(''); setMessage(''); setFound(null)
    const embedded = decodeProductPayload(decodedText)

    // If this is a QR containing a product JSON payload, use its available fields.
    if (embedded) {
      setForm({
        ...blank(decodedText),
        ...embedded,
        purchase_price:'',
        stock_quantity:'1',
        min_stock:'5'
      })
      setManual(true)
      setMessage('Product information was read from the QR code. Verify the details and enter your shop prices.')
      return
    }

    // First check this shop's inventory, then search online catalogues + Google Search.
    setMessage('Checking your inventory and searching online product catalogues…')
    try {
      try {
        const existing = await findScannedProduct(decodedText)
        if (existing) {
          setFound(existing)
          setMessage('This barcode is already registered in your inventory.')
          return
        }
      } catch (localError) {
        // A 404 simply means this barcode is not yet in this shop's inventory.
        if (!String(localError.message || '').includes('404') &&
            !String(localError.message || '').toLowerCase().includes('not registered')) {
          throw localError
        }
      }

      const result = await lookupBarcodeProduct(decodedText)
      if (result.found && result.product) {
        const item = result.product
        const quantity = item.quantity || ''
        setForm({
          ...blank(decodedText),
          name: item.name || '',
          category: item.category || 'Other',
          brand: item.brand || '',
          product_code: decodedText,
          unit: quantity ? 'packet' : 'pcs',
          mrp: item.mrp ? String(item.mrp) : '',
          purchase_price: '',
          selling_price: '',
          stock_quantity: '1',
          min_stock: '5',
          manufacturing_date: item.manufacturing_date || '',
          expiry_date: item.expiry_date || '',
          description: [quantity, item.description].filter(Boolean).join(' · ')
        })
        setManual(true)
        setMessage(`Product details found using ${result.source || 'an online catalogue'}. Review the details, enter your purchase price, selling price and stock, then save to inventory.`)
      } else {
        setForm(blank(decodedText))
        setManual(true)
        setMessage(result.message || 'No exact product match was found online. Enter the product details manually.')
      }
    } catch (lookupError) {
      setForm(blank(decodedText))
      setManual(true)
      setMessage(lookupError.message || 'Online lookup failed. You can register this product manually.')
    }
  }

  const startScanner = async () => {
    setError(''); setMessage(''); setFound(null); setLastCode('')
    setStarting(true)
    try {
      if (!scannerRef.current) {
        scannerRef.current = new Html5Qrcode('smartdukaan-qr-reader', {
          verbose:false,
          formatsToSupport:[
            Html5QrcodeSupportedFormats.QR_CODE,
            Html5QrcodeSupportedFormats.EAN_13,
            Html5QrcodeSupportedFormats.EAN_8,
            Html5QrcodeSupportedFormats.UPC_A,
            Html5QrcodeSupportedFormats.UPC_E,
            Html5QrcodeSupportedFormats.CODE_128,
            Html5QrcodeSupportedFormats.CODE_39
          ]
        })
      }
      await scannerRef.current.start(
        { facingMode:'environment' },
        { fps:10, qrbox:{width:250,height:180}, aspectRatio:1.4 },
        handleScan,
        () => {}
      )
      setRunning(true)
    } catch (e) {
      setError('Camera could not start. Allow camera permission and open this site on localhost or HTTPS. ' + (e?.message || ''))
    } finally { setStarting(false) }
  }

  const submitManual = async e => {
    e.preventDefault(); setSaving(true); setError('')
    const payload = {
      ...form,
      mrp:Number(form.mrp),
      purchase_price:Number(form.purchase_price),
      selling_price:Number(form.selling_price),
      stock_quantity:Number(form.stock_quantity),
      min_stock:Number(form.min_stock),
      manufacturing_date:form.manufacturing_date || null,
      expiry_date:form.expiry_date || null
    }
    try {
      const product = await createProduct(payload)
      setFound(product); setManual(false)
      setMessage('Product details saved successfully. This code can now be recognised by your shop.')
    } catch (e) { setError(e.message || 'Could not save this product. Check whether the code is already registered.') }
    finally { setSaving(false) }
  }

  const scanAnother = () => {
    setFound(null); setManual(false); setMessage(''); setError(''); setLastCode(''); setForm(blank(''))
    startScanner()
  }

  return <div className="page-stack scanner-page">
    <div className="welcome-row">
      <div><div className="eyebrow">CAMERA · QR · BARCODE</div><h1>Product scanner</h1><p>Scan a product code to find it in your shop inventory.</p></div>
      <span className="scanner-ready"><span/> CAMERA SCANNER</span>
    </div>
    <div className="scanner-layout">
      <section className="panel glass-card scanner-panel">
        <div className="panel-heading"><div><h3>Scan product code</h3><p>Point your phone camera at a QR code or supported barcode.</p></div><span className="scanner-live"><i/> LIVE SCANNER</span></div>
        <div className="camera-frame">
          <div id="smartdukaan-qr-reader" className="qr-reader-box"/>
          {!running && <div className="camera-placeholder"><div className="camera-placeholder-icon"><ScanLine size={31}/></div><b>Ready when you are</b><p>Start the scanner and allow camera access when your browser asks.</p></div>}
        </div>
        <div className="scanner-controls">
          {!running ? <button className="primary-btn" onClick={startScanner} disabled={starting}><Camera size={16}/>{starting?'Starting camera…':'Start camera scanner'}</button> :
            <button className="cancel-btn" onClick={stopScanner}><CameraOff size={16}/> Stop scanner</button>}
          <div className="manual-code-entry"><input className="plain-field" value={manualCode} onChange={e=>setManualCode(e.target.value)} placeholder="Enter barcode number" aria-label="Enter barcode number"/><button className="manual-scan-btn" onClick={()=>manualCode.trim() && handleScan(manualCode.trim())} disabled={!manualCode.trim()}><Keyboard size={15}/> Fetch & save</button></div>
        </div>
        <div className="scanner-help"><AlertCircle size={15}/><span>Camera access requires permission. On a phone, use HTTPS or localhost. Some company codes contain only an identifier and need a product lookup source to retrieve MRP and dates.</span></div>
      </section>

      <section className="panel glass-card scan-result-panel">
        <div className="panel-heading"><div><h3>Scan result</h3><p>Product details will appear here.</p></div><PackageCheck size={19} className="muted-icon"/></div>
        {error && <div className="scanner-error"><AlertCircle size={15}/>{error}<button onClick={()=>setError('')}><X size={14}/></button></div>}
        {message && <div className="scanner-message"><CheckCircle2 size={15}/>{message}</div>}
        {found ? <div className="found-product">
          <div className="found-product-mark"><PackageCheck size={25}/></div>
          <span className="stock-status healthy">MATCHED PRODUCT</span>
          <h2>{found.name}</h2>
          <p>{found.category} · {found.brand || 'No brand specified'}</p>
          <div className="found-details">
            <div><small>MRP</small><b>₹{Number(found.mrp).toFixed(2)}</b></div>
            <div><small>SELLING PRICE</small><b>₹{Number(found.selling_price).toFixed(2)}</b></div>
            <div><small>STOCK</small><b>{found.stock_quantity} {found.unit}</b></div>
            <div><small>EXPIRY</small><b>{found.expiry_date || 'Not added'}</b></div>
          </div>
          <button className="primary-btn" onClick={scanAnother}><RotateCcw size={15}/> Scan another product</button>
        </div> : !manual ? <div className="scan-empty"><div className="scan-empty-icon"><ScanLine size={25}/></div><b>No product scanned yet</b><p>Scanned product information or a product registration form will show here.</p></div> : <form className="scan-manual-form" onSubmit={submitManual}>
          <div className="manual-form-title"><div><b>{form.name?'Review scanned product':'Register unrecognised product'}</b><small>Online details are prefilled when found. Enter your shop prices and stock before saving.</small></div><button type="button" className="icon-btn" onClick={()=>setManual(false)}><X size={17}/></button></div>
          <label>Scanned QR / barcode value</label>
          <input className="plain-field" value={form.product_code || manualCode} onChange={e=>setForm({...form,product_code:e.target.value})} placeholder="Enter code" required/>
          <label>Product name *</label><input className="plain-field" value={form.name} onChange={e=>setForm({...form,name:e.target.value})} placeholder="e.g. Aashirvaad Atta" required/>
          <div className="scanner-form-grid">
            <div><label>Category</label><select className="plain-field" value={form.category} onChange={e=>setForm({...form,category:e.target.value})}>{['Chawal','Daal','Milk','Spices','Oil','Sugar','Snacks','Other'].map(x=><option key={x}>{x}</option>)}</select></div>
            <div><label>Brand</label><input className="plain-field" value={form.brand} onChange={e=>setForm({...form,brand:e.target.value})} placeholder="Brand"/></div>
            <div><label>MRP (₹) *</label><input className="plain-field" type="number" min="0" step="0.01" value={form.mrp} onChange={e=>setForm({...form,mrp:e.target.value})} required/></div>
            <div><label>Purchase price (₹) *</label><input className="plain-field" type="number" min="0" step="0.01" value={form.purchase_price} onChange={e=>setForm({...form,purchase_price:e.target.value})} required/></div>
            <div><label>Selling price (₹) * (enter manually)</label><input className="plain-field" type="number" min="0" step="0.01" value={form.selling_price} onChange={e=>setForm({...form,selling_price:e.target.value})} required/></div>
            <div><label>Stock quantity *</label><input className="plain-field" type="number" min="0" step="0.01" value={form.stock_quantity} onChange={e=>setForm({...form,stock_quantity:e.target.value})} required/></div>
            <div><label>Unit</label><select className="plain-field" value={form.unit} onChange={e=>setForm({...form,unit:e.target.value})}>{['kg','g','litre','ml','pcs','packet','bag'].map(x=><option key={x}>{x}</option>)}</select></div>
            <div><label>Minimum stock</label><input className="plain-field" type="number" min="0" value={form.min_stock} onChange={e=>setForm({...form,min_stock:e.target.value})}/></div>
            <div><label>Manufacturing date</label><input className="plain-field" type="date" value={form.manufacturing_date} onChange={e=>setForm({...form,manufacturing_date:e.target.value})}/></div>
            <div><label>Expiry date</label><input className="plain-field" type="date" value={form.expiry_date} onChange={e=>setForm({...form,expiry_date:e.target.value})}/></div>
          </div>
          <button className="primary-btn scanner-save" type="submit" disabled={saving}><Save size={15}/>{saving?'Saving product…':'Save product details'}</button>
        </form>}
      </section>
    </div>
  </div>
}
