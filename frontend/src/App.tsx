import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom'
import { lazy, Suspense, useEffect, useState } from 'react'
import { Toaster } from 'react-hot-toast'
import { authAPI } from './api'
import { Sparkles } from 'lucide-react'
import Layout from './components/Layout'
import { ErrorBoundary } from './components/ErrorBoundary'

const LoginPage = lazy(() => import('./pages/LoginPage'))
const DashboardPage = lazy(() => import('./pages/DashboardPage'))
const ClaimsPage = lazy(() => import('./pages/ClaimsPage'))
const ClaimDetailPage = lazy(() => import('./pages/ClaimDetailPage'))
const FraudAnalysisPage = lazy(() => import('./pages/FraudAnalysisPage'))
const DocumentsPage = lazy(() => import('./pages/DocumentsPage'))
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage'))

export interface User {
  id?: string
  email?: string
  full_name?: string
  role?: string
  tenant_id?: string
}

function FullScreenLoader() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4">
      <div className="relative h-12 w-12">
        <div className="absolute inset-0 rounded-2xl bg-gradient-to-br from-brand-500 to-accent-600 flex items-center justify-center shadow-glow animate-pulse">
          <Sparkles size={22} className="text-white" />
        </div>
      </div>
      <p className="text-sm text-fg-mute">Loading ClaimIQ AI…</p>
    </div>
  )
}

export default function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [user, setUser] = useState<User | null>(null)

  useEffect(() => {
    const checkAuth = async () => {
      try {
        const token = localStorage.getItem('access_token')
        if (token) {
          const response = await authAPI.getMe()
          setUser(response.data)
          setIsAuthenticated(true)
        }
      } catch {
        localStorage.removeItem('access_token')
        setIsAuthenticated(false)
      } finally {
        setIsLoading(false)
      }
    }
    checkAuth()
  }, [])

  if (isLoading) return <FullScreenLoader />

  return (
    <ErrorBoundary>
      <Toaster
        position="top-right"
        toastOptions={{
          duration: 4000,
          style: {
            background: 'rgba(17,20,28,0.95)',
            color: '#f5f7fb',
            border: '1px solid rgba(255,255,255,0.08)',
            borderRadius: '12px',
            backdropFilter: 'blur(12px)',
            fontSize: '13px',
          },
          success: { iconTheme: { primary: '#10b981', secondary: '#0d1018' } },
          error: { iconTheme: { primary: '#ef4444', secondary: '#0d1018' } },
        }}
      />
      <Router>
        <Suspense fallback={<FullScreenLoader />}>
          <Routes>
            <Route
              path="/login"
              element={
                !isAuthenticated ? (
                  <LoginPage
                    onLogin={(u) => {
                      setUser(u)
                      setIsAuthenticated(true)
                    }}
                  />
                ) : (
                  <Navigate to="/dashboard" replace />
                )
              }
            />
            <Route
              element={isAuthenticated ? <Layout user={user} /> : <Navigate to="/login" replace />}
            >
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/claims" element={<ClaimsPage />} />
              <Route path="/claims/:claimId" element={<ClaimDetailPage />} />
              <Route path="/fraud-analysis" element={<FraudAnalysisPage />} />
              <Route path="/documents" element={<DocumentsPage />} />
              <Route path="/analytics" element={<AnalyticsPage />} />
            </Route>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </Suspense>
      </Router>
    </ErrorBoundary>
  )
}
