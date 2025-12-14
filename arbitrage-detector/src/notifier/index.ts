import type { ArbitrageOpportunity, Config } from '../types'
import { SlackNotifier, createSlackNotifier } from './slack'
import { DiscordNotifier, createDiscordNotifier } from './discord'

export interface Notifier {
  sendArbitrageAlert(opportunity: ArbitrageOpportunity): Promise<void>
}

export class NotificationService {
  private notifiers: Notifier[] = []

  constructor(config: Config) {
    if (config.notifications.slack) {
      this.notifiers.push(createSlackNotifier(config.notifications.slack.webhookUrl))
    }

    if (config.notifications.discord) {
      this.notifiers.push(createDiscordNotifier(config.notifications.discord.webhookUrl))
    }
  }

  async notifyOpportunity(opportunity: ArbitrageOpportunity): Promise<void> {
    if (this.notifiers.length === 0) {
      console.log('No notification channels configured, logging to console only')
      this.logOpportunity(opportunity)
      return
    }

    const promises = this.notifiers.map((notifier) =>
      notifier.sendArbitrageAlert(opportunity).catch((error) => {
        console.error('Notification failed:', error)
      })
    )

    await Promise.all(promises)
  }

  async notifyAllOpportunities(opportunities: ArbitrageOpportunity[]): Promise<void> {
    for (const opportunity of opportunities) {
      await this.notifyOpportunity(opportunity)
      // Small delay between notifications to avoid rate limiting
      await this.delay(1000)
    }
  }

  private logOpportunity(opp: ArbitrageOpportunity): void {
    const leg1 = opp.legs[0]
    const leg2 = opp.legs[1]

    console.log('\n========================================')
    console.log(`ARBITRAGE OPPORTUNITY: +${opp.profitPercent.toFixed(2)}%`)
    console.log('========================================')
    console.log(`Event: ${opp.awayTeam} @ ${opp.homeTeam}`)
    console.log(`Sport: ${opp.sport}`)
    console.log(`Market: ${opp.market}`)
    console.log(`Profit: $${opp.guaranteedProfit.toFixed(2)}`)
    console.log(`Game Time: ${opp.commenceTime.toLocaleString()}`)
    console.log('----------------------------------------')
    console.log(`Bet 1: ${leg1.bookmaker} - ${leg1.outcome} @ ${leg1.americanOdds}`)
    console.log(`       Stake: $${leg1.stake.toFixed(2)}`)
    console.log(`Bet 2: ${leg2.bookmaker} - ${leg2.outcome} @ ${leg2.americanOdds}`)
    console.log(`       Stake: $${leg2.stake.toFixed(2)}`)
    console.log('========================================\n')
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms))
  }
}

export function createNotificationService(config: Config): NotificationService {
  return new NotificationService(config)
}

export { SlackNotifier, DiscordNotifier }
