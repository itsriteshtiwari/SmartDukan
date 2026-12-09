import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode'
import { QRCodeSVG } from 'qrcode.react'
import {
  Search, ScanLine, Camera, CameraOff, Plus, Minus, Trash2, ShoppingCart,
  UserRound, ReceiptText, CheckCircle2, AlertCircle, LoaderCircle, X,
  PackageSearch, Barcode, RefreshCw, Banknote, Smartphone, ArrowLeftRight, Clock
} from 'lucide-react'
import { createProduct, createSale, findScannedProduct, getLooseBarcode, getProducts, getSettings, recordSalePayment } from '../services/api'

const money = value => `₹ ${Number(value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const isMeasuredUnit = unit => ['kg', 'g', 'gram', 'grams', 'l', 'lt', 'ltr', 'liter', 'litre', 'ml'].includes(String(unit || '').trim().toLowerCase())
const quantityStep = unit => {
  const u = String(unit || '').trim().toLowerCase()
  if (['kg', 'l', 'lt', 'ltr', 'liter', 'litre'].includes(u)) return 0.25
  if (['g', 'gram', 'grams', 'ml'].includes(u)) return 250
  return 1
}
const defaultQuantity = (unit, stock) => Math.min(quantityStep(unit), Number(stock) || 0)
const formatQuantity = (quantity, unit) => {
  const u = String(unit || '').trim()
  const lower = u.toLowerCase()
  const value = Number(quantity) || 0
  if (['kg', 'l', 'lt', 'ltr', 'liter', 'litre'].includes(lower) && value > 0 && value < 1) {
    const amount = Number((value * 1000).toFixed(0))
    return `${amount} ${lower === 'kg' ? 'g' : 'ml'}`
  }
  if (['g', 'gram', 'grams', 'ml'].includes(lower)) return `${Number(value.toFixed(3))} ${u}`
  return `${Number(value.toFixed(3))} ${u}`
}
const quickBlank = code => ({ name: '', category: 'Other', brand: '', product_code: code || '', unit: 'pcs', mrp: '', purchase_price: '0', selling_price: '', stock_quantity: '1', min_stock: '1', manufacturing_date: '', expiry_date: '', description: '' })

export default function Billing() {
  const [products, setProducts] = useState([])
  const [cart, setCart] = useState([])
  const [quantityDrafts, setQuantityDrafts] = useState({})
  const [search, setSearch] = useState('')
  const [barcode, setBarcode] = useState('')
  const [customer, setCustomer] = useState('Walk-in customer')
  const [discountPercent, setDiscountPercent] = useState('0')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [unknownCode, setUnknownCode] = useState('')
  const [quickForm, setQuickForm] = useState(quickBlank(''))
  const [quickOpen, setQuickOpen] = useState(false)
  const [unknownLooseForm, setUnknownLooseForm] = useState({ name: '', category: 'Chawal', unit: 'kg', price_per_unit: '', quantity: '500', quantity_unit: 'g' })
  const [looseScanProduct, setLooseScanProduct] = useState(null)
  const [looseAmount, setLooseAmount] = useState('500')
  const [looseAmountUnit, setLooseAmountUnit] = useState('g')
  const [lastBill, setLastBill] = useState(null)
  const [paymentOpen, setPaymentOpen] = useState(false)
  const [paymentMethod, setPaymentMethod] = useState('CASH')
  const [cashReceived, setCashReceived] = useState('')
  const [upiReference, setUpiReference] = useState('')
  const [upiConfirmed, setUpiConfirmed] = useState(false)
  const [shopSettings, setShopSettings] = useState(null)
  const [pendingCheckoutSale, setPendingCheckoutSale] = useState(null)
  const scannerRef = useRef(null)
  const scanLock = useRef(false)

  const loadProducts = useCallback(async () => {
    setLoading(true)
    try { setProducts(await getProducts()) }
    catch (e) { setError(e.message || 'Unable to load products.') }
    finally { setLoading(false) }
  }, [])

  useEffect(() => { loadProducts() }, [loadProducts])
  useEffect(() => { getSettings().then(setShopSettings).catch(() => setShopSettings(null)) }, [])

  const visibleProducts = useMemo(() => {
    const term = search.trim().toLowerCase()
    if (!term) return products.slice(0, 30)
    return products.filter(p => `${p.name} ${p.brand || ''} ${p.product_code || ''} ${p.category || ''}`.toLowerCase().includes(term)).slice(0, 50)
  }, [products, search])

  const subtotal = Number(cart.reduce((sum, item) => sum + item.quantity * item.selling_price, 0).toFixed(2))
  const safeDiscountPercent = Math.min(100, Math.max(0, Number(discountPercent) || 0))
  const discountAmount = Number((subtotal * safeDiscountPercent / 100).toFixed(2))
  const grandTotal = Number(Math.max(0, subtotal - discountAmount).toFixed(2))
  const cartCount = cart.length

  const addProduct = product => {
    setError(''); setNotice('')
    if (Number(product.stock_quantity) <= 0) {
      setError(`${product.name} is out of stock.`)
      return
    }
    const existing = cart.find(item => item.id === product.id)
    if (existing) {
      const step = quantityStep(product.unit)
      const nextQuantity = Number((existing.quantity + step).toFixed(3))
      if (nextQuantity > Number(product.stock_quantity)) {
        setError(`Only ${formatQuantity(Number(product.stock_quantity), product.unit)} available for ${product.name}.`)
        return
      }
      setCart(current => current.map(item => item.id === product.id ? { ...item, quantity: nextQuantity } : item))
      return
    }
    setCart(current => [...current, {
      id: product.id,
      name: product.name,
      code: product.product_code || '',
      unit: product.unit,
      selling_price: Number(product.selling_price),
      stock_quantity: Number(product.stock_quantity),
      quantity: defaultQuantity(product.unit, product.stock_quantity),
    }])
  }

  const changeQuantity = (id, nextValue) => {
    const product = products.find(p => p.id === id)
    const cartItem = cart.find(item => item.id === id)
    const next = Number(nextValue)
    if ((!product && !cartItem?.loose) || !Number.isFinite(next) || next <= 0) return
    const normalized = Number(next.toFixed(3))
    const unit = product?.unit || cartItem.unit
    if (!isMeasuredUnit(unit) && !Number.isInteger(normalized)) {
      setError(`${cartItem?.name || product.name} must be sold in whole ${unit} units.`)
      return
    }
    if (product && normalized > Number(product.stock_quantity)) {
      setError(`Only ${formatQuantity(Number(product.stock_quantity), product.unit)} available for ${product.name}.`)
      return
    }
    setError('')
    setCart(current => current.map(item => item.id === id ? { ...item, quantity: normalized } : item))
    setQuantityDrafts(current => { const nextDrafts = { ...current }; delete nextDrafts[id]; return nextDrafts })
  }

  const commitQuantityDraft = id => {
    const draft = quantityDrafts[id]
    if (draft === undefined) return
    if (draft.trim() !== '') changeQuantity(id, draft)
    setQuantityDrafts(current => { const nextDrafts = { ...current }; delete nextDrafts[id]; return nextDrafts })
  }

  const lookupCode = async rawCode => {
    const code = String(rawCode || '').trim()
    if (!code || scanLock.current) return
    scanLock.current = true
    setBarcode(code); setError(''); setNotice('')
    try {
      let looseProduct = null
      try { looseProduct = await getLooseBarcode(code) } catch (looseError) {
        if (!String(looseError.message).includes('404') && !String(looseError.message).toLowerCase().includes('not found')) throw looseError
      }
      if (looseProduct) {
        setLooseScanProduct(looseProduct)
        setLooseAmount('500')
        setLooseAmountUnit(looseProduct.unit === 'kg' ? 'g' : 'ml')
        setBarcode('')
        return
      }
      const product = await findScannedProduct(code)
      addProduct(product)
      setNotice(`${product.name} added to the bill.`)
      setBarcode('')
    } catch (e) {
      if (String(e.message).includes('404') || String(e.message).toLowerCase().includes('not registered')) {
        setUnknownCode(code)
        setUnknownLooseForm({ name: '', category: 'Chawal', unit: 'kg', price_per_unit: '', quantity: '500', quantity_unit: 'g' })
        setQuickOpen(true)
      } else {
        setError(e.message || 'Could not look up this barcode.')
      }
    } finally {
      scanLock.current = false
    }
  }

  const addUnknownLooseToCart = e => {
    e.preventDefault()
    const name = unknownLooseForm.name.trim()
    const rate = Number(unknownLooseForm.price_per_unit)
    const amount = Number(unknownLooseForm.quantity)
    if (!name || !(rate > 0) || !(amount > 0)) {
      setError('Enter product name, price per kg/litre and customer quantity.')
      return
    }
    const quantity = Number((unknownLooseForm.unit === 'kg'
      ? (unknownLooseForm.quantity_unit === 'g' ? amount / 1000 : amount)
      : (unknownLooseForm.quantity_unit === 'ml' ? amount / 1000 : amount)
    ).toFixed(3))
    if (!(quantity > 0)) { setError('Enter a valid customer quantity.'); return }
    const item = {
      id: `adhoc-loose-${Date.now()}-${Math.random().toString(36).slice(2,7)}`,
      loose: true, adHocLoose: true,
      looseDetails: { name, category: unknownLooseForm.category, unit: unknownLooseForm.unit,
        price_per_unit: rate, scanned_barcode: unknownCode },
      name, code: unknownCode, unit: unknownLooseForm.unit, selling_price: rate, quantity,
    }
    setCart(current => [...current, item])
    setNotice(`${name} · ${amount} ${unknownLooseForm.quantity_unit} added to this bill only.`)
    setQuickOpen(false); setUnknownCode(''); setBarcode(''); setError('')
  }

  const addLooseToCart = () => {
    if (!looseScanProduct) return
    const amount = Number(looseAmount)
    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Enter a quantity greater than zero.')
      return
    }
    const canonicalQuantity = looseScanProduct.unit === 'kg'
      ? (looseAmountUnit === 'g' ? amount / 1000 : amount)
      : (looseAmountUnit === 'ml' ? amount / 1000 : amount)
    if (!Number.isFinite(canonicalQuantity) || canonicalQuantity <= 0) {
      setError('Enter a valid quantity.')
      return
    }
    const quantity = Number(canonicalQuantity.toFixed(3))
    setCart(current => [...current, {
      id: `loose-${Date.now()}-${Math.random().toString(36).slice(2,7)}`,
      looseBarcode: looseScanProduct.barcode,
      loose: true,
      name: looseScanProduct.name,
      code: looseScanProduct.barcode,
      unit: looseScanProduct.unit,
      selling_price: Number(looseScanProduct.price_per_unit),
      quantity,
    }])
    setNotice(`${looseScanProduct.name} · ${amount} ${looseAmountUnit} added to the bill.`)
    setLooseScanProduct(null)
    setError('')
  }

  const startCamera = async () => {
    setError('')
    try {
      if (!document.getElementById('billing-qr-reader')) return
      const scanner = new Html5Qrcode('billing-qr-reader', {
        formatsToSupport: [
          Html5QrcodeSupportedFormats.QR_CODE,
          Html5QrcodeSupportedFormats.EAN_13,
          Html5QrcodeSupportedFormats.EAN_8,
          Html5QrcodeSupportedFormats.UPC_A,
          Html5QrcodeSupportedFormats.UPC_E,
          Html5QrcodeSupportedFormats.CODE_128,
        ],
        verbose: false,
      })
      scannerRef.current = scanner
      await scanner.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 240, height: 150 }, aspectRatio: 1.4 },
        decoded => {
          if (scanLock.current) return
          stopCamera()
          lookupCode(decoded)
        },
        () => {}
      )
      setScanning(true)
    } catch (e) {
      setError(`Camera could not start. Allow camera permission and use localhost or HTTPS. ${e.message || ''}`)
      setScanning(false)
    }
  }

  const stopCamera = async () => {
    const scanner = scannerRef.current
    if (scanner) {
      try { if (scanner.isScanning) await scanner.stop() } catch {}
      try { await scanner.clear() } catch {}
      scannerRef.current = null
    }
    setScanning(false)
  }

  useEffect(() => () => {
    const scanner = scannerRef.current
    if (scanner?.isScanning) scanner.stop().catch(() => {})
  }, [])

  const saveQuickProduct = async e => {
    e.preventDefault()
    const initialStock = Number(quickForm.stock_quantity)
    const price = Number(quickForm.selling_price)
    if (!quickForm.name.trim() || !(price > 0) || !(initialStock > 0)) {
      setError('Enter a product name, selling price and opening stock greater than zero.')
      return
    }
    setSaving(true); setError('')
    try {
      const created = await createProduct({
        ...quickForm,
        name: quickForm.name.trim(),
        mrp: Number(quickForm.mrp || price),
        purchase_price: Number(quickForm.purchase_price || 0),
        selling_price: price,
        stock_quantity: initialStock,
        min_stock: Number(quickForm.min_stock || 0),
        manufacturing_date: quickForm.manufacturing_date || null,
        expiry_date: quickForm.expiry_date || null,
      })
      await loadProducts()
      addProduct(created)
      setQuickOpen(false)
      setNotice(`${created.name} was added to inventory and the bill.`)
      setUnknownCode('')
    } catch (e) {
      setError(e.message || 'Could not register this product.')
    } finally { setSaving(false) }
  }

  const openCollectPayment = () => {
    if (!cart.length) { setError('Add at least one product to the bill.'); return }
    setError('')
    setPaymentMethod('CASH')
    setCashReceived(grandTotal.toFixed(2))
    setUpiReference('')
    setUpiConfirmed(false)
    setPendingCheckoutSale(null)
    setPaymentOpen(true)
  }

  const completeBill = async e => {
    e?.preventDefault?.()
    if (!cart.length && !pendingCheckoutSale) { setError('Add at least one product to the bill.'); return }
    const received = Number(cashReceived || 0)
    const amountDue = Number(pendingCheckoutSale?.total_amount ?? grandTotal)
    if (paymentMethod === 'CASH' && received < amountDue) {
      setError('Cash received must be at least the bill total.')
      return
    }
    if (paymentMethod === 'UPI' && !upiConfirmed) {
      setError('Confirm that you checked the successful UPI payment in your bank or UPI app.')
      return
    }
    setSaving(true); setError(''); setNotice('')
    try {
      let sale = pendingCheckoutSale
      if (!sale) {
        sale = await createSale({
          customer_name: customer.trim() || 'Walk-in customer',
          discount_percent: safeDiscountPercent,
          pay_later: paymentMethod === 'LATER',
          items: cart.map(item => item.adHocLoose
            ? ({ loose_item: item.looseDetails, quantity: item.quantity })
            : item.loose
              ? ({ loose_barcode: item.looseBarcode, quantity: item.quantity })
              : ({ product_id: item.id, quantity: item.quantity })),
        })
        setPendingCheckoutSale(sale)
      }
      if (paymentMethod === 'LATER') {
        setLastBill({ ...sale, status: 'PENDING_PAYMENT', payment_method: 'PAY LATER' })
        setCart([])
        setDiscountPercent('0')
        setBarcode('')
        setPaymentOpen(false)
        setPendingCheckoutSale(null)
        await loadProducts()
        setNotice(`Bill ${sale.invoice_number} saved as pending payment. Collect it later from the Payments section.`)
        return
      }

      const payment = await recordSalePayment(sale.id, {
        method: paymentMethod,
        amount_received: paymentMethod === 'CASH' ? received : null,
        reference: paymentMethod === 'UPI' ? upiReference.trim() : '',
        confirmed: paymentMethod === 'UPI' ? upiConfirmed : false,
      })
      setLastBill({ ...sale, status: 'PAID', payment_method: payment.method, total_amount: payment.amount })
      setCart([])
      setDiscountPercent('0')
      setBarcode('')
      setPaymentOpen(false)
      setPendingCheckoutSale(null)
      await loadProducts()
      setNotice(`Bill ${sale.invoice_number} saved and paid by ${payment.method}.`)
    } catch (e) {
      setError(e.message || 'Unable to complete payment.')
      await loadProducts()
    } finally { setSaving(false) }
  }

  const currentDue = Number(pendingCheckoutSale?.total_amount ?? grandTotal)
  const paymentCashChange = Math.max(0, Number(cashReceived || 0) - currentDue)
  const shopUpiId = shopSettings?.upi_id?.trim() || ''
  const paymentUpiUri = shopUpiId
    ? `upi://pay?pa=${encodeURIComponent(shopUpiId)}&pn=${encodeURIComponent(shopSettings?.shop_name || 'SmartDukaan')}&am=${currentDue.toFixed(2)}&cu=INR&tn=${encodeURIComponent(pendingCheckoutSale?.invoice_number || 'SmartDukaan bill')}`
    : ''


  const updateQuick = e => setQuickForm(current => ({ ...current, [e.target.name]: e.target.value }))

  return (
    <div className="page-stack billing-page">
      <div className="welcome-row">
        <div>
          <div className="eyebrow">PHASE 6 · DISCOUNT MANAGEMENT</div>
          <h1>New billing</h1>
          <p>Scan products, build the customer cart and save the bill.</p>
        </div>
        <button type="button" className="date-pill" onClick={loadProducts} disabled={loading}>
          <RefreshCw size={15}/> Refresh products
        </button>
      </div>

      {error && <div className="billing-alert error"><AlertCircle size={16}/><span>{error}</span><button onClick={()=>setError('')} aria-label="Dismiss"><X size={14}/></button></div>}
      {notice && <div className="billing-alert success"><CheckCircle2 size={16}/><span>{notice}</span><button onClick={()=>setNotice('')} aria-label="Dismiss"><X size={14}/></button></div>}

      {lastBill && <section className="billing-saved glass-card">
        <div className="saved-check"><CheckCircle2 size={20}/></div>
        <div className="saved-copy"><b>Bill saved successfully</b><span>{lastBill.invoice_number} · {lastBill.customer_name}</span></div>
        <strong>{money(lastBill.total_amount)}</strong>
        <button type="button" onClick={()=>setLastBill(null)} aria-label="Dismiss"><X size={16}/></button>
      </section>}

      <div className="billing-layout">
        <section className="panel glass-card billing-products-panel">
          <div className="panel-heading">
            <div><h3><PackageSearch size={17}/> Add products</h3><p>Search inventory or scan a barcode / QR code.</p></div>
            <span className="billing-count">{products.length} products</span>
          </div>

          <div className="billing-scan-row">
            <form className="billing-code-form" onSubmit={e=>{e.preventDefault();lookupCode(barcode)}}>
              <Barcode size={17}/>
              <input value={barcode} onChange={e=>setBarcode(e.target.value)} placeholder="Enter or scan barcode, then press Enter"/>
              <button type="submit" disabled={!barcode.trim()}><Plus size={15}/> Add</button>
            </form>
            <button type="button" className={`billing-camera-btn ${scanning?'active':''}`} onClick={scanning?stopCamera:startCamera}>
              {scanning?<CameraOff size={16}/>:<Camera size={16}/>} {scanning?'Stop camera':'Scan with camera'}
            </button>
          </div>
          <div id="billing-qr-reader" className={`billing-qr-reader ${scanning?'is-visible':''}`}/>

          <div className="billing-search"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search product name, brand or barcode..."/></div>

          {loading ? <div className="billing-empty"><LoaderCircle className="billing-spin"/> Loading your inventory...</div> :
            visibleProducts.length ? <div className="billing-product-list">
              {visibleProducts.map(product=><article className="billing-product-row" key={product.id}>
                <div className="billing-product-mark"><PackageSearch size={18}/></div>
                <div className="billing-product-info">
                  <b>{product.name}</b>
                  <small>{[product.brand,product.category,product.product_code].filter(Boolean).join(' · ')}</small>
                  <span>{money(product.selling_price)} / {product.unit} · Available: {formatQuantity(Number(product.stock_quantity), product.unit)}</span>
                </div>
                <button type="button" className="billing-add-btn" onClick={()=>addProduct(product)} disabled={Number(product.stock_quantity)<=0}><Plus size={16}/></button>
              </article>)}
            </div> : <div className="billing-empty"><PackageSearch size={22}/><b>No matching products</b><span>Try another search or scan a product code.</span></div>
          }
        </section>

        <section className="panel glass-card billing-cart-panel">
          <div className="panel-heading">
            <div><h3><ShoppingCart size={17}/> Current bill</h3><p>{cartCount} products in cart</p></div>
            <button type="button" className="billing-clear-btn" onClick={()=>setCart([])} disabled={!cart.length}>Clear</button>
          </div>

          <label className="billing-customer"><span><UserRound size={14}/> Customer name</span><input value={customer} onChange={e=>setCustomer(e.target.value)} maxLength={160} placeholder="Walk-in customer"/></label>

          {cart.length ? <div className="billing-cart-list">
            {cart.map(item=><article className="billing-cart-item" key={item.id}>
              <div className="cart-item-main"><b>{item.name}</b><small>{money(item.selling_price)} / {item.unit} × {formatQuantity(item.quantity, item.unit)}</small></div>
              <div className="cart-item-controls">
                <button type="button" onClick={()=>changeQuantity(item.id,Number((item.quantity-quantityStep(item.unit)).toFixed(3)))} disabled={item.quantity<=quantityStep(item.unit)} aria-label="Decrease quantity"><Minus size={13}/></button>
                <input type="number" min="0.001" step={isMeasuredUnit(item.unit)?'0.001':'1'} max={item.loose ? undefined : item.stock_quantity} value={quantityDrafts[item.id] ?? item.quantity} onChange={e=>setQuantityDrafts(current=>({...current,[item.id]:e.target.value}))} onBlur={()=>commitQuantityDraft(item.id)} aria-label={`Quantity of ${item.name}`}/>
                <button type="button" onClick={()=>changeQuantity(item.id,Number((item.quantity+quantityStep(item.unit)).toFixed(3)))} disabled={!item.loose && item.quantity+quantityStep(item.unit)>item.stock_quantity} aria-label="Increase quantity"><Plus size={13}/></button>
                <strong>{money(item.quantity*item.selling_price)}</strong>
                <button type="button" className="cart-remove" onClick={()=>setCart(current=>current.filter(x=>x.id!==item.id))} aria-label={`Remove ${item.name}`}><Trash2 size={14}/></button>
              </div>
              {isMeasuredUnit(item.unit) && <div className="billing-quantity-presets">
                <span>Quick weight / volume:</span>
                {(String(item.unit).toLowerCase()==='kg' ? [0.25,0.5,0.75,1] : ['g','gram','grams','ml'].includes(String(item.unit).toLowerCase()) ? [250,500,750,1000] : [0.25,0.5,0.75,1]).map(amount=><button key={amount} type="button" className={Math.abs(item.quantity-amount)<0.0001?'active':''} disabled={amount>item.stock_quantity} onClick={()=>changeQuantity(item.id,amount)}>{formatQuantity(amount,item.unit)}</button>)}
              </div>}
            </article>)}
          </div> : <div className="billing-cart-empty"><ShoppingCart size={25}/><b>Your bill is empty</b><span>Search or scan products to add them here.</span></div>}

          <div className="billing-total-block">
            <div><span>Items</span><b>{cartCount}</b></div>
            <div><span>Subtotal</span><b>{money(subtotal)}</b></div>
            <label className="billing-discount-control">
              <span>Discount (%)</span>
              <input
                type="number"
                min="0"
                max="100"
                step="0.01"
                value={discountPercent}
                onChange={e => setDiscountPercent(e.target.value === '' ? '' : String(Math.min(100, Math.max(0, Number(e.target.value) || 0))))}
                aria-label="Discount percentage"
              />
            </label>
            <div className="billing-discount-amount"><span>Discount amount</span><b>− {money(discountAmount)}</b></div>
            <div className="billing-grand-total"><span>Grand total</span><strong>{money(grandTotal)}</strong></div>
            <small>Discount is calculated on the bill subtotal. Choose cash or UPI to complete payment and save the bill.</small>
            <button type="button" className="billing-save-btn" onClick={openCollectPayment} disabled={!cart.length || saving}>
              {saving?<LoaderCircle size={17} className="billing-spin"/>:<ReceiptText size={17}/>} Make payment
            </button>
          </div>
        </section>
      </div>

      {paymentOpen && <div className="billing-modal-backdrop payment-modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget && !saving)setPaymentOpen(false)}}>
        <section className="billing-quick-modal glass-card billing-collect-modal">
          <div className="billing-modal-head">
            <div><span className="eyebrow">CHECKOUT</span><h2>COLLECT PAYMENT</h2><p>{customer.trim() || 'Walk-in customer'} · {cartCount} items</p></div>
            <button type="button" onClick={()=>!saving && setPaymentOpen(false)} aria-label="Close payment window"><X size={18}/></button>
          </div>
          <div className="billing-payment-due"><span>Amount to pay</span><strong>{money(currentDue)}</strong></div>
          <div className="billing-payment-methods">
            <button type="button" className={paymentMethod==='CASH'?'active':''} onClick={()=>{setPaymentMethod('CASH');setError('')}}><Banknote size={17}/> Cash</button>
            <button type="button" className={paymentMethod==='UPI'?'active':''} onClick={()=>{setPaymentMethod('UPI');setError('')}}><Smartphone size={17}/> UPI</button>
            <button type="button" className={paymentMethod==='LATER'?'active pay-later-active':''} onClick={()=>{setPaymentMethod('LATER');setError('')}}><Clock size={17}/> Pay later</button>
          </div>
          <form className="billing-quick-form" onSubmit={completeBill}>
            {paymentMethod==='LATER' ? <div className="billing-pay-later-note"><Clock size={17}/><span><b>Payment will remain pending</b><small>This bill will be saved now without recording a payment. You can collect cash or UPI later from the Payments section.</small></span></div> : paymentMethod==='CASH' ? <>
              <label>Cash received (₹)<input autoFocus type="number" min={currentDue} step="0.01" value={cashReceived} onChange={e=>setCashReceived(e.target.value)} required placeholder={currentDue.toFixed(2)}/></label>
              <div className="billing-cash-change"><span><ArrowLeftRight size={14}/> Change to return</span><b>{money(paymentCashChange)}</b></div>
            </> : <>
              {paymentUpiUri ? <div className="billing-upi-qr"><QRCodeSVG value={paymentUpiUri} size={190} bgColor="#ffffff" fgColor="#111827" level="M"/><b>Scan using any UPI app</b><span>{shopUpiId}</span><small>{money(currentDue)}</small></div> : <div className="billing-alert error"><AlertCircle size={15}/><span>Set your shop UPI ID in Shop Settings before accepting UPI payments.</span></div>}
              <label>UPI reference / transaction ID (optional)<input value={upiReference} onChange={e=>setUpiReference(e.target.value)} maxLength={160} placeholder="Enter transaction reference"/></label>
              <label className="billing-upi-confirm"><input type="checkbox" checked={upiConfirmed} onChange={e=>setUpiConfirmed(e.target.checked)}/><span>I verified that the payment was received in my UPI / bank app.</span></label>
              <small className="billing-payment-note">Payment is manually confirmed by the shop owner. Scanning the QR does not verify payment automatically.</small>
            </>}
            {error && <div className="billing-alert error"><AlertCircle size={15}/><span>{error}</span></div>}
            <div className="billing-quick-actions">
              <button type="button" className="billing-cancel-btn" onClick={()=>!saving && setPaymentOpen(false)}>Back to bill</button>
              <button type="submit" className="billing-save-btn" disabled={saving || (paymentMethod==='CASH' && Number(cashReceived||0)<currentDue) || (paymentMethod==='UPI' && (!upiConfirmed || !paymentUpiUri))}>{saving?<LoaderCircle size={15} className="billing-spin"/>:paymentMethod==='LATER'?<Clock size={15}/>:<CheckCircle2 size={15}/>} {paymentMethod==='LATER'?'Save bill as pending':'Save bill & confirm payment'}</button>
            </div>
          </form>
        </section>
      </div>}

      {looseScanProduct && <div className="billing-modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setLooseScanProduct(null)}}>
        <section className="billing-quick-modal glass-card">
          <div className="billing-modal-head"><div><span className="eyebrow">LOOSE PRODUCT · BARCODE MATCHED</span><h2>{looseScanProduct.name}</h2><p>{looseScanProduct.category} · ₹{Number(looseScanProduct.price_per_unit).toFixed(2)} per {looseScanProduct.unit === 'kg' ? 'kg' : 'litre'}</p></div><button type="button" onClick={()=>setLooseScanProduct(null)} aria-label="Close"><X size={18}/></button></div>
          <div className="billing-loose-quantity">
            <label>Customer quantity</label>
            <div className="billing-loose-quantity-row">
              <input type="number" min="0.001" step="any" value={looseAmount} onChange={e=>setLooseAmount(e.target.value)} autoFocus/>
              <select value={looseAmountUnit} onChange={e=>setLooseAmountUnit(e.target.value)}>
                {looseScanProduct.unit === 'kg' ? <><option value="g">grams (g)</option><option value="kg">kilograms (kg)</option></> : <><option value="ml">millilitres (ml)</option><option value="litre">litres (L)</option></>}
              </select>
            </div>
            <div className="billing-loose-calculation">
              <span>Calculated amount</span>
              <strong>{money(Number(looseScanProduct.price_per_unit) * (looseScanProduct.unit === 'kg' ? (looseAmountUnit === 'g' ? Number(looseAmount)/1000 : Number(looseAmount)) : (looseAmountUnit === 'ml' ? Number(looseAmount)/1000 : Number(looseAmount))) || 0)}</strong>
            </div>
          </div>
          <div className="billing-quick-actions"><button type="button" className="billing-cancel-btn" onClick={()=>setLooseScanProduct(null)}>Cancel</button><button type="button" className="billing-save-btn" onClick={addLooseToCart}><Plus size={15}/> Add to current bill</button></div>
        </section>
      </div>}

      {quickOpen && <div className="billing-modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setQuickOpen(false)}}>
        <section className="billing-quick-modal glass-card billing-loose-entry-modal">
          <div className="billing-modal-head">
            <div><span className="eyebrow">LOOSE PRODUCT · THIS BILL ONLY</span><h2>Add loose product to bill</h2><p>Not found in inventory. Enter the product details and customer quantity; nothing will be saved to Products.</p></div>
            <button type="button" onClick={()=>setQuickOpen(false)} aria-label="Close"><X size={18}/></button>
          </div>
          <form onSubmit={addUnknownLooseToCart} className="billing-quick-form">
            <label>Scanned barcode<input value={unknownCode} readOnly/></label>
            <div className="billing-quick-grid">
              <label>Product name *<input value={unknownLooseForm.name} onChange={e=>setUnknownLooseForm(v=>({...v,name:e.target.value}))} required placeholder="e.g. Loose Basmati Chawal"/></label>
              <label>Category *<select value={unknownLooseForm.category} onChange={e=>setUnknownLooseForm(v=>({...v,category:e.target.value}))}><option>Chawal</option><option>Daal</option><option>Spices</option><option>Other</option><option>Household Care</option><option>Milk</option></select></label>
              <label>Price unit *<select value={unknownLooseForm.unit} onChange={e=>setUnknownLooseForm(v=>({...v,unit:e.target.value,quantity_unit:e.target.value==='kg'?'g':'ml'}))}><option value="kg">Per kilogram (kg)</option><option value="litre">Per litre (L)</option></select></label>
              <label>Selling price per {unknownLooseForm.unit === 'kg' ? 'kg' : 'litre'} (₹) *<input type="number" min="0.01" step="0.01" value={unknownLooseForm.price_per_unit} onChange={e=>setUnknownLooseForm(v=>({...v,price_per_unit:e.target.value}))} required placeholder="e.g. 70"/></label>
              <label>Customer quantity *<input type="number" min="0.001" step="any" value={unknownLooseForm.quantity} onChange={e=>setUnknownLooseForm(v=>({...v,quantity:e.target.value}))} required/></label>
              <label>Quantity unit *<select value={unknownLooseForm.quantity_unit} onChange={e=>setUnknownLooseForm(v=>({...v,quantity_unit:e.target.value}))}>{unknownLooseForm.unit==='kg'?<><option value="g">Grams (g)</option><option value="kg">Kilograms (kg)</option></>:<><option value="ml">Millilitres (ml)</option><option value="litre">Litres (L)</option></>}</select></label>
            </div>
            <div className="billing-loose-inline-total"><span>Calculated amount</span><strong>{money((Number(unknownLooseForm.price_per_unit)||0) * (unknownLooseForm.unit==='kg' ? (unknownLooseForm.quantity_unit==='g' ? (Number(unknownLooseForm.quantity)||0)/1000 : Number(unknownLooseForm.quantity)||0) : (unknownLooseForm.quantity_unit==='ml' ? (Number(unknownLooseForm.quantity)||0)/1000 : Number(unknownLooseForm.quantity)||0)))}</strong></div>
            <div className="billing-quick-actions"><span className="billing-loose-not-saved">Not saved in Products</span><button type="button" className="billing-cancel-btn" onClick={()=>setQuickOpen(false)}>Cancel</button><button type="submit" className="billing-save-btn"><Plus size={15}/> Add to this bill</button></div>
          </form>
        </section>
      </div>}
    </div>
  )
}
