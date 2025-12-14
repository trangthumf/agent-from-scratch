import type { ArbitrageOpportunity } from '../types'
import { formatAmericanOdds } from '../calculator/oddsConverter'

interface SlackBlock {
  type: string
  text?: {
    type: string
    text: string
    emoji?: boolean
  }
  fields?: Array<{
    type: string
    text: string
  }>
}

interface SlackMessage {
  blocks: SlackBlock[]
}

export class SlackNotifier {
  private webhookUrl: string

  constructor(webhookUrl: string) {
    this.webhookUrl = webhookUrl
  }

  async sendArbitrageAlert(opportunity: ArbitrageOpportunity): Promise<void> {
    const message = this.formatMessage(opportunity)

    try {
      const response = await fetch(this.webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(message),
      })

      if (!response.ok) {
        throw new Error(`Slack webhook failed: ${response.status}`)
      }
    } catch (error) {
      console.error('Failed to send Slack notification:', error)
      throw error
    }
  }

  private formatMessage(opp: ArbitrageOpportunity): SlackMessage {
    const sportName = this.getSportDisplayName(opp.sport)
    const marketName = opp.market === 'h2h' ? 'Moneyline' : 'Spread'

    const leg1 = opp.legs[0]
    const leg2 = opp.legs[1]

    const leg1Spread = leg1.point !== undefined ? ` (${leg1.point > 0 ? '+' : ''}${leg1.point})` : ''
    const leg2Spread = leg2.point !== undefined ? ` (${leg2.point > 0 ? '+' : ''}${leg2.point})` : ''

    return {
      blocks: [
        {
          type: 'header',
          text: {
            type: 'plain_text',
            text: `Arbitrage Opportunity Found! +${opp.profitPercent.toFixed(2)}%`,
            emoji: true,
          },
        },
        {
          type: 'section',
          fields: [
            {
              type: 'mrkdwn',
              text: `*Event:*\n${opp.awayTeam} @ ${opp.homeTeam}`,
            },
            {
              type: 'mrkdwn',
              text: `*Sport:*\n${sportName}`,
            },
            {
              type: 'mrkdwn',
              text: `*Market:*\n${marketName}`,
            },
            {
              type: 'mrkdwn',
              text: `*Profit:*\n$${opp.guaranteedProfit.toFixed(2)} (${opp.profitPercent.toFixed(2)}%)`,
            },
          ],
        },
        {
          type: 'section',
          text: {
            type: 'mrkdwn',
            text:
              `*Bet 1:* ${leg1.bookmaker.toUpperCase()}\n` +
              `${leg1.outcome}${leg1Spread} @ ${formatAmericanOdds(leg1.americanOdds)}\n` +
              `Stake: $${leg1.stake.toFixed(2)} -> Return: $${leg1.potentialReturn.toFixed(2)}\n\n` +
              `*Bet 2:* ${leg2.bookmaker.toUpperCase()}\n` +
              `${leg2.outcome}${leg2Spread} @ ${formatAmericanOdds(leg2.americanOdds)}\n` +
              `Stake: $${leg2.stake.toFixed(2)} -> Return: $${leg2.potentialReturn.toFixed(2)}`,
          },
        },
        {
          type: 'section',
          text: {
            type: 'mrkdwn',
            text: `_Game starts: ${opp.commenceTime.toLocaleString()}_`,
          },
        },
      ],
    }
  }

  private getSportDisplayName(sport: string): string {
    const sportNames: Record<string, string> = {
      americanfootball_nfl: 'NFL',
      basketball_nba: 'NBA',
      baseball_mlb: 'MLB',
      icehockey_nhl: 'NHL',
    }
    return sportNames[sport] || sport
  }
}

export function createSlackNotifier(webhookUrl: string): SlackNotifier {
  return new SlackNotifier(webhookUrl)
}
