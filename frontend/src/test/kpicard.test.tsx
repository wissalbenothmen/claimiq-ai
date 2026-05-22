import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { KPICard } from '../components/ui/KPICard'

describe('KPICard', () => {
  it('renders the label and value', () => {
    render(<KPICard label="Total claims" value={42} />)
    expect(screen.getByText('Total claims')).toBeInTheDocument()
    expect(screen.getByText('42')).toBeInTheDocument()
  })

  it('renders an optional hint line', () => {
    render(<KPICard label="Pending" value={3} hint="Needs adjuster action" />)
    expect(screen.getByText('Needs adjuster action')).toBeInTheDocument()
  })

  it('renders an up-delta with positive number', () => {
    render(<KPICard label="Approval" value={'62%'} delta={4.2} />)
    expect(screen.getByText('4.2%')).toBeInTheDocument()
    expect(screen.getByText('vs prev')).toBeInTheDocument()
  })

  it('renders a down-delta with negative number (absolute value shown)', () => {
    render(<KPICard label="Fraud rate" value={'2%'} delta={-1.8} />)
    expect(screen.getByText('1.8%')).toBeInTheDocument()
  })

  it('renders the sparkline when data is supplied', () => {
    const { container } = render(<KPICard label="Trend" value={1} sparkline={[1, 2, 3, 4, 5]} />)
    expect(container.querySelector('svg')).toBeTruthy()
  })
})
