# Arbitrage Bet Detector - Technical Architecture Plan

## Executive Summary

This document outlines the architecture for an automated arbitrage betting detector system that will:
- Scan odds from US sportsbooks (DraftKings, FanDuel, BetMGM, Caesars, PointsBet)
- Track pre-match odds for NFL, NBA, MLB, NHL (moneylines and spreads)
- Detect arbitrage opportunities and calculate optimal stakes
- Send notifications via Slack/Discord

---

## 1. System Architecture Overview

```mermaid
flowchart TB
    subgraph Scheduler
        CRON[Cron Job / Interval Timer]
    end
    
    subgraph OddsFetcher[Odds Fetching Layer]
        API[The Odds API]
        FALLBACK[Fallback Scrapers]
    end
    
    subgraph DataLayer[Data Layer]
        DB[(SQLite/LowDB)]
        CACHE[In-Memory Cache]
    end
    
    subgraph Calculator[Arbitrage Engine]
        NORM[Odds Normalizer]
        ARB[Arb Calculator]
        STAKE[Stake Optimizer]
    end
    
    subgraph Notifications
        SLACK[Slack Webhook]
        DISCORD[Discord Webhook]
    end
    
    CRON --> API
    API --> NORM
    FALLBACK --> NORM
    NORM --> CACHE
    NORM --> DB
    CACHE --> ARB
    ARB --> STAKE
    STAKE --> SLACK
    STAKE --> DISCORD
```

### Component Overview

| Component | Technology | Purpose |
|-----------|------------|---------|
| Scheduler | node-cron / setInterval | Trigger odds fetching at intervals |
| Odds Fetcher | got / axios | Fetch odds from APIs |
| Data Store | lowdb (JSON) or SQLite | Persist odds history |
| Arbitrage Engine | Custom TypeScript | Calculate arb opportunities |
| Notifier | Slack/Discord webhooks | Alert on opportunities |

---

## 2. Odds Data Source Strategy

### Primary: The Odds API (Recommended)

**The Odds API** (https://the-odds-api.com) is the most practical solution for your requirements:

| Feature | Details |
|---------|---------|
| Coverage | All target books: DraftKings, FanDuel, BetMGM, Caesars, PointsBet |
| Sports | NFL, NBA, MLB, NHL all supported |
| Markets | Moneylines (h2h), Spreads (spreads), Totals |
| Pricing | Free tier: 500 requests/month |
| Anti-bot | None - legitimate API access |

**Free Tier Limitations:**
- 500 requests/month
- If scanning 4 sports x 5 books every 15 minutes = ~11,520 requests/month
- **Solution**: Optimize by fetching all books in single request (costs 1 request per sport)

**Cost-Effective Approach:**
- Scan every 30 minutes = ~5,760 requests/month
- Monthly cost: ~$20-50 on paid tier (or use free tier sparingly)

### Alternative: Direct Sportsbook Access

If direct access is needed, here is the analysis per book:

| Sportsbook | Official API | Scraping Difficulty | Anti-Bot Level |
|------------|--------------|---------------------|----------------|
| DraftKings | No public API | Medium | Medium - Cloudflare |
| FanDuel | No public API | High | High - Akamai |
| BetMGM | No public API | Medium | Medium - Cloudflare |
| Caesars | No public API | High | High - PerimeterX |
| PointsBet | No public API | Low | Low |

**Recommendation**: Use The Odds API as primary source. No US sportsbook offers a public odds API.

---

## 3. Data Models

### 3.1 Event Model

```typescript
interface Event {
  id: string                    // Unique event identifier
  sport: Sport                  // NFL, NBA, MLB, NHL
  homeTeam: string
  awayTeam: string
  commenceTime: Date            // Event start time
  lastUpdated: Date
}

type Sport = 'americanfootball_nfl' | 'basketball_nba' | 'baseball_mlb' | 'icehockey_nhl'
```

### 3.2 Odds Model

```typescript
interface BookmakerOdds {
  eventId: string
  bookmaker: Bookmaker
  market: Market
  outcomes: Outcome[]
  lastUpdated: Date
}

type Bookmaker = 'draftkings' | 'fanduel' | 'betmgm' | 'williamhill_us' | 'pointsbetus'

type Market = 'h2h' | 'spreads'

interface Outcome {
  name: string                  // Team name or Over/Under
  price: number                 // American odds (-110, +150, etc)
  point?: number                // Spread value (e.g., -3.5)
}
```

### 3.3 Arbitrage Opportunity Model

```typescript
interface ArbitrageOpportunity {
  id: string
  eventId: string
  event: Event
  market: Market
  profit: number                // Profit percentage (e.g., 2.5 = 2.5%)
  totalStake: number            // Total amount to bet
  legs: ArbitrageLeg[]
  detectedAt: Date
  expiresAt?: Date
}

interface ArbitrageLeg {
  bookmaker: Bookmaker
  outcome: string               // Which outcome to bet
  odds: number                  // American odds
  decimalOdds: number           // Decimal format for calculations
  stake: number                 // Amount to bet on this leg
  potentialReturn: number
}
```

### 3.4 Configuration Model

```typescript
interface Config {
  targetBooks: Bookmaker[]
  targetSports: Sport[]
  markets: Market[]
  minProfitPercent: number      // Minimum arb % to alert (e.g., 0.5)
  maxProfitPercent: number      // Maximum to filter out stale/errors (e.g., 20)
  totalBankroll: number         // For stake calculations
  scanIntervalMinutes: number
  notifications: {
    slack?: { webhookUrl: string }
    discord?: { webhookUrl: string }
  }
}
```

---

## 4. Arbitrage Calculation Engine

### 4.1 Odds Conversion Functions

```typescript
// American to Decimal odds conversion
function americanToDecimal(american: number): number {
  if (american > 0) {
    return (american / 100) + 1
  } else {
    return (100 / Math.abs(american)) + 1
  }
}

// Calculate implied probability from decimal odds
function impliedProbability(decimalOdds: number): number {
  return 1 / decimalOdds
}
```

### 4.2 Arbitrage Detection Algorithm

```typescript
function detectArbitrage(
  outcome1Odds: number,  // Decimal odds for outcome 1
  outcome2Odds: number   // Decimal odds for outcome 2
): { isArb: boolean; profitPercent: number } {
  
  const impliedProb1 = 1 / outcome1Odds
  const impliedProb2 = 1 / outcome2Odds
  const totalImplied = impliedProb1 + impliedProb2
  
  // Arbitrage exists when total implied probability < 1
  const isArb = totalImplied < 1
  const profitPercent = isArb ? ((1 / totalImplied) - 1) * 100 : 0
  
  return { isArb, profitPercent }
}
```

### 4.3 Stake Calculation

```typescript
function calculateStakes(
  totalStake: number,
  outcome1DecimalOdds: number,
  outcome2DecimalOdds: number
): { stake1: number; stake2: number; guaranteedProfit: number } {
  
  const impliedProb1 = 1 / outcome1DecimalOdds
  const impliedProb2 = 1 / outcome2DecimalOdds
  const totalImplied = impliedProb1 + impliedProb2
  
  // Distribute stakes proportionally to implied probabilities
  const stake1 = totalStake * (impliedProb1 / totalImplied)
  const stake2 = totalStake * (impliedProb2 / totalImplied)
  
  // Calculate guaranteed return (same regardless of outcome)
  const return1 = stake1 * outcome1DecimalOdds
  const return2 = stake2 * outcome2DecimalOdds
  
  // These should be equal (within rounding)
  const guaranteedReturn = Math.min(return1, return2)
  const guaranteedProfit = guaranteedReturn - totalStake
  
  return {
    stake1: Math.round(stake1 * 100) / 100,
    stake2: Math.round(stake2 * 100) / 100,
    guaranteedProfit: Math.round(guaranteedProfit * 100) / 100
  }
}
```

### 4.4 Full Arbitrage Scanner Flow

```typescript
async function scanForArbitrage(events: EventWithOdds[]): Promise<ArbitrageOpportunity[]> {
  const opportunities: ArbitrageOpportunity[] = []
  
  for (const event of events) {
    // Group odds by market type
    const markets = groupByMarket(event.bookmakerOdds)
    
    for (const [market, oddsPerBook] of Object.entries(markets)) {
      // Find best odds for each outcome across all books
      const bestOdds = findBestOdds(oddsPerBook)
      
      // Check all outcome combinations for arbitrage
      const arb = checkArbitrage(bestOdds, market, event)
      
      if (arb && arb.profit >= config.minProfitPercent) {
        opportunities.push(arb)
      }
    }
  }
  
  return opportunities.sort((a, b) => b.profit - a.profit)
}
```

---

## 5. Notification System

### 5.1 Slack Integration

```typescript
interface SlackNotifier {
  webhookUrl: string
  
  sendArbitrageAlert(opp: ArbitrageOpportunity): Promise<void>
}

// Slack message format
const slackMessage = {
  blocks: [
    {
      type: 'header',
      text: {
        type: 'plain_text',
        text: '🎯 Arbitrage Opportunity Found!'
      }
    },
    {
      type: 'section',
      fields: [
        { type: 'mrkdwn', text: `*Event:*\n${event.homeTeam} vs ${event.awayTeam}` },
        { type: 'mrkdwn', text: `*Profit:*\n${profit.toFixed(2)}%` },
        { type: 'mrkdwn', text: `*Market:*\n${market}` },
        { type: 'mrkdwn', text: `*Sport:*\n${sport}` }
      ]
    },
    {
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: `*Bet 1:* ${leg1.bookmaker} - ${leg1.outcome} @ ${leg1.odds} - Stake: $${leg1.stake}\n` +
              `*Bet 2:* ${leg2.bookmaker} - ${leg2.outcome} @ ${leg2.odds} - Stake: $${leg2.stake}`
      }
    }
  ]
}
```

### 5.2 Discord Integration

```typescript
interface DiscordNotifier {
  webhookUrl: string
  
  sendArbitrageAlert(opp: ArbitrageOpportunity): Promise<void>
}

// Discord embed format
const discordEmbed = {
  embeds: [{
    title: '🎯 Arbitrage Opportunity Found!',
    color: 0x00ff00,
    fields: [
      { name: 'Event', value: `${homeTeam} vs ${awayTeam}`, inline: true },
      { name: 'Profit', value: `${profit.toFixed(2)}%`, inline: true },
      { name: 'Market', value: market, inline: true },
      { name: 'Leg 1', value: `${book1}: ${outcome1} @ ${odds1}\nStake: $${stake1}` },
      { name: 'Leg 2', value: `${book2}: ${outcome2} @ ${odds2}\nStake: $${stake2}` }
    ],
    timestamp: new Date().toISOString()
  }]
}
```

---

## 6. Anti-Bot Protection Strategies

Since you prefer using official APIs, anti-bot measures are minimal. However, here are strategies if direct scraping becomes necessary:

### 6.1 Current Recommendation: The Odds API

**No anti-bot needed** - This is a legitimate API service that aggregates odds from all major US sportsbooks.

### 6.2 Future Options for Direct Scraping

If you later need direct access for features not available via The Odds API:

| Strategy | Complexity | Cost | Effectiveness |
|----------|------------|------|---------------|
| **Puppeteer/Playwright** | Medium | Free | Works for basic sites |
| **Rotating Proxies** | Low | $20-50/mo | Avoids IP bans |
| **Residential Proxies** | Low | $50-200/mo | Better success rate |
| **Anti-Detect Browsers** | High | $100+/mo | For heavy protection |
| **CAPTCHA Solving** | Medium | Pay per solve | 2Captcha, Anti-Captcha |

### 6.3 External Services for Anti-Bot (If Needed Later)

| Service | Purpose | Pricing |
|---------|---------|---------|
| **ScrapingBee** | Managed scraping with anti-bot | $49/mo starter |
| **Bright Data** | Premium proxies + scraping | $500+/mo |
| **Apify** | Scraping platform | Free tier available |
| **Smartproxy** | Residential proxies | $80/mo starter |

---

## 7. Project Structure

```
arbitrage-detector/
├── src/
│   ├── index.ts                 # Entry point
│   ├── config.ts                # Configuration loader
│   ├── scheduler.ts             # Cron job setup
│   ├── fetcher/
│   │   ├── index.ts             # Fetcher interface
│   │   ├── oddsApi.ts           # The Odds API implementation
│   │   └── types.ts             # API response types
│   ├── calculator/
│   │   ├── index.ts             # Main calculator
│   │   ├── oddsConverter.ts     # Odds format conversions
│   │   ├── arbDetector.ts       # Arbitrage detection logic
│   │   └── stakeCalculator.ts   # Optimal stake calculations
│   ├── notifier/
│   │   ├── index.ts             # Notifier interface
│   │   ├── slack.ts             # Slack webhook
│   │   └── discord.ts           # Discord webhook
│   ├── storage/
│   │   ├── index.ts             # Storage interface
│   │   └── lowdb.ts             # LowDB implementation
│   └── types/
│       └── index.ts             # Shared types
├── data/
│   └── db.json                  # LowDB database file
├── .env                         # Environment variables
├── .env.example
├── package.json
├── tsconfig.json
└── README.md
```

---

## 8. Environment Variables

```bash
# .env.example

# The Odds API
ODDS_API_KEY=your_api_key_here

# Slack Notifications
SLACK_WEBHOOK_URL=https://hooks.slack.com/services/xxx/yyy/zzz

# Discord Notifications  
DISCORD_WEBHOOK_URL=https://discord.com/api/webhooks/xxx/yyy

# Configuration
SCAN_INTERVAL_MINUTES=30
MIN_PROFIT_PERCENT=0.5
MAX_PROFIT_PERCENT=20
TOTAL_BANKROLL=1000
```

---

## 9. Implementation Phases

### Phase 1: Core Infrastructure
- [ ] Set up project structure and dependencies
- [ ] Implement configuration loader
- [ ] Create The Odds API client
- [ ] Implement odds data models and types

### Phase 2: Arbitrage Engine
- [ ] Implement odds conversion utilities
- [ ] Build arbitrage detection algorithm
- [ ] Create stake calculation logic
- [ ] Add market comparison across books

### Phase 3: Data Storage
- [ ] Set up LowDB for persistence
- [ ] Store odds history for analysis
- [ ] Track detected opportunities
- [ ] Add deduplication for alerts

### Phase 4: Notifications
- [ ] Implement Slack webhook notifier
- [ ] Implement Discord webhook notifier
- [ ] Format opportunity messages
- [ ] Add rate limiting for notifications

### Phase 5: Scheduler and Automation
- [ ] Set up cron-based scanning
- [ ] Add graceful startup/shutdown
- [ ] Implement error handling and retries
- [ ] Add logging and monitoring

### Phase 6: Testing and Refinement
- [ ] Unit tests for arbitrage calculations
- [ ] Integration tests for API fetching
- [ ] Fine-tune profit thresholds
- [ ] Monitor and optimize API usage

---

## 10. Key Dependencies

```json
{
  "dependencies": {
    "axios": "^1.6.0",           // HTTP client for APIs
    "lowdb": "^7.0.1",           // JSON database (already in project)
    "node-cron": "^3.0.3",       // Scheduled tasks
    "zod": "^3.23.8",            // Schema validation (already in project)
    "dotenv": "^16.4.5",         // Environment variables (already in project)
    "uuid": "^11.0.2"            // Unique IDs (already in project)
  },
  "devDependencies": {
    "typescript": "^5.0.0",
    "@types/node": "^20.0.0",
    "vitest": "^1.0.0"           // Testing framework
  }
}
```

---

## 11. API Cost Analysis

### The Odds API Usage Estimation

| Scenario | Requests/Month | Tier | Monthly Cost |
|----------|----------------|------|--------------|
| Every 30 min, 4 sports | ~5,760 | Paid | ~$30-50 |
| Every 15 min, 4 sports | ~11,520 | Paid | ~$50-80 |
| Every hour, 4 sports | ~2,880 | Paid | ~$20-30 |
| Free tier testing | 500 | Free | $0 |

**Optimization Tips:**
- Batch requests (1 request returns all bookmakers)
- Only scan during active game hours
- Cache results to avoid redundant requests

---

## 12. Risk Considerations

### Technical Risks
- **Stale Odds**: Odds can change rapidly; arb windows may close before you bet
- **API Rate Limits**: Monitor usage to avoid exceeding limits
- **Data Accuracy**: Verify odds match actual sportsbook values

### Business Risks
- **Sportsbook Limits**: Books may limit accounts that consistently win on arbs
- **Legal Compliance**: Ensure betting is legal in your jurisdiction
- **Bankroll Management**: Never risk more than you can afford

### Mitigation Strategies
- Add timestamp checks to filter stale opportunities
- Implement conservative profit thresholds (>1% to account for timing)
- Log all opportunities for historical analysis

---

## Summary

This plan provides a comprehensive roadmap for building your arbitrage detector with:

1. **The Odds API** as the primary data source (avoids anti-bot issues entirely)
2. **Clean TypeScript architecture** following the existing project patterns
3. **Arbitrage calculation engine** with proper odds conversion and stake optimization
4. **Slack/Discord notifications** for real-time alerts
5. **Phased implementation** approach for manageable development

The estimated time to MVP is building phases 1-4, which gives you a working scanner with notifications.
