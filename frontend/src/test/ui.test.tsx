import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Badge, StatusBadge, RiskBadge, RiskBar } from '../components/ui'

describe('Badge', () => {
  it('renders children with tone class', () => {
    render(<Badge tone="high">Critical</Badge>)
    const el = screen.getByText('Critical')
    expect(el.className).toMatch(/badge/)
    expect(el.className).toMatch(/badge-high/)
  })
})

describe('StatusBadge', () => {
  it('maps approved status to a low-risk-tone badge', () => {
    render(<StatusBadge status="approved" />)
    expect(screen.getByText(/approved/i)).toBeInTheDocument()
  })

  it('falls back to the raw status when unknown', () => {
    render(<StatusBadge status="mystery_state" />)
    expect(screen.getByText(/mystery_state/i)).toBeInTheDocument()
  })
})

describe('RiskBadge', () => {
  it('shows "Not analyzed" for null scores', () => {
    render(<RiskBadge score={null} />)
    expect(screen.getByText(/not analyzed/i)).toBeInTheDocument()
  })

  it('renders a percentage for a numeric score', () => {
    render(<RiskBadge score={0.42} />)
    expect(screen.getByText(/42%/)).toBeInTheDocument()
  })
})

describe('RiskBar', () => {
  it('exposes ARIA meter semantics', () => {
    render(<RiskBar score={0.5} />)
    const meter = screen.getByRole('meter')
    expect(meter).toHaveAttribute('aria-valuenow', '50')
    expect(meter).toHaveAttribute('aria-valuemin', '0')
    expect(meter).toHaveAttribute('aria-valuemax', '100')
  })

  it('renders the textual percent so colorblind users can read it', () => {
    render(<RiskBar score={0.73} />)
    expect(screen.getByText('73%')).toBeInTheDocument()
  })
})
