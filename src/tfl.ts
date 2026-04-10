// ─── TfL Unified API Service ──────────────────────────────────────────────────
// Docs: https://api.tfl.gov.uk
// Register at https://api-portal.tfl.gov.uk for a free app_key (500 req/day free)
// Set your key in .env as VITE_TFL_KEY

const TFL_BASE = 'https://api.tfl.gov.uk'
const APP_KEY = import.meta.env.VITE_TFL_KEY ?? ''

function apiUrl(path: string, params: Record<string, string> = {}): string {
  const url = new URL(TFL_BASE + path)
  if (APP_KEY) url.searchParams.set('app_key', APP_KEY)
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v)
  return url.toString()
}

// ─── Types ────────────────────────────────────────────────────────────────────

export interface LineStatus {
  id: string
  name: string
  statusSeverity: number     // 10 = Good service, lower = worse
  statusDescription: string  // "Good Service", "Minor Delays", "Severe Delays" etc
  reason?: string            // Disruption detail
}

export interface JourneyLeg {
  duration: number           // minutes
  instruction: string        // human-readable direction
  departureTime: string
  arrivalTime: string
  mode: string               // tube, walk, bus
  lineName?: string
  departurePoint: string
  arrivalPoint: string
}

export interface Journey {
  duration: number           // total minutes
  legs: JourneyLeg[]
  departureTime: string
  arrivalTime: string
}

// Short line name for the glasses display (max ~8 chars in a tight layout)
export const LINE_SHORT: Record<string, string> = {
  bakerloo: 'Bkrloo',
  central: 'Central',
  circle: 'Circle',
  district: 'District',
  'hammersmith-city': 'H&City',
  jubilee: 'Jubilee',
  metropolitan: 'Metro',
  northern: 'North',
  piccadilly: 'Picc',
  victoria: 'Victoria',
  'waterloo-city': 'W&City',
  elizabeth: 'Eliz.',
  dlr: 'DLR',
  overground: 'Ovgrd',
}

// Severity → short label
export function severityLabel(s: number): string {
  if (s >= 10) return '✓ Good'
  if (s >= 8)  return '~ Minor'
  if (s >= 5)  return '! Delays'
  if (s >= 3)  return '!! Severe'
  return 'X Closed'
}

/** TfL uses 10 = good service on line status severity. */
export function isGoodService(s: LineStatus): boolean {
  return s.statusSeverity >= 10
}

// ─── API calls ────────────────────────────────────────────────────────────────

export class TflService {
  /** Get current status for all tube lines */
  async getLineStatuses(): Promise<LineStatus[]> {
    const res = await fetch(
      apiUrl('/Line/Mode/tube,dlr,overground,elizabeth-line/Status')
    )
    if (!res.ok) throw new Error(`TfL status ${res.status}`)
    const data: any[] = await res.json()

    return data.map(line => {
      const topStatus = line.lineStatuses?.[0] ?? {}
      return {
        id: line.id,
        name: line.name,
        statusSeverity: topStatus.statusSeverity ?? 10,
        statusDescription: topStatus.statusSeverityDescription ?? 'Unknown',
        reason: topStatus.reason,
      }
    })
  }

  /** Get status for specific lines (by IDs, e.g. ['central','jubilee']) */
  async getStatusForLines(lineIds: string[]): Promise<LineStatus[]> {
    if (!lineIds.length) return []
    const ids = lineIds.join(',')
    const res = await fetch(apiUrl(`/Line/${ids}/Status`))
    if (!res.ok) throw new Error(`TfL status ${res.status}`)
    const data: any[] = await res.json()

    return data.map(line => {
      const topStatus = line.lineStatuses?.[0] ?? {}
      return {
        id: line.id,
        name: line.name,
        statusSeverity: topStatus.statusSeverity ?? 10,
        statusDescription: topStatus.statusSeverityDescription ?? 'Unknown',
        reason: topStatus.reason,
      }
    })
  }

  /**
   * Plan a journey between two stations.
   * from/to can be station names, naptan IDs, or postcodes.
   * mode: 'quickest' | 'fewest' (fewest changes)
   */
  async planJourney(
    from: string,
    to: string,
    mode: 'quickest' | 'fewest' = 'quickest'
  ): Promise<Journey[]> {
    const params: Record<string, string> = {
      mode: 'tube,dlr,overground,elizabeth-line,walking',
    }
    if (mode === 'fewest') params.journeyPreference = 'leastchanges'
    else params.journeyPreference = 'leasttime'

    const encodedFrom = encodeURIComponent(from)
    const encodedTo = encodeURIComponent(to)

    const res = await fetch(
      apiUrl(`/Journey/JourneyResults/${encodedFrom}/to/${encodedTo}`, params)
    )
    if (!res.ok) throw new Error(`TfL journey ${res.status}`)
    const data = await res.json()

    const journeys: any[] = data.journeys ?? []
    return journeys.slice(0, 3).map(j => ({
      duration: j.duration ?? 0,
      departureTime: formatTime(j.startDateTime),
      arrivalTime: formatTime(j.arrivalDateTime),
      legs: (j.legs ?? []).map((leg: any) => ({
        duration: leg.duration ?? 0,
        instruction: leg.instruction?.summary ?? '',
        departureTime: formatTime(leg.departureTime),
        arrivalTime: formatTime(leg.arrivalTime),
        mode: leg.mode?.name ?? 'tube',
        lineName: leg.routeOptions?.[0]?.name,
        departurePoint: leg.departurePoint?.commonName ?? '',
        arrivalPoint: leg.arrivalPoint?.commonName ?? '',
      })),
    }))
  }

  /** Search for stations by name — used for route picker */
  async searchStations(query: string): Promise<string[]> {
    if (query.length < 2) return []
    const res = await fetch(
      apiUrl('/StopPoint/Search', { query, modes: 'tube,dlr,overground,elizabeth-line' })
    )
    if (!res.ok) return []
    const data = await res.json()
    return (data.matches ?? [])
      .slice(0, 20)
      .map((m: any) => m.name as string)
      .filter(Boolean)
  }
}

function formatTime(dt?: string): string {
  if (!dt) return ''
  // TfL returns ISO or "HH:MM" strings
  const d = new Date(dt)
  if (isNaN(d.getTime())) return dt
  return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
}
