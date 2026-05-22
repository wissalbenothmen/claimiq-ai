import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { isAxiosError } from 'axios'
import { authAPI } from '../api'
import {
  AlertCircle,
  LogIn,
  UserPlus,
  Sparkles,
  ShieldCheck,
  FileSearch,
  Mic,
  ScanLine,
  Activity,
} from 'lucide-react'
import { Button } from '../components/ui'

interface User {
  id?: string
  full_name?: string
  role?: string
}

const AI_STEPS = [
  { icon: ScanLine, label: 'Reading documents', tone: 'text-brand-300' },
  { icon: Mic, label: 'Transcribing voice', tone: 'text-sky-300' },
  { icon: FileSearch, label: 'Cross-validating evidence', tone: 'text-accent-500' },
  { icon: Activity, label: 'Computing fraud score', tone: 'text-risk-med' },
]

export default function LoginPage({ onLogin }: { onLogin?: (user: User) => void }) {
  const navigate = useNavigate()
  const [isLogin, setIsLogin] = useState(true)
  const [form, setForm] = useState({ email: '', password: '', full_name: '' })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [activeStep, setActiveStep] = useState(0)
  const [fraudScore, setFraudScore] = useState(0)

  // Animated AI demo loop — proves the product without showing it
  useEffect(() => {
    const stepId = window.setInterval(() => {
      setActiveStep((s) => (s + 1) % AI_STEPS.length)
    }, 1400)
    const scoreId = window.setInterval(() => {
      setFraudScore((prev) => {
        const next = prev + (Math.random() * 8 - 3)
        return Math.max(8, Math.min(72, next))
      })
    }, 700)
    return () => {
      window.clearInterval(stepId)
      window.clearInterval(scoreId)
    }
  }, [])

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm({ ...form, [e.target.name]: e.target.value })
    if (error) setError('')
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    try {
      if (isLogin) {
        const r = await authAPI.login(form.email, form.password)
        localStorage.setItem('access_token', r.data.access_token)
        const me = await authAPI.getMe()
        onLogin?.(me.data)
        navigate('/dashboard')
      } else {
        await authAPI.register(form.email, form.password, form.full_name, 'adjuster')
        setIsLogin(true)
        setForm({ email: form.email, password: '', full_name: '' })
      }
    } catch (err: unknown) {
      const detail = isAxiosError(err) ? err.response?.data?.detail : undefined
      setError(detail ?? 'Authentication failed. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const scoreColor =
    fraudScore > 60 ? 'text-risk-high' : fraudScore > 30 ? 'text-risk-med' : 'text-risk-low'

  return (
    <div className="min-h-screen grid lg:grid-cols-[1.1fr_1fr] bg-bg relative overflow-hidden">
      {/* LEFT — animated product truth */}
      <section className="relative hidden lg:flex items-center justify-center px-12 py-16">
        <div className="absolute -top-32 -left-32 h-96 w-96 rounded-full bg-brand-500/20 blur-3xl" />
        <div className="absolute -bottom-32 -right-16 h-[28rem] w-[28rem] rounded-full bg-accent-500/15 blur-3xl" />

        <div className="relative max-w-lg w-full space-y-6">
          <div className="inline-flex items-center gap-2 text-[11px] uppercase tracking-widest text-brand-300">
            <Sparkles size={12} /> Multimodal AI · Built for adjusters
          </div>
          <h1 className="text-5xl font-bold leading-[1.05] tracking-tight text-fg">
            Catch the fraud
            <br />
            <span className="text-gradient">others miss.</span>
          </h1>
          <p className="text-fg-mute text-lg leading-relaxed">
            Score every claim in under 5 seconds. Combine voice, documents, and pattern analysis
            with cited evidence.
          </p>

          {/* Live AI demo card */}
          <div className="card-glass ai-border p-5 mt-8">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <span className="pulse-dot" />
                <span className="text-[11px] uppercase tracking-widest text-fg-mute">
                  Live · Analyzing claim
                </span>
              </div>
              <span className="font-mono-id text-[11px] text-fg-dim">CLM-B542C3CB</span>
            </div>

            <div className="grid grid-cols-2 gap-3 mb-4">
              {AI_STEPS.map((s, i) => {
                const Icon = s.icon
                const isDone = i < activeStep
                const isActive = i === activeStep
                return (
                  <div
                    key={s.label}
                    className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs transition-all
                                   ${
                                     isActive
                                       ? 'border-brand-400/50 bg-brand-500/10'
                                       : isDone
                                         ? 'border-risk-low/30 bg-risk-low/5 opacity-80'
                                         : 'border-border'
                                   }`}
                  >
                    <Icon
                      size={14}
                      className={isDone ? 'text-risk-low' : isActive ? s.tone : 'text-fg-dim'}
                    />
                    <span
                      className={
                        isDone
                          ? 'text-fg-mute line-through decoration-fg-dim'
                          : isActive
                            ? 'text-fg'
                            : 'text-fg-dim'
                      }
                    >
                      {s.label}
                    </span>
                  </div>
                )
              })}
            </div>

            <div className="rounded-xl bg-bg-elev border border-border p-3.5">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] uppercase tracking-widest text-fg-mute">
                  Fraud score
                </span>
                <span className={`tabular text-2xl font-bold ${scoreColor}`}>
                  {Math.round(fraudScore)}%
                </span>
              </div>
              <div className="risk-track">
                <div
                  className={`risk-fill ${fraudScore > 60 ? 'risk-fill-high' : fraudScore > 30 ? 'risk-fill-med' : 'risk-fill-low'}`}
                  style={{
                    width: `${fraudScore}%`,
                    transition: 'width 700ms cubic-bezier(.22,1,.36,1)',
                  }}
                />
              </div>
              <div className="mt-2 text-[11px] text-fg-mute">
                Analyzed by <span className="text-fg">ClaimIQ-Fraud-v2</span> · ~4.2s · saved 47 min
                vs manual review
              </div>
            </div>
          </div>

          {/* Compliance bar */}
          <div className="flex flex-wrap items-center gap-2 pt-2">
            <span className="badge badge-low">
              <ShieldCheck size={11} /> SOC 2 · Type II
            </span>
            <span className="badge badge-info">GDPR Ready</span>
            <span className="badge badge-brand">HIPAA · BAA</span>
            <span className="badge badge-neutral">NAIC AI Bulletin · Compliant</span>
          </div>
        </div>
      </section>

      {/* RIGHT — sign in */}
      <section className="flex items-center justify-center px-6 py-16 relative">
        <div className="absolute inset-0 lg:hidden">
          <div className="absolute top-10 left-10 h-64 w-64 rounded-full bg-brand-500/15 blur-3xl" />
          <div className="absolute bottom-10 right-10 h-64 w-64 rounded-full bg-accent-500/15 blur-3xl" />
        </div>

        <div className="relative w-full max-w-md">
          <div className="lg:hidden mb-8 flex items-center gap-2 justify-center">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-brand-500 to-accent-600 flex items-center justify-center shadow-glow">
              <Sparkles size={20} className="text-white" />
            </div>
            <span className="text-xl font-bold text-fg">
              Claim<span className="text-gradient">IQ</span>
            </span>
          </div>

          <div className="card-glass">
            <h2 className="text-2xl font-bold text-fg tracking-tight">
              {isLogin ? 'Welcome back' : 'Create your account'}
            </h2>
            <p className="text-sm text-fg-mute mt-1">
              {isLogin
                ? 'Sign in to continue to ClaimIQ AI.'
                : 'Start your 14-day evaluation. No credit card.'}
            </p>

            {error && (
              <div
                role="alert"
                aria-live="polite"
                className="mt-5 flex items-center gap-2 text-sm rounded-xl px-3 py-2.5
                              bg-risk-high/10 border border-risk-high/30 text-risk-high"
              >
                <AlertCircle size={14} className="shrink-0" />
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              {!isLogin && (
                <div>
                  <label className="form-label" htmlFor="full_name">
                    Full name
                  </label>
                  <input
                    id="full_name"
                    name="full_name"
                    type="text"
                    required
                    value={form.full_name}
                    onChange={handleChange}
                    placeholder="Jane Adjuster"
                    autoComplete="name"
                    className="form-input"
                  />
                </div>
              )}
              <div>
                <label className="form-label" htmlFor="email">
                  Email
                </label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  required
                  value={form.email}
                  onChange={handleChange}
                  placeholder="adjuster@claimiq.com"
                  autoComplete="email"
                  className="form-input"
                />
              </div>
              <div>
                <label className="form-label" htmlFor="password">
                  Password
                </label>
                <input
                  id="password"
                  name="password"
                  type="password"
                  required
                  minLength={8}
                  value={form.password}
                  onChange={handleChange}
                  placeholder="••••••••"
                  autoComplete={isLogin ? 'current-password' : 'new-password'}
                  className="form-input"
                />
              </div>

              <Button
                type="submit"
                loading={loading}
                size="lg"
                className="w-full"
                leftIcon={isLogin ? <LogIn size={16} /> : <UserPlus size={16} />}
              >
                {isLogin ? 'Sign in securely' : 'Create account'}
              </Button>
            </form>

            <p className="mt-6 text-sm text-fg-mute text-center">
              {isLogin ? "Don't have an account?" : 'Already have one?'}
              <button
                type="button"
                onClick={() => {
                  setIsLogin(!isLogin)
                  setError('')
                }}
                className="ml-1.5 text-brand-300 font-medium hover:text-brand-400 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 rounded"
              >
                {isLogin ? 'Sign up' : 'Sign in'}
              </button>
            </p>
          </div>

          <p className="text-center text-[11px] text-fg-dim mt-6">
            Demo · <span className="font-mono-id">demo@claimiq.com</span> /{' '}
            <span className="font-mono-id">demo1234</span>
          </p>
        </div>
      </section>
    </div>
  )
}
