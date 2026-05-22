import axios, { AxiosError } from 'axios'

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '/api/v1'

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: { 'Content-Type': 'application/json' },
  timeout: 30_000,
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('access_token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

api.interceptors.response.use(
  (r) => r,
  (err: AxiosError) => {
    // Auto-redirect to login on 401 (token expired / invalid)
    if (err.response?.status === 401 && !window.location.pathname.startsWith('/login')) {
      localStorage.removeItem('access_token')
      window.location.replace('/login')
    }
    return Promise.reject(err)
  },
)

// ============================================================
// Domain types
// ============================================================
export interface Claim {
  id: string
  claim_number: string
  policy_number?: string
  status: string
  claim_type: string
  claimant_name?: string | null
  claimed_amount: number
  approved_amount?: number | null
  fraud_score?: number | null
  fraud_status?: string | null
  created_at?: string
  updated_at?: string
  incident_description?: string
  incident_date?: string
  coverage_type?: string
  coverage_limit?: number
  deductible?: number
}

export interface FraudIndicator {
  id: string
  rule_name: string
  description: string
  indicator_type: string
  triggered: 'true' | 'false'
  severity: 'low' | 'medium' | 'high'
  confidence: number
  evidence?: string | null
}

export interface ClaimCreatePayload {
  policy_number: string
  claim_type: string
  claimed_amount: number
  incident_description?: string
  incident_date?: string
  claimant_name?: string
  claimant_email?: string
}

// ============================================================
// API surface
// ============================================================
export const authAPI = {
  register: (email: string, password: string, full_name: string, role: string = 'adjuster') =>
    api.post('/auth/register', { email, password, full_name, role }),
  login: (username: string, password: string) =>
    api.post('/auth/login', new URLSearchParams({ username, password }), {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    }),
  getMe: () => api.get('/auth/me'),
}

export const claimsAPI = {
  createClaim: (data: ClaimCreatePayload) => api.post('/claims', data),
  getClaim: (id: string) => api.get(`/claims/${id}`),
  listClaims: (status?: string, limit: number = 100) =>
    api.get('/claims', { params: { status, limit } }),
  updateClaimStatus: (id: string, status: string) => api.patch(`/claims/${id}/status`, { status }),
  getRecommendation: (id: string) => api.get(`/claims/${id}/recommendation`),
  downloadReportPdf: (id: string) => api.get(`/claims/${id}/report.pdf`, { responseType: 'blob' }),
}

export const documentsAPI = {
  uploadDocument: (claim_id: string, file: File) => {
    const fd = new FormData()
    fd.append('file', file)
    return api.post(`/documents/${claim_id}/upload`, fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
  },
  listDocuments: (claim_id: string) => api.get(`/documents/${claim_id}/documents`),
  getDocument: (document_id: string) => api.get(`/documents/${document_id}`),
}

export const fraudAPI = {
  analyzeClaim: (claim_id: string) => api.post(`/fraud/analyze/${claim_id}`),
  getFraudIndicators: (claim_id: string) => api.get(`/fraud/${claim_id}/indicators`),
  getFraudSummary: (claim_id: string) => api.get(`/fraud/${claim_id}/summary`),
  bulkScreen: (claimId: string, status: string = 'submitted') =>
    api.post(`/fraud/${claimId}/bulk-screen`, null, { params: { status } }),
  getVendorWatchlist: () => api.get('/fraud/vendors/watchlist'),
  crossValidate: (claim_id: string) => api.post(`/fraud/${claim_id}/cross-validate`),
  listContradictions: (claim_id: string) => api.get(`/fraud/${claim_id}/contradictions`),
}

export const callsAPI = {
  upload: (claim_id: string, file: File) => {
    const fd = new FormData()
    fd.append('file', file)
    return api.post(`/calls/${claim_id}/upload`, fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
  },
  list: (claim_id: string) => api.get(`/calls/${claim_id}`),
}

export const analyticsAPI = {
  getDashboard: () => api.get('/analytics/dashboard'),
  getFraudTrends: (days: number = 30) => api.get('/analytics/fraud-trends', { params: { days } }),
  getAdjusterPerformance: () => api.get('/analytics/adjuster-performance'),
  getSettlementAnalytics: () => api.get('/analytics/settlement-analytics'),
}

export default api
