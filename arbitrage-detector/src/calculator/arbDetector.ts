import { v4 as uuidv4 } from 'uuid'
import type {
  ArbitrageOpportunity,
  BestOdds,
  Bookmaker,
  Config,
  EventWithOdds,
  Market,
  NormalizedOdds,
} from '../types'
import { americanToDecimal, totalImpliedProbability } from './oddsConverter'
import { calculateStakes } from './stakeCalculator'

/**
 * Normalize odds from API response into a flat structure for easier comparison
 */
export function normalizeOdds(events: EventWithOdds[]): NormalizedOdds[] {
  const normalized: NormalizedOdds[] = []

  for (const event of events) {
    for (const bookmaker of event.bookmakers) {
      for (const market of bookmaker.markets) {
        for (const outcome of market.outcomes) {
          normalized.push({
            eventId: event.id,
            bookmaker: bookmaker.key as Bookmaker,
            market: market.key as Market,
            outcome: outcome.name,
            americanOdds: outcome.price,
            decimalOdds: americanToDecimal(outcome.price),
            point: outcome.point,
            lastUpdated: new Date(market.last_update),
          })
        }
      }
    }
  }

  return normalized
}

/**
 * Find the best odds for each outcome across all bookmakers
 */
export function findBestOdds(
  odds: NormalizedOdds[],
  eventId: string,
  market: Market
): Map<string, BestOdds> {
  const bestOdds = new Map<string, BestOdds>()

  const relevantOdds = odds.filter(
    (o) => o.eventId === eventId && o.market === market
  )

  for (const odd of relevantOdds) {
    // For spreads, include the point in the key since different books may have different lines
    const key =
      market === 'spreads' ? `${odd.outcome}:${odd.point}` : odd.outcome

    const existing = bestOdds.get(key)

    if (!existing || odd.decimalOdds > existing.decimalOdds) {
      bestOdds.set(key, {
        outcome: odd.outcome,
        bookmaker: odd.bookmaker,
        americanOdds: odd.americanOdds,
        decimalOdds: odd.decimalOdds,
        point: odd.point,
      })
    }
  }

  return bestOdds
}

/**
 * Check if arbitrage exists between two outcomes
 */
export function checkArbitrage(
  odds1: BestOdds,
  odds2: BestOdds,
  minProfitPercent: number,
  maxProfitPercent: number
): { isArb: boolean; profitPercent: number } {
  const totalImplied = totalImpliedProbability(
    odds1.decimalOdds,
    odds2.decimalOdds
  )

  const isArb = totalImplied < 1
  const profitPercent = isArb ? (1 / totalImplied - 1) * 100 : 0

  // Filter out unlikely arbs (probably stale odds) and below minimum threshold
  const validArb =
    isArb &&
    profitPercent >= minProfitPercent &&
    profitPercent <= maxProfitPercent

  return { isArb: validArb, profitPercent }
}

/**
 * Scan all events for arbitrage opportunities
 */
export function scanForArbitrage(
  events: EventWithOdds[],
  config: Config
): ArbitrageOpportunity[] {
  const opportunities: ArbitrageOpportunity[] = []
  const normalizedOdds = normalizeOdds(events)

  for (const event of events) {
    for (const market of config.markets) {
      const bestOdds = findBestOdds(normalizedOdds, event.id, market)

      // For h2h (moneyline), we need exactly two outcomes (home and away)
      // For spreads, we have multiple lines - match opposite spreads
      if (market === 'h2h') {
        const outcomes = Array.from(bestOdds.values())
        if (outcomes.length === 2) {
          const [odds1, odds2] = outcomes
          const { isArb, profitPercent } = checkArbitrage(
            odds1,
            odds2,
            config.minProfitPercent,
            config.maxProfitPercent
          )

          if (isArb) {
            const stakes = calculateStakes(
              config.totalBankroll,
              odds1.decimalOdds,
              odds2.decimalOdds
            )

            opportunities.push({
              id: uuidv4(),
              eventId: event.id,
              sport: event.sport_key,
              homeTeam: event.home_team,
              awayTeam: event.away_team,
              commenceTime: new Date(event.commence_time),
              market,
              profitPercent,
              totalStake: config.totalBankroll,
              guaranteedProfit: stakes.guaranteedProfit,
              legs: [
                {
                  bookmaker: odds1.bookmaker,
                  outcome: odds1.outcome,
                  americanOdds: odds1.americanOdds,
                  decimalOdds: odds1.decimalOdds,
                  stake: stakes.stake1,
                  potentialReturn: stakes.stake1 * odds1.decimalOdds,
                },
                {
                  bookmaker: odds2.bookmaker,
                  outcome: odds2.outcome,
                  americanOdds: odds2.americanOdds,
                  decimalOdds: odds2.decimalOdds,
                  stake: stakes.stake2,
                  potentialReturn: stakes.stake2 * odds2.decimalOdds,
                },
              ],
              detectedAt: new Date(),
            })
          }
        }
      } else if (market === 'spreads') {
        // For spreads, find matching opposite lines
        // E.g., Team A -3.5 vs Team B +3.5
        const outcomes = Array.from(bestOdds.entries())

        for (let i = 0; i < outcomes.length; i++) {
          for (let j = i + 1; j < outcomes.length; j++) {
            const [, odds1] = outcomes[i]
            const [, odds2] = outcomes[j]

            // Check if these are opposite spreads (points should sum to 0 or be very close)
            if (
              odds1.point !== undefined &&
              odds2.point !== undefined &&
              Math.abs(odds1.point + odds2.point) < 0.1
            ) {
              const { isArb, profitPercent } = checkArbitrage(
                odds1,
                odds2,
                config.minProfitPercent,
                config.maxProfitPercent
              )

              if (isArb) {
                const stakes = calculateStakes(
                  config.totalBankroll,
                  odds1.decimalOdds,
                  odds2.decimalOdds
                )

                opportunities.push({
                  id: uuidv4(),
                  eventId: event.id,
                  sport: event.sport_key,
                  homeTeam: event.home_team,
                  awayTeam: event.away_team,
                  commenceTime: new Date(event.commence_time),
                  market,
                  profitPercent,
                  totalStake: config.totalBankroll,
                  guaranteedProfit: stakes.guaranteedProfit,
                  legs: [
                    {
                      bookmaker: odds1.bookmaker,
                      outcome: odds1.outcome,
                      americanOdds: odds1.americanOdds,
                      decimalOdds: odds1.decimalOdds,
                      stake: stakes.stake1,
                      potentialReturn: stakes.stake1 * odds1.decimalOdds,
                      point: odds1.point,
                    },
                    {
                      bookmaker: odds2.bookmaker,
                      outcome: odds2.outcome,
                      americanOdds: odds2.americanOdds,
                      decimalOdds: odds2.decimalOdds,
                      stake: stakes.stake2,
                      potentialReturn: stakes.stake2 * odds2.decimalOdds,
                      point: odds2.point,
                    },
                  ],
                  detectedAt: new Date(),
                })
              }
            }
          }
        }
      }
    }
  }

  // Sort by profit percentage (highest first)
  return opportunities.sort((a, b) => b.profitPercent - a.profitPercent)
}
