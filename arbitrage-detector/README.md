# Arbitrage Bet Detector

An automated system that scans odds from multiple US sportsbooks and detects arbitrage betting opportunities.

## Features

- **Multi-Bookmaker Scanning**: Fetches odds from DraftKings, FanDuel, BetMGM, Caesars, and PointsBet
- **US Sports Support**: NFL, NBA, MLB, NHL
- **Market Types**: Moneylines (h2h) and Spreads
- **Arbitrage Detection**: Finds opportunities where combined odds < 100%
- **Stake Calculator**: Optimal bet sizing for guaranteed profit
- **Notifications**: Slack and Discord webhook support
- **Scheduled Scanning**: Configurable scan intervals via cron

## Prerequisites

- Node.js 18+
- API key from [The Odds API](https://the-odds-api.com/) (free tier: 500 requests/month)

## Quick Start

1. **Install dependencies**

   ```bash
   cd arbitrage-detector
   npm install
   ```

2. **Configure environment**

   ```bash
   cp .env.example .env
   # Edit .env with your API key and notification webhooks
   ```

3. **Run the scanner**

   ```bash
   npm start
   ```

## Configuration

| Variable | Description | Default |
|----------|-------------|---------|
| `ODDS_API_KEY` | Your The Odds API key | Required |
| `SLACK_WEBHOOK_URL` | Slack webhook for notifications | Optional |
| `DISCORD_WEBHOOK_URL` | Discord webhook for notifications | Optional |
| `SCAN_INTERVAL_MINUTES` | How often to scan (minutes) | 30 |
| `MIN_PROFIT_PERCENT` | Minimum profit % to alert | 0.5 |
| `MAX_PROFIT_PERCENT` | Maximum profit % (filters stale) | 20 |
| `TOTAL_BANKROLL` | Amount for stake calculations | 1000 |

## How It Works

### Arbitrage Detection

Arbitrage occurs when the sum of implied probabilities across bookmakers is less than 100%.

```
Implied Probability = 1 / Decimal Odds
Arbitrage exists when: (1/Odds1) + (1/Odds2) < 1
Profit % = (1 / ((1/Odds1) + (1/Odds2)) - 1) * 100
```

### Example

Team A to win at DraftKings: +150 (decimal: 2.50)
Team B to win at FanDuel: +160 (decimal: 2.60)

```
Implied Prob A = 1/2.50 = 0.40 (40%)
Implied Prob B = 1/2.60 = 0.385 (38.5%)
Total = 0.785 (78.5%)

Since 78.5% < 100%, arbitrage exists!
Profit = (1/0.785 - 1) * 100 = 27.4%
```

### Stake Calculation

Stakes are distributed inversely proportional to odds:

```
Stake1 = TotalBankroll * (ImpliedProb1 / TotalImplied)
Stake2 = TotalBankroll * (ImpliedProb2 / TotalImplied)
```

This ensures equal returns regardless of which outcome wins.

## Project Structure

```
arbitrage-detector/
├── src/
│   ├── index.ts           # Entry point
│   ├── config.ts          # Configuration loader
│   ├── scheduler.ts       # Cron scheduler
│   ├── types/             # TypeScript types
│   ├── fetcher/           # API client for odds
│   ├── calculator/        # Arbitrage detection logic
│   ├── notifier/          # Slack/Discord notifications
│   └── storage/           # Database persistence
├── data/                  # Database files
├── package.json
├── tsconfig.json
└── .env.example
```

## API Usage

The Odds API free tier includes 500 requests/month. Each scan uses:
- 1 request per sport (fetches all bookmakers in one call)
- 4 sports = 4 requests per scan

**Estimated usage:**
- Every 30 min: ~5,760 requests/month (paid tier needed)
- Every hour: ~2,880 requests/month (paid tier needed)
- Manual scans: Use free tier for testing

## Notifications

### Slack

Create an incoming webhook at [Slack API](https://api.slack.com/messaging/webhooks).

### Discord

1. Go to channel settings
2. Integrations -> Webhooks
3. Create new webhook and copy URL

## Warnings

- **Odds Change Quickly**: Arbitrage windows may close before you can place bets
- **Account Limits**: Sportsbooks may limit accounts that consistently profit from arbs
- **Verify Odds**: Always verify odds on the actual sportsbook before betting
- **Legal Compliance**: Ensure sports betting is legal in your jurisdiction

## Development

```bash
# Type checking
npm run typecheck

# Run tests
npm test

# Development mode (auto-reload)
npm run dev
```

## License

MIT
