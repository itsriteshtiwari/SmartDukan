import { NavLink } from 'react-router-dom'
import {
  LayoutDashboard,
  Package,
  ScanLine,
  QrCode,
  ShoppingCart,
  ReceiptText,
  Wallet,
  ChartNoAxesCombined,
  CalendarClock,
  Settings,
  Store,
  LogOut,
  X,
} from 'lucide-react'

const navigationLinks = [
  { label: 'Overview', path: '/', icon: LayoutDashboard },
  { label: 'Products', path: '/products', icon: Package },
  { label: 'QR Scanner', path: '/scanner', icon: ScanLine },
  { label: 'Generate QR', path: '/qr-labels', icon: QrCode },
  { label: 'New billing', path: '/billing', icon: ShoppingCart, tag: 'POS' },
  { label: 'All bills', path: '/bills', icon: ReceiptText },
  { label: 'Payments', path: '/payments', icon: Wallet },
  { label: 'Sales reports', path: '/reports', icon: ChartNoAxesCombined },
  { label: 'Expiry tracking', path: '/expiry', icon: CalendarClock },
  { label: 'Shop settings', path: '/settings', icon: Settings },
]

export default function Sidebar({ open, onClose, onLogout, shopName }) {
  const closeMobileMenu = () => {
    if (onClose) onClose()
  }

  return (
    <>
      {open && (
        <button
          type="button"
          className="mobile-scrim"
          onClick={closeMobileMenu}
          aria-label="Close navigation menu"
        />
      )}

      <aside
        className={`sidebar ${open ? 'sidebar-open' : ''}`}
        aria-label="Main navigation"
      >
        <div className="brand-row">
          <div className="brand-mark">
            <Store size={21} />
          </div>

          <div className="brand-copy">
            <strong>SmartDukaan</strong>
            <small>RETAIL CONTROL CENTER</small>
          </div>

          <button
            type="button"
            className="icon-btn mobile-close"
            onClick={closeMobileMenu}
            aria-label="Close navigation menu"
          >
            <X size={19} />
          </button>
        </div>

        <div className="shop-chip" title={shopName || ''}>
          <span className="status-dot" />
          <span className="shop-chip-name">{shopName || 'Loading shop...'}</span>
        </div>

        <div className="nav-caption">WORKSPACE</div>

        <nav className="side-nav">
          {navigationLinks.map(({ label, path, icon: Icon, tag }) => (
            <NavLink
              key={path}
              to={path}
              end={path === '/'}
              onClick={closeMobileMenu}
              className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
            >
              <Icon size={18} />
              <span className="nav-link-label">{label}</span>
              {tag && <span className="nav-new">{tag}</span>}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <button
            type="button"
            className="logout-btn"
            onClick={onLogout}
          >
            <LogOut size={17} />
            <span>Sign out</span>
          </button>
          <div className="version">SMARTDUKAAN WORKSPACE</div>
        </div>
      </aside>
    </>
  )
}
