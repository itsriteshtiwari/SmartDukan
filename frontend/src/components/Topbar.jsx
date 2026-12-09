import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Bell, Menu, Search, ChevronDown, Store, LogOut, Settings,
  CheckCheck, AlertTriangle, CalendarClock, Package, X, UserRound
} from 'lucide-react'
import { getProducts } from '../services/api'

const READ_KEY = 'smartdukaan_read_notifications'

function readIds() {
  try { return JSON.parse(localStorage.getItem(READ_KEY) || '[]') }
  catch { return [] }
}

export default function Topbar({ onMenu, onLogout, shopName, ownerName }) {
  const navigate = useNavigate()
  const displayOwnerName = ownerName?.trim() || 'Owner'
  const ownerInitial = displayOwnerName.charAt(0).toUpperCase()
  const [ownerOpen,setOwnerOpen] = useState(false)
  const [notificationsOpen,setNotificationsOpen] = useState(false)
  const [searchOpen,setSearchOpen] = useState(false)
  const [search,setSearch] = useState('')
  const [searchResults,setSearchResults] = useState([])
  const [notifications,setNotifications] = useState([])
  const [read,setRead] = useState(readIds)
  const [notificationTab,setNotificationTab] = useState('unread')
  const [searchLoading,setSearchLoading] = useState(false)
  const ownerAnchorRef = useRef(null)
  const notificationAnchorRef = useRef(null)
  const searchAnchorRef = useRef(null)

  // Close header popovers whenever the user clicks outside them.
  useEffect(() => {
    const handlePointerDown = event => {
      const target = event.target
      if (!ownerAnchorRef.current?.contains(target)) setOwnerOpen(false)
      if (!notificationAnchorRef.current?.contains(target)) setNotificationsOpen(false)
      if (!searchAnchorRef.current?.contains(target)) setSearchOpen(false)
    }
    const handleKeyDown = event => {
      if (event.key === 'Escape') {
        setOwnerOpen(false)
        setNotificationsOpen(false)
        setSearchOpen(false)
      }
    }
    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [])

  useEffect(() => {
    if (!search.trim()) { setSearchResults([]); return }
    let active = true
    setSearchLoading(true)
    const timer = setTimeout(() => {
      getProducts({search:search.trim()})
        .then(items => { if(active) setSearchResults(items.slice(0,6)) })
        .catch(() => { if(active) setSearchResults([]) })
        .finally(() => { if(active) setSearchLoading(false) })
    },250)
    return () => { active=false; clearTimeout(timer) }
  },[search])

  useEffect(() => {
    let active = true
    const loadInventoryAlerts = () => {
      getProducts()
        .then(items => {
          if (!active) return
          const today = new Date()
          today.setHours(0, 0, 0, 0)
          const soon = new Date(today)
          soon.setDate(soon.getDate() + 30)
          const alerts = []
          items.forEach(p => {
            const quantity = Number(p.stock_quantity || 0)
            if (quantity <= 0) {
              alerts.push({
                id:`out-stock-${p.id}`, type:'out-stock', title:`Out of stock: ${p.name}`,
                message:`No stock is currently available. Add inventory before the next sale.`,
                time:'Out-of-stock alert', icon:'stock'
              })
            } else if (quantity <= Number(p.min_stock || 0)) {
              alerts.push({
                id:`low-${p.id}`, type:'low', title:`Low stock: ${p.name}`,
                message:`Only ${quantity} ${p.unit} remaining. Minimum level is ${p.min_stock}.`,
                time:'Inventory alert', icon:'stock'
              })
            }
            if (p.expiry_date && Number(p.stock_quantity) > 0) {
              const expiry = new Date(`${p.expiry_date}T00:00:00`)
              const expiryText = expiry.toLocaleDateString('en-IN')
              if (expiry < today) {
                alerts.push({
                  id:`expired-${p.id}`, type:'expiry', title:`Expired: ${p.name}`,
                  message:`${p.stock_quantity} ${p.unit} in stock. Expired on ${expiryText}.`,
                  time:'Expired inventory', icon:'expiry'
                })
              } else if (expiry <= soon) {
                const days = Math.ceil((expiry - today) / 86400000)
                alerts.push({
                  id:`expiry-${p.id}`, type:'expiry', title:`Expiring soon: ${p.name}`,
                  message:`${p.stock_quantity} ${p.unit} in stock. Expires ${expiryText}${days===0?' (today)':` (in ${days} days)`}.`,
                  time:'Expiry alert', icon:'expiry'
                })
              }
            }
          })
          setNotifications(alerts)
        })
        .catch(() => { if(active) setNotifications([]) })
    }
    loadInventoryAlerts()
    const refreshId = window.setInterval(loadInventoryAlerts, 5 * 60 * 1000)
    return () => { active=false; window.clearInterval(refreshId) }
  },[])

  const unreadCount = notifications.filter(n=>!read.includes(n.id)).length
  const visibleNotifications = useMemo(
    () => notifications.filter(n => notificationTab === 'all' || (notificationTab === 'unread' ? !read.includes(n.id) : read.includes(n.id))),
    [notifications,notificationTab,read]
  )

  const markRead = id => {
    const next = read.includes(id) ? read : [...read,id]
    setRead(next); localStorage.setItem(READ_KEY,JSON.stringify(next))
  }
  const markAllRead = () => {
    const next = [...new Set([...read,...notifications.map(n=>n.id)])]
    setRead(next); localStorage.setItem(READ_KEY,JSON.stringify(next))
  }
  const goToProductSearch = value => {
    const q = (value ?? search).trim()
    if (!q) return
    navigate(`/products?search=${encodeURIComponent(q)}`)
    setSearch(q); setSearchOpen(false); setSearchResults([])
  }
  const chooseResult = product => {
    navigate(`/products?search=${encodeURIComponent(product.name)}`)
    setSearch(product.name); setSearchOpen(false); setSearchResults([])
  }

  return <header className="topbar">
    <button className="icon-btn menu-trigger" onClick={onMenu} aria-label="Open menu"><Menu size={21}/></button>
    <div className="topbar-context"><span className="context-label">YOUR WORKSPACE</span><strong>{shopName || 'My SmartDukaan'}</strong></div>
    <div className="topbar-right">
      <div ref={searchAnchorRef} className={`header-search-wrap ${searchOpen?'search-active':''}`}>
        <form className="search-box" onSubmit={e=>{e.preventDefault();goToProductSearch()}}>
          <button type="submit" className="search-submit" aria-label="Search products"><Search size={16}/></button>
          <input value={search} onFocus={()=>setSearchOpen(true)} onChange={e=>{setSearch(e.target.value);setSearchOpen(true)}} onKeyDown={e=>{if(e.key==='Escape'){setSearchOpen(false);setSearch('')}}} placeholder="Search products..."/>
          {search && <button type="button" className="search-clear" onClick={()=>setSearch('')} aria-label="Clear search"><X size={13}/></button>}
          <kbd>↵</kbd>
        </form>
        {searchOpen && search.trim() && <div className="search-results glass-popover">
          <div className="popover-overline">PRODUCT RESULTS</div>
          {searchLoading ? <div className="popover-empty">Searching inventory…</div> :
            searchResults.length ? searchResults.map(p=><button key={p.id} className="search-result" onClick={()=>chooseResult(p)}>
              <span className="search-result-icon"><Package size={15}/></span>
              <span><b>{p.name}</b><small>{p.category} · {p.stock_quantity} {p.unit} in stock</small></span>
              <span className="search-result-price">₹{Number(p.selling_price).toFixed(2)}</span>
            </button>) : <div className="popover-empty">No matching product found.</div>}
          <button className="search-all" onClick={()=>goToProductSearch()}>See all matching products <span>→</span></button>
        </div>}
      </div>
      <div ref={notificationAnchorRef} className="header-popover-anchor">
        <button className={`icon-btn notification-btn ${notificationsOpen?'header-control-active':''}`} aria-label="Notifications" onClick={()=>{setNotificationsOpen(v=>!v);setOwnerOpen(false);setSearchOpen(false)}}><Bell size={19}/>{unreadCount>0&&<i/>}</button>
        {notificationsOpen && <div className="notification-popover glass-popover">
          <div className="notification-head"><div><b>Notifications</b><small>{unreadCount} unread alert{unreadCount===1?'':'s'}</small></div><button onClick={markAllRead} disabled={!unreadCount}><CheckCheck size={14}/> Mark all read</button></div>
          <div className="notification-tabs">
            {['unread','all','read'].map(tab=><button key={tab} className={notificationTab===tab?'active':''} onClick={()=>setNotificationTab(tab)}>{tab==='all'?'All':tab==='unread'?'Unread':'Read'}</button>)}
          </div>
          <div className="notification-list">
            {visibleNotifications.length ? visibleNotifications.map(n=><button key={n.id} className={`notification-item ${read.includes(n.id)?'is-read':'is-unread'}`} onClick={()=>{markRead(n.id);navigate(n.type==='expiry'?(n.id.startsWith('expired-')?'/expiry?status=expired':'/expiry?status=expiring'):n.type==='out-stock'?'/expiry?status=out-of-stock':'/products');setNotificationsOpen(false)}}>
              <span className={`notification-icon ${n.icon==='expiry'?'expiry':'stock'}`}>{n.icon==='expiry'?<CalendarClock size={16}/>:<AlertTriangle size={16}/>}</span>
              <span className="notification-copy"><b>{n.title}</b><small>{n.message}</small><em>{n.time}</em></span>
              {!read.includes(n.id)&&<span className="unread-dot"/>}
            </button>) : <div className="notification-empty"><CheckCheck size={22}/><b>{notificationTab==='unread'?'You are all caught up':'No notifications yet'}</b><small>Stock and expiry alerts will appear here.</small></div>}
          </div>
          <div className="notification-foot">Alerts are based on your saved inventory.</div>
        </div>}
      </div>
      <div ref={ownerAnchorRef} className="header-popover-anchor owner-anchor">
        <button className={`owner-trigger ${ownerOpen?'header-control-active':''}`} onClick={()=>{setOwnerOpen(v=>!v);setNotificationsOpen(false);setSearchOpen(false)}} aria-expanded={ownerOpen}>
          <span className="avatar">{ownerInitial}</span><span className="profile-name"><strong>{displayOwnerName}</strong><small>Administrator</small></span><ChevronDown size={15} className="muted-icon"/>
        </button>
        {ownerOpen && <div className="owner-popover glass-popover">
          <div className="owner-card"><span className="avatar large-avatar">{ownerInitial}</span><span><b>{displayOwnerName}</b><small>{shopName || 'My SmartDukaan'}</small></span></div>
          <button onClick={()=>{navigate('/settings');setOwnerOpen(false)}}><Settings size={16}/> Shop settings</button>
          <button onClick={()=>{setOwnerOpen(false);onLogout()}} className="owner-logout"><LogOut size={16}/> Sign out</button>
        </div>}
      </div>
    </div>
  </header>
}
