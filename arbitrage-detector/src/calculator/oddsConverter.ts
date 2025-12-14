/**
 * Convert American odds to decimal odds
 * American positive: +150 means bet $100 to win $150, so decimal = 2.5
 * American negative: -150 means bet $150 to win $100, so decimal = 1.67
 */
export function americanToDecimal(american: number): number {
  if (american > 0) {
    return american / 100 + 1
  } else {
    return 100 / Math.abs(american) + 1
  }
}

/**
 * Convert decimal odds to American odds
 */
export function decimalToAmerican(decimal: number): number {
  if (decimal >= 2) {
    return Math.round((decimal - 1) * 100)
  } else {
    return Math.round(-100 / (decimal - 1))
  }
}

/**
 * Calculate implied probability from decimal odds
 */
export function impliedProbability(decimalOdds: number): number {
  return 1 / decimalOdds
}

/**
 * Calculate the total implied probability (vig/juice) from two-way odds
 * If this is < 1, an arbitrage opportunity exists
 */
export function totalImpliedProbability(
  decimalOdds1: number,
  decimalOdds2: number
): number {
  return impliedProbability(decimalOdds1) + impliedProbability(decimalOdds2)
}

/**
 * Format American odds for display
 */
export function formatAmericanOdds(odds: number): string {
  return odds > 0 ? `+${odds}` : `${odds}`
}
