import 'dotenv/config'
import { loadConfig, validateConfig } from './config'
import { createScheduler } from './scheduler'

async function main(): Promise<void> {
  console.log('========================================')
  console.log('    Arbitrage Bet Detector')
  console.log('========================================\n')

  try {
    // Load and validate configuration
    console.log('Loading configuration...')
    const config = loadConfig()
    validateConfig(config)
    console.log('Configuration loaded successfully.')
    console.log(`  - Sports: ${config.targetSports.join(', ')}`)
    console.log(`  - Bookmakers: ${config.targetBooks.join(', ')}`)
    console.log(`  - Markets: ${config.markets.join(', ')}`)
    console.log(`  - Min Profit: ${config.minProfitPercent}%`)
    console.log(`  - Bankroll: $${config.totalBankroll}`)
    console.log(`  - Scan Interval: ${config.scanIntervalMinutes} minutes`)

    // Log notification configuration
    if (config.notifications.slack) {
      console.log('  - Slack notifications: enabled')
    }
    if (config.notifications.discord) {
      console.log('  - Discord notifications: enabled')
    }
    if (!config.notifications.slack && !config.notifications.discord) {
      console.log('  - Notifications: console only')
    }

    console.log('')

    // Create and start scheduler
    const scheduler = createScheduler(config)

    // Handle graceful shutdown
    process.on('SIGINT', () => {
      console.log('\nReceived SIGINT, shutting down...')
      scheduler.stop()
      process.exit(0)
    })

    process.on('SIGTERM', () => {
      console.log('\nReceived SIGTERM, shutting down...')
      scheduler.stop()
      process.exit(0)
    })

    // Start scanning
    scheduler.start()
  } catch (error) {
    console.error('Fatal error:', error)
    process.exit(1)
  }
}

// Run the application
main()
