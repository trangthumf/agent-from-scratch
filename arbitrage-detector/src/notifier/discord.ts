import type { ArbitrageOpportunity } from '../types'
import { formatAmericanOdds } from '../calculator/oddsConverter'

interface DiscordEmbed {
  title: string
  color: number
  fields: Array<{
    name: string
    value: string
    inline?: boolean
  }>
  timestamp: string
}

interface DiscordMessage {
  embeds: DiscordEmbed[]
}

export class DiscordNotifier {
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
        const errorText = await response.text()
        throw new Error(`Discord webhook failed: ${response.status} - ${errorText}`)
      }
    } catch (error) {
      console.error('Failed to send Discord notification:', error)
      throw error
    }
  }

  private formatMessage(opp: ArbitrageOpportunity): DiscordMessage {
    const sportName = this.getSportDisplayName(opp.sport)
    const marketName = opp.market === 'h2h' ? 'Moneyline' : 'Spread'

    const leg1 = opp.legs[0]
    const leg2 = opp.legs[1]

    const leg1Spread = leg1.point !== undefined ? ` (${leg1.point > 0 ? '+' : ''}${leg1.point})` : ''
    const leg2Spread = leg2.point !== undefined ? ` (${leg2.point > 0 ? '+' : ''}${leg2.point})` : ''

    // Green color for profit
    const embedColor = 0x00ff00

    return {
      embeds: [
        {
          title: `Arbitrage Opportunity: +${opp.profitPercent.toFixed(2)}%`,
          color: embedColor,
          fields: [
            {
              name: 'Event',
              value: `${opp.awayTeam} @ ${opp.homeTeam}`,
              inline: true,
            },
            {
              name: 'Sport',
              value: sportName,
              inline: true,
            },
            {
              name: 'Market',
              value: marketName,
              inline: true,
            },
            {
              name: 'Profit',
              value: `$${opp.guaranteedProfit.toFixed(2)} (${opp.profitPercent.toFixed(2)}%)`,
              inline: true,
            },
            {
              name: 'Total Stake',
              value: `$${opp.totalStake.toFixed(2)}`,
              inline: true,
            },
            {
              name: 'Game Time',
              value: opp.commenceTime.toLocaleString(),
              inline: true,
            },
            {
              name: `Bet 1: ${leg1.bookmaker.toUpperCase()}`,
              value:
                `${leg1.outcome}${leg1Spread} @ ${formatAmericanOdds(leg1.americanOdds)}\n` +
                `Stake: $${leg1.stake.toFixed(2)}\n` +
                `Return: $${leg1.potentialReturn.toFixed(2)}`,
              inline: false,
            },
            {
              name: `Bet 2: ${leg2.bookmaker.toUpperCase()}`,
              value:
                `${leg2.outcome}${leg2Spread} @ ${formatAmericanOdds(leg2.americanOdds)}\n` +
                `Stake: $${leg2.stake.toFixed(2)}\n` +
                `Return: $${leg2.potentialReturn.toFixed(2)}`,
              inline: false,
            },
          ],
          timestamp: new Date().toISOString(),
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

export function createDiscordNotifier(webhookUrl: string): DiscordNotifier {
  return new DiscordNotifier(webhookUrl)
}
