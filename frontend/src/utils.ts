/**
 * Shared utility functions for ClaimIQ AI frontend.
 */

/**
 * Converts snake_case or mixed strings to Title Case for display.
 * e.g. "pending_approval" → "Pending Approval"
 *      "fraud_flagged"     → "Fraud Flagged"
 *      "keyword_fire"      → "Keyword Fire"
 */
export const formatLabel = (s: string): string =>
  s.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())

/**
 * Formats a fraud indicator rule_name into a human-readable label.
 * e.g. "keyword_fire"     → "Suspicious Keyword: Fire"
 *      "high_claim_amount" → "High Claim Amount"
 *      "keyword_total_loss" → "Suspicious Keyword: Total Loss"
 */
export const formatIndicatorName = (ruleName: string): string => {
  if (ruleName.startsWith('keyword_')) {
    const kw = ruleName.replace('keyword_', '').replace(/_/g, ' ')
    return `Suspicious Keyword: ${kw.replace(/\b\w/g, (c) => c.toUpperCase())}`
  }
  return formatLabel(ruleName)
}

/**
 * Formats a number as US currency.
 * e.g. 25000 → "$25,000"
 *      25000.50 → "$25,000.50"
 */
export const formatCurrency = (amount: number | null | undefined, decimals = 0): string => {
  if (amount == null) return '$0'
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(amount)
}

/**
 * Returns Tailwind CSS classes for a status badge based on status value.
 */
export const getStatusBadgeClass = (status: string): string => {
  switch (status?.toLowerCase()) {
    case 'approved':
      return 'bg-green-100 text-green-800'
    case 'rejected':
      return 'bg-red-100 text-red-800'
    case 'fraud_flagged':
      return 'bg-red-200 text-red-900'
    case 'under_review':
      return 'bg-yellow-100 text-yellow-800'
    case 'pending_approval':
      return 'bg-blue-100 text-blue-800'
    case 'submitted':
      return 'bg-gray-100 text-gray-800'
    default:
      return 'bg-gray-100 text-gray-700'
  }
}

/**
 * Returns an icon character for a status value.
 */
export const getStatusIcon = (status: string): string => {
  switch (status?.toLowerCase()) {
    case 'approved':
      return '✓'
    case 'rejected':
      return '✕'
    case 'fraud_flagged':
      return '⚠'
    case 'under_review':
      return '⏱'
    case 'pending_approval':
      return '⧗'
    case 'submitted':
      return '○'
    default:
      return '•'
  }
}

/**
 * Returns a risk level label with color class for a fraud score (0-1).
 */
export const getFraudRiskInfo = (
  score: number,
): { label: string; colorClass: string; bgClass: string } => {
  if (score > 0.75)
    return { label: 'Critical Risk', colorClass: 'text-red-700', bgClass: 'bg-red-100' }
  if (score > 0.6) return { label: 'High Risk', colorClass: 'text-red-600', bgClass: 'bg-red-50' }
  if (score > 0.4)
    return { label: 'Medium Risk', colorClass: 'text-yellow-600', bgClass: 'bg-yellow-50' }
  if (score > 0.2) return { label: 'Low Risk', colorClass: 'text-blue-600', bgClass: 'bg-blue-50' }
  return { label: 'Minimal Risk', colorClass: 'text-green-600', bgClass: 'bg-green-50' }
}

/**
 * Generates a narrative explanation for a fraud score based on triggered indicators.
 */
export const generateFraudNarrative = (
  fraudScore: number,
  indicators: Array<{
    rule_name: string
    description: string
    triggered: string
    confidence: number
  }>,
  claimAmount: number,
  claimType: string,
): string => {
  const triggered = indicators.filter((i) => i.triggered === 'true')
  const pct = Math.round(fraudScore * 100)
  const riskInfo = getFraudRiskInfo(fraudScore)

  if (triggered.length === 0) {
    return `This ${claimType} claim of ${formatCurrency(claimAmount)} scored ${pct}% fraud risk. No significant fraud indicators were triggered. The claim appears consistent with expected patterns for this policy type.`
  }

  const topIndicator = triggered.sort((a, b) => b.confidence - a.confidence)[0]
  const otherCount = triggered.length - 1

  let narrative = `This ${claimType} claim of ${formatCurrency(claimAmount)} was scored at ${pct}% fraud risk (${riskInfo.label}) based on ${triggered.length} triggered indicator${triggered.length > 1 ? 's' : ''}. `
  narrative += `The primary concern is: ${topIndicator.description.toLowerCase()}.`

  if (otherCount > 0) {
    narrative += ` Additionally, ${otherCount} other indicator${otherCount > 1 ? 's were' : ' was'} flagged, compounding the overall risk score.`
  }

  if (fraudScore > 0.6) {
    narrative += ' This claim requires immediate review by the fraud investigation team.'
  } else if (fraudScore > 0.4) {
    narrative += ' This claim warrants additional documentation review before approval.'
  } else {
    narrative += ' Standard review procedures are recommended.'
  }

  return narrative
}

/**
 * Generates an AI recommendation based on fraud score and indicators.
 */
export const getFraudRecommendation = (
  fraudScore: number,
  _triggeredCount: number,
): {
  action: string
  detail: string
  urgency: 'critical' | 'high' | 'medium' | 'low'
} => {
  if (fraudScore > 0.75) {
    return {
      action: 'Escalate to Fraud Investigation Team',
      detail:
        'Immediately suspend claim processing and refer to the Special Investigations Unit (SIU). Do not approve or reject until investigation is complete.',
      urgency: 'critical',
    }
  }
  if (fraudScore > 0.6) {
    return {
      action: 'Request Additional Documentation',
      detail:
        'Contact the claimant to obtain supporting evidence: police report, medical records, repair estimates, or independent witness statements. Schedule a field inspection if applicable.',
      urgency: 'high',
    }
  }
  if (fraudScore > 0.4) {
    return {
      action: 'Enhanced Review Required',
      detail:
        'Conduct thorough documentation review before processing. Verify policy coverage limits, deductible application, and incident timeline consistency.',
      urgency: 'medium',
    }
  }
  if (fraudScore > 0.2) {
    return {
      action: 'Standard Review Recommended',
      detail:
        'Process under standard review procedures. Verify claimant identity and basic documentation completeness before approval.',
      urgency: 'low',
    }
  }
  return {
    action: 'Approve for Processing',
    detail:
      'Low fraud risk indicators. Claim may proceed through standard approval workflow without additional investigation.',
    urgency: 'low',
  }
}
