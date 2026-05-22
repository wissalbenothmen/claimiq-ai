import { describe, expect, it, vi, beforeEach } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { CommandPalette } from '../components/CommandPalette'

// Mock the API module so the palette doesn't try to reach the network.
vi.mock('../api', () => ({
  claimsAPI: {
    listClaims: vi.fn().mockResolvedValue({
      data: [
        {
          id: '11111111-1111-1111-1111-111111111111',
          claim_number: 'CLM-AAA111',
          claimant_name: 'Alice Adjuster',
          policy_number: 'POL-100',
          claim_type: 'auto',
          status: 'submitted',
          claimed_amount: 1234,
        },
      ],
    }),
  },
}))

const renderPalette = () =>
  render(
    <MemoryRouter>
      <CommandPalette />
    </MemoryRouter>,
  )

beforeEach(() => {
  vi.clearAllMocks()
})

describe('CommandPalette', () => {
  it('is closed by default', () => {
    renderPalette()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('opens on Ctrl+K and closes on Esc', async () => {
    renderPalette()
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true })
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    fireEvent.keyDown(window, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('exposes the default navigate actions', async () => {
    renderPalette()
    fireEvent.keyDown(window, { key: 'k', metaKey: true })
    await screen.findByRole('dialog')
    expect(screen.getByText('Go to Dashboard')).toBeInTheDocument()
    expect(screen.getByText('Go to Fraud Analysis')).toBeInTheDocument()
    expect(screen.getByText('Go to Documents')).toBeInTheDocument()
  })

  it('filters actions as you type', async () => {
    renderPalette()
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true })
    const input = await screen.findByLabelText('Command palette query')
    fireEvent.change(input, { target: { value: 'docu' } })
    await waitFor(() => {
      expect(screen.getByText('Go to Documents')).toBeInTheDocument()
      expect(screen.queryByText('Go to Dashboard')).not.toBeInTheDocument()
    })
  })

  it('renders the keyboard shortcut footer', async () => {
    renderPalette()
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true })
    await screen.findByRole('dialog')
    expect(screen.getByText('navigate')).toBeInTheDocument()
    expect(screen.getByText('open')).toBeInTheDocument()
  })
})
