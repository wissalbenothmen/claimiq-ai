import { describe, expect, it, vi, beforeEach } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

// vi.mock() is hoisted above imports — wrap fixture data in vi.hoisted so it's
// available to the factory at registration time.
const { claims } = vi.hoisted(() => ({
  claims: [
    // Critical risk → shows
    {
      id: '1',
      claim_number: 'CLM-CRIT1',
      claimant_name: 'Critical Claimant',
      claimed_amount: 50000,
      status: 'fraud_flagged',
      fraud_score: 0.92,
      created_at: '2026-05-20T10:00:00Z',
      updated_at: '2026-05-20T11:00:00Z',
      claim_type: 'auto',
    },
    // High risk → shows
    {
      id: '2',
      claim_number: 'CLM-HIGH2',
      claimant_name: 'High Claimant',
      claimed_amount: 10000,
      status: 'under_review',
      fraud_score: 0.7,
      created_at: '2026-05-20T09:00:00Z',
      claim_type: 'property',
    },
    // Pending approval → shows
    {
      id: '3',
      claim_number: 'CLM-PEND3',
      claimant_name: 'Pending Claimant',
      claimed_amount: 2000,
      status: 'pending_approval',
      fraud_score: 0.1,
      created_at: '2026-05-20T08:00:00Z',
      claim_type: 'liability',
    },
    // Approved + low risk → does NOT show
    {
      id: '4',
      claim_number: 'CLM-OK4',
      claimant_name: 'OK Claimant',
      claimed_amount: 500,
      status: 'approved',
      fraud_score: 0.05,
      created_at: '2026-05-20T07:00:00Z',
      claim_type: 'health',
    },
  ],
}))

vi.mock('../api', () => ({
  claimsAPI: { listClaims: vi.fn().mockResolvedValue({ data: claims }) },
}))

import { NotificationsBell } from '../components/NotificationsBell'

beforeEach(() => {
  vi.clearAllMocks()
})

const renderBell = () =>
  render(
    <MemoryRouter>
      <NotificationsBell />
    </MemoryRouter>,
  )

describe('NotificationsBell', () => {
  it('shows the unread badge with the correct count', async () => {
    renderBell()
    // 3 actionable claims expected from the fixture (critical + high + pending)
    const button = await screen.findByRole('button', { name: /notifications, 3 unread/i })
    expect(button).toBeInTheDocument()
    expect(screen.getByText('3')).toBeInTheDocument()
  })

  it('opens the dropdown on click and renders each notice', async () => {
    renderBell()
    const button = await screen.findByRole('button', { name: /notifications/i })
    fireEvent.click(button)
    await waitFor(() => {
      expect(screen.getByText('Critical fraud risk')).toBeInTheDocument()
      expect(screen.getByText('High fraud risk')).toBeInTheDocument()
      expect(screen.getByText('Awaiting approval')).toBeInTheDocument()
    })
  })

  it('does not surface approved low-risk claims', async () => {
    renderBell()
    const button = await screen.findByRole('button', { name: /notifications/i })
    fireEvent.click(button)
    await waitFor(() => {
      expect(screen.queryByText('CLM-OK4')).not.toBeInTheDocument()
    })
  })
})
