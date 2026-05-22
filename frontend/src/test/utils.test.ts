import { describe, expect, it } from 'vitest'
import {
  formatLabel,
  formatIndicatorName,
  formatCurrency,
  getFraudRiskInfo,
  getFraudRecommendation,
  generateFraudNarrative,
} from '../utils'

describe('formatLabel', () => {
  it('title-cases snake_case input', () => {
    expect(formatLabel('pending_approval')).toBe('Pending Approval')
    expect(formatLabel('fraud_flagged')).toBe('Fraud Flagged')
  })

  it('handles single words', () => {
    expect(formatLabel('approved')).toBe('Approved')
  })
})

describe('formatIndicatorName', () => {
  it('expands keyword_* rule names', () => {
    expect(formatIndicatorName('keyword_fire')).toBe('Suspicious Keyword: Fire')
    expect(formatIndicatorName('keyword_total_loss')).toBe('Suspicious Keyword: Total Loss')
  })

  it('falls back to formatLabel for other rules', () => {
    expect(formatIndicatorName('high_claim_amount')).toBe('High Claim Amount')
  })
})

describe('formatCurrency', () => {
  it('renders USD with no decimals by default', () => {
    expect(formatCurrency(25000)).toBe('$25,000')
  })

  it('renders decimals when requested', () => {
    expect(formatCurrency(25000.5, 2)).toBe('$25,000.50')
  })

  it('handles null / undefined as zero', () => {
    expect(formatCurrency(null)).toBe('$0')
    expect(formatCurrency(undefined)).toBe('$0')
  })
})

describe('getFraudRiskInfo', () => {
  const cases: Array<[number, string]> = [
    [0.0, 'Minimal Risk'],
    [0.25, 'Low Risk'],
    [0.5, 'Medium Risk'],
    [0.7, 'High Risk'],
    [0.9, 'Critical Risk'],
  ]
  for (const [score, label] of cases) {
    it(`maps ${score} to "${label}"`, () => {
      expect(getFraudRiskInfo(score).label).toBe(label)
    })
  }
})

describe('getFraudRecommendation', () => {
  it('escalates above 0.75', () => {
    expect(getFraudRecommendation(0.9, 5).urgency).toBe('critical')
  })

  it('returns approve action when minimal risk', () => {
    expect(getFraudRecommendation(0.05, 0).action).toMatch(/approve/i)
  })
})

describe('generateFraudNarrative', () => {
  it('mentions zero triggered indicators when none triggered', () => {
    const text = generateFraudNarrative(0.1, [], 5000, 'auto')
    expect(text).toMatch(/no significant fraud indicators/i)
  })

  it('cites the top triggered indicator', () => {
    const text = generateFraudNarrative(
      0.7,
      [
        {
          rule_name: 'high_claim_amount',
          description: 'Claimed amount above threshold',
          triggered: 'true',
          confidence: 0.9,
        },
        {
          rule_name: 'keyword_fire',
          description: 'Fire-related keyword detected',
          triggered: 'true',
          confidence: 0.6,
        },
      ],
      50000,
      'property',
    )
    expect(text).toContain('claimed amount above threshold')
    expect(text).toMatch(/High Risk|review/i)
  })
})
