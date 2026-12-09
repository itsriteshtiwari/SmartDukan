import { useState } from 'react'
import { Store, Eye, EyeOff, ArrowRight, ShieldCheck, Sparkles, LoaderCircle } from 'lucide-react'

export default function Login({ onLogin }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setError('')

    if (!email.trim() || !password) {
      setError('Please enter your email address and password.')
      return
    }

    if (typeof onLogin !== 'function') {
      setError('Login service is not configured. Please contact the administrator.')
      return
    }

    try {
      setLoading(true)
      const result = await onLogin(email.trim(), password)
      if (result === false) {
        setError('Invalid email or password. Please try again.')
      }
    } catch (err) {
      setError(err?.message || 'Unable to sign in. Please try again.')
    } finally {
      setLoading(false)
    }
  }
  return <main className="login-screen">
    <div className="login-glow glow-one"/><div className="login-glow glow-two"/>
    <div className="login-layout">
      <section className="login-story">
        <div className="brand-row login-brand"><div className="brand-mark"><Store size={21}/></div><div><strong>SmartDukaan</strong><small>RETAIL, REIMAGINED</small></div></div>
        <div className="story-content">
          <div className="eyebrow"><Sparkles size={14}/> THE SMARTER WAY TO RUN YOUR SHOP</div>
          <h1>Everyday retail.<br/><span>Made effortless.</span></h1>
          <p>One simple workspace to keep your products, billing and business moving forward.</p>
          <div className="story-points">
            <div><span className="point-icon">✦</span><span><b>One connected workspace</b><small>Your shop essentials, all in one place.</small></span></div>
            <div><span className="point-icon">⌁</span><span><b>Designed for your phone</b><small>Manage your store wherever you are.</small></span></div>
            <div><span className="point-icon">◈</span><span><b>Clear business insights</b><small>See how your shop is doing at a glance.</small></span></div>
          </div>
        </div>
        <div className="login-footer">© 2026 SmartDukaan <span>BUILT FOR LOCAL BUSINESS</span></div>
      </section>
      <section className="login-form-wrap">
        <form className="login-card glass-card" onSubmit={submit}>
          <div className="login-card-icon"><Store size={22}/></div>
          <div className="eyebrow">OWNER ACCESS</div>
          <h2>Welcome back</h2>
          <p className="login-subtitle">Sign in to manage your shop.</p>
          <label htmlFor="email">Email address</label>
          <input id="email" type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="Enter your email address" autoComplete="username" required/>
          <label htmlFor="password">Password</label>
          <div className="password-wrap"><input id="password" type={show?'text':'password'} value={password} onChange={e=>setPassword(e.target.value)} placeholder="Enter your password" autoComplete="current-password" required/><button type="button" onClick={()=>setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}>{show?<EyeOff size={17}/>:<Eye size={17}/>}</button></div>
          {error && <div className="form-error">{error}</div>}
          <button className="primary-btn login-submit" type="submit" disabled={loading}>{loading ? <>Signing in... <LoaderCircle size={17} className="spin"/></> : <>Sign in to dashboard <ArrowRight size={17}/></>}</button>
          <div className="secure-note"><ShieldCheck size={15}/> Secure owner sign-in</div>
        </form>
      </section>
    </div>
  </main>
}
