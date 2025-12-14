import type {
  Config,
  EventWithOdds,
  Market,
  Sport,
} from '../types'

const BASE_URL = 'https://api.the-odds-api.com/v4'

interface OddsApiOptions {
  apiKey: string
  sport: Sport
  markets: Market[]
  bookmakers: string[]
}

interface ApiResponse {
  data: EventWithOdds[]
  remainingRequests: number
  usedRequests: number
}

export class OddsApiClient {
  private apiKey: string

  constructor(apiKey: string) {
    this.apiKey = apiKey
  }

  /**
   * Fetch odds for a specific sport from all configured bookmakers
   */
  async fetchOdds(options: Omit<OddsApiOptions, 'apiKey'>): Promise<ApiResponse> {
    const { sport, markets, bookmakers } = options

    const params = new URLSearchParams({
      apiKey: this.apiKey,
      regions: 'us',
      markets: markets.join(','),
      bookmakers: bookmakers.join(','),
      oddsFormat: 'american',
    })

    const url = `${BASE_URL}/sports/${sport}/odds?${params.toString()}`

    try {
      const response = await fetch(url)

      if (!response.ok) {
        const errorBody = await response.text()
        throw new Error(
          `The Odds API error: ${response.status} ${response.statusText} - ${errorBody}`
        )
      }

      const data = (await response.json()) as EventWithOdds[]

      // Extract quota information from headers
      const remainingRequests = parseInt(
        response.headers.get('x-requests-remaining') || '0',
        10
      )
      const usedRequests = parseInt(
        response.headers.get('x-requests-used') || '0',
        10
      )

      return {
        data,
        remainingRequests,
        usedRequests,
      }
    } catch (error) {
      if (error instanceof Error) {
        throw new Error(`Failed to fetch odds for ${sport}: ${error.message}`)
      }
      throw error
    }
  }

  /**
   * Fetch odds for all configured sports
   */
  async fetchAllOdds(config: Config): Promise<{
    events: EventWithOdds[]
    remainingRequests: number
  }> {
    const allEvents: EventWithOdds[] = []
    let remainingRequests = 0

    for (const sport of config.targetSports) {
      try {
        console.log(`Fetching odds for ${sport}...`)
        const result = await this.fetchOdds({
          sport,
          markets: config.markets,
          bookmakers: config.targetBooks,
        })

        allEvents.push(...result.data)
        remainingRequests = result.remainingRequests

        console.log(
          `  Found ${result.data.length} events, ${remainingRequests} API requests remaining`
        )

        // Small delay between requests to be nice to the API
        await this.delay(500)
      } catch (error) {
        console.error(`Error fetching ${sport}:`, error)
        // Continue with other sports even if one fails
      }
    }

    return { events: allEvents, remainingRequests }
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms))
  }
}

/**
 * Create an OddsApiClient instance from config
 */
export function createOddsApiClient(config: Config): OddsApiClient {
  return new OddsApiClient(config.oddsApiKey)
}
