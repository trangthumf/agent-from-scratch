import { Low } from 'lowdb'
import { JSONFile } from 'lowdb/node'
import { join } from 'path'
import type { ArbitrageOpportunity } from '../types'

interface DatabaseSchema {
  opportunities: ArbitrageOpportunity[]
  lastScan: string | null
  scanCount: number
}

const defaultData: DatabaseSchema = {
  opportunities: [],
  lastScan: null,
  scanCount: 0,
}

export class Storage {
  private db: Low<DatabaseSchema>
  private initialized = false

  constructor(dbPath: string = './data/db.json') {
    const adapter = new JSONFile<DatabaseSchema>(dbPath)
    this.db = new Low(adapter, defaultData)
  }

  async init(): Promise<void> {
    if (this.initialized) return
    await this.db.read()
    this.db.data ||= defaultData
    this.initialized = true
  }

  async saveOpportunity(opportunity: ArbitrageOpportunity): Promise<void> {
    await this.init()
    
    // Check for duplicates (same event, market, and similar profit)
    const isDuplicate = this.db.data.opportunities.some(
      (opp) =>
        opp.eventId === opportunity.eventId &&
        opp.market === opportunity.market &&
        Math.abs(opp.profitPercent - opportunity.profitPercent) < 0.1 &&
        // Only consider duplicates within last hour
        new Date(opp.detectedAt).getTime() > Date.now() - 3600000
    )

    if (!isDuplicate) {
      this.db.data.opportunities.push(opportunity)
      await this.db.write()
    }
  }

  async saveOpportunities(opportunities: ArbitrageOpportunity[]): Promise<number> {
    let savedCount = 0
    for (const opp of opportunities) {
      await this.saveOpportunity(opp)
      savedCount++
    }
    return savedCount
  }

  async getRecentOpportunities(hours: number = 24): Promise<ArbitrageOpportunity[]> {
    await this.init()
    const cutoff = Date.now() - hours * 3600000

    return this.db.data.opportunities.filter(
      (opp) => new Date(opp.detectedAt).getTime() > cutoff
    )
  }

  async updateLastScan(): Promise<void> {
    await this.init()
    this.db.data.lastScan = new Date().toISOString()
    this.db.data.scanCount++
    await this.db.write()
  }

  async getStats(): Promise<{
    totalOpportunities: number
    lastScan: string | null
    scanCount: number
    recentOpportunities: number
  }> {
    await this.init()
    const recentOpps = await this.getRecentOpportunities(24)

    return {
      totalOpportunities: this.db.data.opportunities.length,
      lastScan: this.db.data.lastScan,
      scanCount: this.db.data.scanCount,
      recentOpportunities: recentOpps.length,
    }
  }

  async cleanup(daysToKeep: number = 7): Promise<number> {
    await this.init()
    const cutoff = Date.now() - daysToKeep * 24 * 3600000
    const originalCount = this.db.data.opportunities.length

    this.db.data.opportunities = this.db.data.opportunities.filter(
      (opp) => new Date(opp.detectedAt).getTime() > cutoff
    )

    await this.db.write()
    return originalCount - this.db.data.opportunities.length
  }
}

export function createStorage(dbPath?: string): Storage {
  return new Storage(dbPath)
}
