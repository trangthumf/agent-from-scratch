/**
 * Calculate optimal stakes for a two-way arbitrage bet
 * Stakes are distributed to ensure equal return regardless of outcome
 */
export interface StakeCalculation {
  stake1: number
  stake2: number
  guaranteedReturn: number
  guaranteedProfit: number
}

export function calculateStakes(
  totalStake: number,
  decimalOdds1: number,
  decimalOdds2: number
): StakeCalculation {
  // Calculate implied probabilities
  const impliedProb1 = 1 / decimalOdds1
  const impliedProb2 = 1 / decimalOdds2
  const totalImplied = impliedProb1 + impliedProb2

  // Distribute stakes inversely proportional to odds
  // This ensures equal returns regardless of which outcome wins
  const stake1 = totalStake * (impliedProb1 / totalImplied)
  const stake2 = totalStake * (impliedProb2 / totalImplied)

  // Calculate guaranteed return (same for both outcomes)
  const return1 = stake1 * decimalOdds1
  const return2 = stake2 * decimalOdds2

  // Use minimum to account for rounding
  const guaranteedReturn = Math.min(return1, return2)
  const guaranteedProfit = guaranteedReturn - totalStake

  return {
    stake1: roundToTwoDecimals(stake1),
    stake2: roundToTwoDecimals(stake2),
    guaranteedReturn: roundToTwoDecimals(guaranteedReturn),
    guaranteedProfit: roundToTwoDecimals(guaranteedProfit),
  }
}

/**
 * Calculate stakes for different bankroll allocations
 */
export function calculateStakesForBankroll(
  bankroll: number,
  decimalOdds1: number,
  decimalOdds2: number,
  percentOfBankroll: number = 100
): StakeCalculation {
  const totalStake = (bankroll * percentOfBankroll) / 100
  return calculateStakes(totalStake, decimalOdds1, decimalOdds2)
}

/**
 * Calculate the profit percentage of an arbitrage opportunity
 */
export function calculateProfitPercent(
  decimalOdds1: number,
  decimalOdds2: number
): number {
  const totalImplied = 1 / decimalOdds1 + 1 / decimalOdds2

  if (totalImplied >= 1) {
    return 0 // No arbitrage
  }

  return (1 / totalImplied - 1) * 100
}

function roundToTwoDecimals(value: number): number {
  return Math.round(value * 100) / 100
}
