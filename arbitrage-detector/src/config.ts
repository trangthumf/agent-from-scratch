import { z } from 'zod'
import type { Bookmaker, Config, Market, Sport } from './types'

// Schema for environment validation
const envSchema = z.object({
  ODDS_API_KEY: z.string().min(1, 'ODDS_API_KEY is required'),
  SLACK_WEBHOOK_URL: z.string().optional(),
  DISCORD_WEBHOOK_URL: z.string().optional(),
  SCAN_INTERVAL_MINUTES: z.string().default('30'),
  MIN_PROFIT_PERCENT: z.string().default('0.5'),
  MAX_PROFIT_PERCENT: z.string().default('20'),
  TOTAL_BANKROLL: z.string().default('1000'),
})

// Default configuration values
const DEFAULT_BOOKS: Bookmaker[] = [
  'draftkings',
  'fanduel',
  'betmgm',
  'williamhill_us',
  'pointsbetus',
]

const DEFAULT_SPORTS: Sport[] = [
  'americanfootball_nfl',
  'basketball_nba',
  'baseball_mlb',
  'icehockey_nhl',
]

const DEFAULT_MARKETS: Market[] = ['h2h', 'spreads']

export function loadConfig(): Config {
  const env = envSchema.parse(process.env)

  const config: Config = {
    oddsApiKey: env.ODDS_API_KEY,
    targetBooks: DEFAULT_BOOKS,
    targetSports: DEFAULT_SPORTS,
    markets: DEFAULT_MARKETS,
    minProfitPercent: parseFloat(env.MIN_PROFIT_PERCENT),
    maxProfitPercent: parseFloat(env.MAX_PROFIT_PERCENT),
    totalBankroll: parseFloat(env.TOTAL_BANKROLL),
    scanIntervalMinutes: parseInt(env.SCAN_INTERVAL_MINUTES, 10),
    notifications: {},
  }

  if (env.SLACK_WEBHOOK_URL) {
    config.notifications.slack = { webhookUrl: env.SLACK_WEBHOOK_URL }
  }

  if (env.DISCORD_WEBHOOK_URL) {
    config.notifications.discord = { webhookUrl: env.DISCORD_WEBHOOK_URL }
  }

  return config
}

export function validateConfig(config: Config): void {
  if (config.minProfitPercent < 0) {
    throw new Error('MIN_PROFIT_PERCENT must be >= 0')
  }

  if (config.maxProfitPercent <= config.minProfitPercent) {
    throw new Error('MAX_PROFIT_PERCENT must be > MIN_PROFIT_PERCENT')
  }

  if (config.totalBankroll <= 0) {
    throw new Error('TOTAL_BANKROLL must be > 0')
  }

  if (config.scanIntervalMinutes < 1) {
    throw new Error('SCAN_INTERVAL_MINUTES must be >= 1')
  }

  if (!config.notifications.slack && !config.notifications.discord) {
    console.warn(
      'Warning: No notification channels configured. Opportunities will only be logged.'
    )
  }
}
