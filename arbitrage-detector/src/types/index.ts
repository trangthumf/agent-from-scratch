// Sport types supported by The Odds API
export type Sport =
  | 'americanfootball_nfl'
  | 'basketball_nba'
  | 'baseball_mlb'
  | 'icehockey_nhl'

// Bookmaker identifiers
export type Bookmaker =
  | 'draftkings'
  | 'fanduel'
  | 'betmgm'
  | 'williamhill_us' // Caesars
  | 'pointsbetus'

// Market types
export type Market = 'h2h' | 'spreads'

// Event from The Odds API
export interface Event {
  id: string
  sport_key: Sport
  sport_title: string
  commence_time: string
  home_team: string
  away_team: string
}

// Outcome from a bookmaker
export interface Outcome {
  name: string
  price: number // American odds
  point?: number // For spreads
}

// Market data from a bookmaker
export interface MarketData {
  key: Market
  last_update: string
  outcomes: Outcome[]
}

// Bookmaker odds data
export interface BookmakerData {
  key: Bookmaker
  title: string
  last_update: string
  markets: MarketData[]
}

// Full event with odds from The Odds API
export interface EventWithOdds extends Event {
  bookmakers: BookmakerData[]
}

// Normalized odds for comparison
export interface NormalizedOdds {
  eventId: string
  bookmaker: Bookmaker
  market: Market
  outcome: string
  americanOdds: number
  decimalOdds: number
  point?: number
  lastUpdated: Date
}

// Best odds for a specific outcome
export interface BestOdds {
  outcome: string
  bookmaker: Bookmaker
  americanOdds: number
  decimalOdds: number
  point?: number
}

// A single leg of an arbitrage bet
export interface ArbitrageLeg {
  bookmaker: Bookmaker
  outcome: string
  americanOdds: number
  decimalOdds: number
  stake: number
  potentialReturn: number
  point?: number
}

// Complete arbitrage opportunity
export interface ArbitrageOpportunity {
  id: string
  eventId: string
  sport: Sport
  homeTeam: string
  awayTeam: string
  commenceTime: Date
  market: Market
  profitPercent: number
  totalStake: number
  guaranteedProfit: number
  legs: ArbitrageLeg[]
  detectedAt: Date
}

// Configuration for the detector
export interface Config {
  oddsApiKey: string
  targetBooks: Bookmaker[]
  targetSports: Sport[]
  markets: Market[]
  minProfitPercent: number
  maxProfitPercent: number
  totalBankroll: number
  scanIntervalMinutes: number
  notifications: {
    slack?: { webhookUrl: string }
    discord?: { webhookUrl: string }
  }
}

// The Odds API response type
export interface OddsApiResponse {
  data: EventWithOdds[]
  remaining_requests: number
  used_requests: number
}
