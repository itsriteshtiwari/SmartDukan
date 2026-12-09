import { useState } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import { loginOwner, logoutOwner } from './services/api'

export default function App() {
  const [loggedIn, setLoggedIn] = useState(Boolean(localStorage.getItem('sd_owner_token')))

  const login = async (email, password) => {
    const result = await loginOwner(email, password)
    if (!result?.access_token) return false
    localStorage.setItem('sd_owner_token', result.access_token)
    setLoggedIn(true)
    return true
  }

  const logout = async () => {
    try { await logoutOwner() } catch (_) {}
    localStorage.removeItem('sd_owner_token')
    setLoggedIn(false)
  }

  return <Routes>
    <Route path="/login" element={loggedIn ? <Navigate to="/" replace /> : <Login onLogin={login} />} />
    <Route path="/*" element={loggedIn ? <Dashboard onLogout={logout} /> : <Navigate to="/login" replace />} />
  </Routes>
}
