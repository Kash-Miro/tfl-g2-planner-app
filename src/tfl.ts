// ─── TfL Unified API Service ──────────────────────────────────────────────────
// Docs: https://api.tfl.gov.uk
// Register at https://api-portal.tfl.gov.uk for a free app_key (500 req/day free)
// Set your key in .env as VITE_TFL_KEY

import { KNOWN_STATIONS } from './storage'

const TFL_BASE = 'https://api.tfl.gov.uk'
const APP_KEY = import.meta.env.VITE_TFL_KEY ?? ''

function apiUrl(path: string, params: Record<string, string> = {}): string {
  const url = new URL(TFL_BASE + path)
  if (APP_KEY) url.searchParams.set('app_key', APP_KEY)
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v)
  return url.toString()
}

/**
 * Plain names like "Baker Street" yield HTTP 300 (bus stops, roads). Prefer tube stop.
 */
function journeyLocationQuery(name: string): string {
  const t = name.trim()
  if (!t) return t
  if (
    /underground station|dlr station|\brail station|thameslink|overground station|elizabeth line|tram\b/i.test(
      t
    )
  ) {
    return t
  }
  if (/\bairport\b|\bjunction\b|\(london\)| pier$/i.test(t)) return t
  return `${t} Underground Station`
}

function pickBestDisambiguationOption(options: any[]): any | undefined {
  if (!options?.length) return undefined
  const scored = options.map((o, i) => {
    const modes: string[] = o.place?.modes ?? []
    const hasTube = modes.some(m => String(m).toLowerCase() === 'tube')
    const naptan = String(o.place?.naptanId ?? '')
    const tubeNaptan = naptan.startsWith('940GZZ') || naptan.startsWith('9400ZZ')
    const busOnly =
      modes.length > 0 &&
      modes.every(m => String(m).toLowerCase() === 'bus')
    const name = String(o.place?.commonName ?? '')
    const looksUnderground = /underground station/i.test(name)
    let score = Number(o.matchQuality ?? 0)
    if (hasTube) score += 100_000
    if (tubeNaptan) score += 50_000
    if (looksUnderground) score += 20_000
    if (busOnly) score -= 80_000
    return { o, score, i }
  })
  scored.sort((a, b) => b.score - a.score || a.i - b.i)
  return scored[0].o
}

/** TfL 300 body: follow one disambiguation uri (tube-favoured). */
function disambiguationFollowUri(data: any): string | undefined {
  const fromOpts = data.fromLocationDisambiguation?.disambiguationOptions
  const toOpts = data.toLocationDisambiguation?.disambiguationOptions
  if (fromOpts?.length) {
    const o = pickBestDisambiguationOption(fromOpts)
    if (o?.uri && typeof o.uri === 'string') return o.uri
  }
  if (toOpts?.length) {
    const o = pickBestDisambiguationOption(toOpts)
    if (o?.uri && typeof o.uri === 'string') return o.uri
  }
  return undefined
}

/** Strip TfL API suffixes so picker labels match planJourney disambiguation. */
function normalizePickerStationName(raw: string): string {
  let s = raw.trim()
  if (!s) return s
  s = s.replace(/\s+Underground Station\s*$/i, '')
  s = s.replace(/\s+DLR Station\s*$/i, '')
  s = s.replace(/\s+Rail Station\s*$/i, '')
  s = s.replace(/\s+Overground Station\s*$/i, '')
  s = s.replace(/\s+Elizabeth Line Station\s*$/i, '')
  s = s.replace(/\s+\(London\)\s*$/i, '')
  return s.trim()
}

/** Modes we surface in station pickers (must match journey `mode` param). */
const PICKER_MODES = new Set([
  'tube',
  'dlr',
  'overground',
  'elizabeth-line',
])

/** Parent stop types that represent a named station (not a platform/entrance). */
const PICKER_STOP_TYPES = new Set([
  'NaptanMetroStation',
  'NaptanRailStation',
])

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

// ─── API calls ────────────────────────────────────────────────────────────────

export class TflService {
  /**
   * Bump when picker source changes so we never reuse a short/outdated cached list
   * in the same JS session (e.g. HMR).
   */
  private static readonly pickerCacheRevision = 2

  private pickerStationsCache: string[] | null = null
  private pickerStationsCacheRevision = -1
  private pickerStationsInflight: Promise<string[]> | null = null

  /**
   * All distinct station names on tube, DLR, Overground, and Elizabeth line. One
   * `StopPoint/Mode/...` request (works on slow devices); falls back to curated
   * names if TfL is unreachable.
   */
  async getAllPickerStations(): Promise<string[]> {
    if (
      this.pickerStationsCache != null &&
      this.pickerStationsCacheRevision === TflService.pickerCacheRevision
    ) {
      return this.pickerStationsCache
    }
    this.pickerStationsCache = null

    if (!this.pickerStationsInflight) {
      this.pickerStationsInflight = this.fetchAllPickerStations()
        .then(list => {
          this.pickerStationsCache = list
          this.pickerStationsCacheRevision = TflService.pickerCacheRevision
          return list
        })
        .catch(() =>
          [...KNOWN_STATIONS].sort((a, b) => a.localeCompare(b, 'en'))
        )
        .finally(() => {
          this.pickerStationsInflight = null
        })
    }
    return this.pickerStationsInflight
  }

  private async fetchAllPickerStations(): Promise<string[]> {
    const res = await fetch(
      apiUrl('/StopPoint/Mode/tube,dlr,overground,elizabeth-line')
    )
    if (!res.ok) throw new Error(`TfL stop points ${res.status}`)
    const data: any = await res.json()
    const stopPoints: any[] = data.stopPoints ?? []
    if (!Array.isArray(stopPoints) || !stopPoints.length) {
      throw new Error('TfL stop points empty')
    }

    const names = new Set<string>()
    for (const k of KNOWN_STATIONS) names.add(k)

    for (const sp of stopPoints) {
      const st = sp?.stopType as string | undefined
      if (!st || !PICKER_STOP_TYPES.has(st)) continue
      const modes: string[] = sp.modes ?? []
      if (
        !modes.some(m => PICKER_MODES.has(String(m).toLowerCase()))
      ) {
        continue
      }
      const raw = sp.commonName
      if (typeof raw !== 'string' || !raw) continue
      names.add(normalizePickerStationName(raw))
    }

    const list = [...names].filter(Boolean).sort((a, b) => a.localeCompare(b, 'en'))
    // Route-sequence path produced ~430+ stops; incomplete payloads mean a flaky network.
    if (list.length < 200) {
      throw new Error(`TfL picker list suspiciously short (${list.length})`)
    }
    return list
  }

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

    const qFrom = journeyLocationQuery(from)
    const qTo = journeyLocationQuery(to)
    const encodedFrom = encodeURIComponent(qFrom)
    const encodedTo = encodeURIComponent(qTo)

    let res = await fetch(
      apiUrl(`/Journey/JourneyResults/${encodedFrom}/to/${encodedTo}`, params)
    )

    for (let attempt = 0; attempt < 5 && res.status === 300; attempt++) {
      const dis = await res.json()
      const rel = disambiguationFollowUri(dis)
      if (!rel) {
        throw new Error('TfL journey ambiguous (could not pick a tube stop)')
      }
      const path = rel.startsWith('/') ? rel : `/${rel}`
      res = await fetch(apiUrl(path, {}))
    }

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
