import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Boxes,
  CircleAlert,
  Clock3,
  IndianRupee,
  Package,
  Plus,
  QrCode,
  RefreshCw,
  ScanLine,
  Settings as SettingsIcon,
  Store,
  TrendingDown,
} from 'lucide-react'

import Sidebar from '../components/Sidebar'
import Topbar from '../components/Topbar'
import Settings from './Settings'
import Products from './Products'
import Scanner from './Scanner'
import Billing from './Billing'
import Payments from './Payments'
import Bills from './Bills'
import SalesReports from './SalesReports'
import ExpiryTracking from './ExpiryTracking'
import { getProducts, getProductSummary, getSettings } from '../services/api'

const pageTitles = {
  '/': 'Overview',
  '/products': 'Products',
  '/scanner': 'QR Scanner',
  '/qr-labels': 'Generate QR',
  '/billing': 'New billing',
  '/bills': 'All bills',
  '/payments': 'Payments',
  '/reports': 'Sales reports',
  '/expiry': 'Expiry tracking',
  '/settings': 'Shop settings',
}

const formatMoney = value =>
  `₹ ${Number(value || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`

const formatNumber = value =>
  Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })

const getGreeting = () => {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

function DashboardStat({ icon: Icon, label, value, helper, tone = 'violet' }) {
  return (
    <article className="stat-card glass-card">
      <div className="stat-top">
        <span className={`stat-icon ${tone}`}>
          <Icon size={19} />
        </span>
        <span className="dashboard-stat-context">INVENTORY</span>
      </div>
      <p className="stat-label">{label}</p>
      <div className="stat-value">{value}</div>
      <div className="stat-foot">
        <span className="neutral-text">{helper}</span>
      </div>
    </article>
  )
}

function Overview({ shop, summary, products, lowStockProducts, loading, error, onRefresh, navigate }) {
  const categorySummary = useMemo(() => {
    const totals = new Map()
    products.forEach(product => {
      const category = product.category || 'Other'
      totals.set(category, (totals.get(category) || 0) + 1)
    })

    return [...totals.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6)
  }, [products])

  const maxCategoryCount = Math.max(1, ...categorySummary.map(item => item.count))
  const dateText = new Intl.DateTimeFormat('en-IN', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(new Date())

  const ownerName = shop?.owner_name?.trim()
  const shopName = shop?.shop_name?.trim()

  return (
    <div className="page-stack dashboard-overview">
      <div className="welcome-row">
        <div>
          <div className="eyebrow">{dateText.toUpperCase()}</div>
          <h1>
            {getGreeting()}{ownerName ? `, ${ownerName}` : ''}
            <span className="wave">✦</span>
          </h1>
          <p>
            {shopName
              ? `Here is the current inventory overview for ${shopName}.`
              : 'Here is the current overview of your shop.'}
          </p>
        </div>

        <button type="button" className="date-pill" onClick={onRefresh} disabled={loading}>
          <RefreshCw size={15} className={loading ? 'dashboard-spin' : ''} />
          Refresh data
        </button>
      </div>

      {error && (
        <div className="dashboard-alert" role="alert">
          <CircleAlert size={17} />
          <span>{error}</span>
          <button type="button" onClick={onRefresh}>Try again</button>
        </div>
      )}

      <div className="section-heading">
        <div>
          <h2>Inventory overview</h2>
          <p>Live figures calculated from your saved products.</p>
        </div>
        <button type="button" className="text-action" onClick={() => navigate('/products')}>
          Manage products <ArrowUpRight size={15} />
        </button>
      </div>

      <div className="stats-grid">
        <DashboardStat
          icon={Package}
          label="Total products"
          value={loading ? '—' : formatNumber(summary?.total_products)}
          helper="Products in your inventory"
          tone="violet"
        />
        <DashboardStat
          icon={Boxes}
          label="Total stock units"
          value={loading ? '—' : formatNumber(summary?.total_units)}
          helper="Combined available quantity"
          tone="blue"
        />
        <DashboardStat
          icon={AlertTriangle}
          label="Low stock products"
          value={loading ? '—' : formatNumber(summary?.low_stock_count)}
          helper="At or below minimum stock"
          tone="amber"
        />
        <DashboardStat
          icon={IndianRupee}
          label="Inventory cost value"
          value={loading ? '—' : formatMoney(summary?.inventory_cost_value)}
          helper="Purchase cost × available stock"
          tone="teal"
        />
      </div>

      <div className="main-grid dashboard-data-grid">
        <section className="panel glass-card dashboard-panel">
          <div className="panel-heading">
            <div>
              <h3>Products by category</h3>
              <p>Category distribution from your saved inventory.</p>
            </div>
            <Package size={18} className="muted-icon" />
          </div>

          {loading ? (
            <div className="dashboard-empty">Loading category data...</div>
          ) : categorySummary.length ? (
            <div className="category-breakdown">
              {categorySummary.map(item => (
                <div className="category-row" key={item.name}>
                  <div className="category-row-label">
                    <span>{item.name}</span>
                    <strong>{item.count}</strong>
                  </div>
                  <div className="category-track">
                    <span style={{ width: `${(item.count / maxCategoryCount) * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="dashboard-empty">
              <Package size={22} />
              <strong>No products added yet</strong>
              <span>Add your first product to see category statistics.</span>
              <button type="button" className="text-action" onClick={() => navigate('/products')}>
                Add product <ArrowRight size={14} />
              </button>
            </div>
          )}
        </section>

        <section className="panel glass-card dashboard-panel">
          <div className="panel-heading">
            <div>
              <h3>Inventory actions</h3>
              <p>Shortcuts to your shop's working modules.</p>
            </div>
            <Store size={18} className="muted-icon" />
          </div>

          <div className="quick-actions">
            <button type="button" onClick={() => navigate('/products')}>
              <span className="quick-icon q-teal"><Plus size={19} /></span>
              <span><b>Add or manage products</b><small>Update product details and stock levels</small></span>
              <ArrowUpRight size={16} />
            </button>
            <button type="button" onClick={() => navigate('/scanner')}>
              <span className="quick-icon q-blue"><ScanLine size={19} /></span>
              <span><b>Scan a product</b><small>Find a product using its barcode or QR</small></span>
              <ArrowUpRight size={16} />
            </button>
            <button type="button" onClick={() => navigate('/qr-labels')}>
              <span className="quick-icon q-amber"><QrCode size={19} /></span>
              <span><b>Generate QR label</b><small>Create a label for an inventory product</small></span>
              <ArrowUpRight size={16} />
            </button>
            <button type="button" onClick={() => navigate('/settings')}>
              <span className="quick-icon q-violet"><SettingsIcon size={19} /></span>
              <span><b>Shop settings</b><small>Manage your shop information</small></span>
              <ArrowUpRight size={16} />
            </button>
          </div>
        </section>
      </div>

      <section className="panel glass-card dashboard-panel low-stock-panel">
        <div className="panel-heading">
          <div>
            <h3><TrendingDown size={17} /> Low stock attention</h3>
            <p>Products whose available quantity has reached the minimum stock level.</p>
          </div>
          <button type="button" className="text-action" onClick={() => navigate('/products')}>
            View products <ArrowRight size={15} />
          </button>
        </div>

        {loading ? (
          <div className="dashboard-empty">Checking stock levels...</div>
        ) : lowStockProducts.length ? (
          <div className="table-scroll">
            <table className="dashboard-table">
              <thead>
                <tr>
                  <th>PRODUCT</th>
                  <th>CATEGORY</th>
                  <th>AVAILABLE STOCK</th>
                  <th>MINIMUM STOCK</th>
                  <th>STATUS</th>
                </tr>
              </thead>
              <tbody>
                {lowStockProducts.slice(0, 6).map(product => (
                  <tr key={product.id}>
                    <td className="dashboard-product-name">{product.name}</td>
                    <td>{product.category || 'Other'}</td>
                    <td>{formatNumber(product.stock_quantity)} {product.unit}</td>
                    <td>{formatNumber(product.min_stock)} {product.unit}</td>
                    <td><span className="dashboard-low-stock-badge">Restock needed</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="dashboard-empty">
            <Boxes size={22} />
            <strong>No low-stock products</strong>
            <span>All saved products are currently above their minimum stock levels.</span>
          </div>
        )}
      </section>

      <div className="bottom-note">
        <Clock3 size={15} />
        Dashboard values are read from your SmartDukaan database. Sales and billing figures will appear after those modules are implemented.
      </div>
    </div>
  )
}

function Placeholder({ title }) {
  return (
    <div className="placeholder glass-card">
      <div className="placeholder-icon"><Store size={25} /></div>
      <span className="eyebrow">WORKSPACE MODULE</span>
      <h2>{title}</h2>
      <p>This module will be connected to its own database records and workflows when we implement it.</p>
    </div>
  )
}

export default function Dashboard({ onLogout }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [shop, setShop] = useState(null)
  const [summary, setSummary] = useState(null)
  const [products, setProducts] = useState([])
  const [lowStockProducts, setLowStockProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const location = useLocation()
  const navigate = useNavigate()
  const title = pageTitles[location.pathname] || 'Workspace'

  const loadDashboard = useCallback(async () => {
    setLoading(true)
    setError('')

    try {
      const [settingsData, summaryData, productData, lowStockData] = await Promise.all([
        getSettings(),
        getProductSummary(),
        getProducts(),
        getProducts({ low_stock: true }),
      ])

      setShop(settingsData)
      setSummary(summaryData)
      setProducts(productData)
      setLowStockProducts(lowStockData)
    } catch (loadError) {
      setError(loadError.message || 'Unable to load dashboard data.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    document.title = `${title} · SmartDukaan`
  }, [title])

  useEffect(() => {
    loadDashboard()
  }, [loadDashboard])

  const shopName = shop?.shop_name || ''
  const ownerName = shop?.owner_name?.trim() || 'Owner'

  const page = location.pathname === '/'
    ? (
      <Overview
        shop={shop}
        summary={summary}
        products={products}
        lowStockProducts={lowStockProducts}
        loading={loading}
        error={error}
        onRefresh={loadDashboard}
        navigate={navigate}
      />
    )
    : location.pathname === '/settings'
      ? <Settings
          onShopNameChange={name => setShop(current => ({ ...current, shop_name: name }))}
          onOwnerNameChange={name => setShop(current => ({ ...current, owner_name: name }))}
        />
      : location.pathname === '/products'
        ? <Products />
        : location.pathname === '/scanner'
          ? <Scanner />
          : location.pathname === '/billing'
            ? <Billing />
            : location.pathname === '/payments'
              ? <Payments />
              : location.pathname === '/bills'
                ? <Bills />
                : location.pathname === '/reports'
                  ? <SalesReports />
                  : location.pathname === '/expiry'
                    ? <ExpiryTracking />
                    : <Placeholder title={title} />

  return (
    <div className="app-shell">
      <Sidebar
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        onLogout={onLogout}
        shopName={shopName}
      />

      <div className="app-main">
        <Topbar
          onMenu={() => setMenuOpen(true)}
          onLogout={onLogout}
          shopName={shopName}
          ownerName={ownerName}
        />
        <main className="content-area">{page}</main>
      </div>
    </div>
  )
}
