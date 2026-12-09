const API_BASE = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000').replace(/\/$/, '')

async function request(path, options = {}) {
  const headers = { ...(options.headers || {}) }
  const token = localStorage.getItem('sd_owner_token')
  if (token) headers.Authorization = `Bearer ${token}`
  // Only JSON requests with a body need this header. Avoid unnecessary CORS preflights on GET.
  if (options.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json'
  let response
  try {
    response = await fetch(`${API_BASE}${path}`, { ...options, headers })
  } catch (error) {
    throw new Error(`Cannot reach SmartDukaan backend at ${API_BASE}. Start FastAPI and check that it is running. (${error.message})`)
  }
  if (!response.ok) {
    const detail = await response.json().catch(() => ({}))
    throw new Error(detail.detail || detail.message || `Backend request failed (${response.status})`)
  }
  if (response.status === 204) return null
  return response.json()
}

export const getSettings = () => request('/api/settings')
export const saveSettings = (data) => request('/api/settings', {
  method: 'PUT', body: JSON.stringify(data),
})
export const getProducts = (params = {}) => {
  const query = new URLSearchParams()
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') query.set(key, value)
  })
  return request(`/api/products${query.toString() ? `?${query}` : ''}`)
}
export const getProductSummary = () => request('/api/products/summary')
export const getProductCategories = () => request('/api/products/categories')
export const createProduct = (data) => request('/api/products', { method: 'POST', body: JSON.stringify(data) })
export const updateProduct = (id, data) => request(`/api/products/${id}`, { method: 'PUT', body: JSON.stringify(data) })
export const deleteProduct = (id) => request(`/api/products/${id}`, { method: 'DELETE' })

export const findScannedProduct = (code) => request(`/api/products/scan/${encodeURIComponent(code)}`)

// Look up a scanned barcode in the external Open Food Facts catalogue
export const lookupBarcodeProduct = (code) => request(`/api/barcode/lookup/${encodeURIComponent(code)}`)

// Look up a barcode and automatically add a recognised product to inventory.
export const registerScannedBarcode = (code) => request(`/api/barcode/scan/${encodeURIComponent(code)}`, { method: 'POST' })

// Assign or retrieve a stable internal code for printing a product QR label.
export const generateProductQrCode = (id) => request(`/api/products/${id}/qr-code`, { method: 'POST' })


export const createSale = (data) => request('/api/sales', {
  method: 'POST',
  body: JSON.stringify(data),
})
export const getSales = (limit = 100) => request(`/api/sales?limit=${encodeURIComponent(limit)}`)
export const getSale = (id) => request(`/api/sales/${encodeURIComponent(id)}`)


export const recordSalePayment = (saleId, data) => request(`/api/sales/${encodeURIComponent(saleId)}/payment`, {
  method: 'POST',
  body: JSON.stringify(data),
})
export const getPayments = (limit = 100) => request(`/api/payments?limit=${encodeURIComponent(limit)}`)

export const getSalesReport = (startDate, endDate) => {
  const query = new URLSearchParams()
  if (startDate) query.set('start_date', startDate)
  if (endDate) query.set('end_date', endDate)
  return request(`/api/reports/sales${query.toString() ? `?${query}` : ''}`)
}

export const createLooseBarcode = data => request('/api/loose-barcodes', {
  method: 'POST',
  body: JSON.stringify(data),
})
export const getLooseBarcode = barcode => request(`/api/loose-barcodes/${encodeURIComponent(barcode)}`)

export const loginOwner = (email, password) => request('/api/auth/login', {
  method: 'POST',
  body: JSON.stringify({ email, password }),
})
export const logoutOwner = () => request('/api/auth/logout', { method: 'POST' })
