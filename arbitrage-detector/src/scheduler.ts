import * as cron from 'node-cron'
import type { Config } from './types'
import { createOddsApiClient } from './fetcher/oddsApi'
import { scanForArbitrage } from './calculator'
import { createNotificationService } from './notifier'
import { createStorage } from './storage'

export class ArbitrageScheduler {
  private config: Config
  private cronJob: cron.ScheduledTask | null = null
  private isRunning = false

  constructor(config: Config) {
    this.config = config
  }

  /**
   * Run a single scan for arbitrage opportunities
   */
  async runScan(): Promise<void> {
    if (this.isRunning) {
      console.log('Scan already in progress, skipping...')
      return
    }

    this.isRunning = true
    const startTime = Date.now()

    try {
      console.log('\n====================================')
      console.log(`Starting arbitrage scan at ${new Date().toLocaleString()}`)
      console.log('====================================\n')

      // Initialize services
      const apiClient = createOddsApiClient(this.config)
      const notificationService = createNotificationService(this.config)
      const storage = createStorage()

      // Fetch odds from all sports
      console.log('Fetching odds from The Odds API...')
      const { events, remainingRequests } = await apiClient.fetchAllOdds(this.config)
      console.log(`Fetched ${events.length} events across all sports`)
      console.log(`API requests remaining: ${remainingRequests}`)

      // Scan for arbitrage opportunities
      console.log('\nScanning for arbitrage opportunities...')
      const opportunities = scanForArbitrage(events, this.config)

      if (opportunities.length === 0) {
        console.log('No arbitrage opportunities found.')
      } else {
        console.log(`Found ${opportunities.length} arbitrage opportunities!`)

        // Save opportunities to storage
        await storage.saveOpportunities(opportunities)

        // Send notifications for each opportunity
        console.log('Sending notifications...')
        await notificationService.notifyAllOpportunities(opportunities)
      }

      // Update scan stats
      await storage.updateLastScan()

      const duration = ((Date.now() - startTime) / 1000).toFixed(1)
      console.log(`\nScan completed in ${duration}s`)
      console.log('====================================\n')
    } catch (error) {
      console.error('Error during scan:', error)
    } finally {
      this.isRunning = false
    }
  }

  /**
   * Start the scheduler with cron-based scanning
   */
  start(): void {
    const interval = this.config.scanIntervalMinutes

    // Convert interval to cron expression
    // For intervals < 60 minutes, use */N format
    // For intervals >= 60 minutes, use 0 */N format
    let cronExpression: string
    if (interval < 60) {
      cronExpression = `*/${interval} * * * *`
    } else {
      const hours = Math.floor(interval / 60)
      cronExpression = `0 */${hours} * * *`
    }

    console.log(`Starting scheduler with interval: every ${interval} minutes`)
    console.log(`Cron expression: ${cronExpression}`)

    // Run immediately on start
    this.runScan()

    // Schedule subsequent runs
    this.cronJob = cron.schedule(cronExpression, () => {
      this.runScan()
    })

    console.log('Scheduler started. Press Ctrl+C to stop.')
  }

  /**
   * Stop the scheduler
   */
  stop(): void {
    if (this.cronJob) {
      this.cronJob.stop()
      this.cronJob = null
      console.log('Scheduler stopped.')
    }
  }
}

export function createScheduler(config: Config): ArbitrageScheduler {
  return new ArbitrageScheduler(config)
}
