import { EvenAppBridge } from '@evenrealities/even_hub_sdk'

// ─── Persisted user data ───────────────────────────────────────────────────────

export interface AppSettings {
  /** Station names the user watches (shown on Favourites screen) */
  favouriteStations: string[]
  /** Line IDs the user wants alerts for, e.g. ['central','jubilee'] */
  watchedLines: string[]
  /** How often (minutes) to auto-refresh status */
  refreshMinutes: number
  /**
   * When true, Line Status → line detail shows TfL’s long `reason` text.
   * When false, only the short status line (e.g. “Minor Delays”) is shown.
   */
  showReasons: boolean
}

// All known London Underground stations — pre-populated so user can
// pick without typing. Subset of most-used; full list via TfL search.
export const KNOWN_STATIONS: string[] = [
  'Angel', 'Baker Street', 'Bank', 'Barbican', 'Bethnal Green',
  'Blackfriars', 'Bond Street', 'Borough', 'Brixton', 'Camden Town',
  'Canada Water', 'Canary Wharf', 'Cannon Street', 'Chancery Lane',
  'Charing Cross', 'City Thameslink', 'Clapham Common', 'Clapham Junction',
  'Clapham North', 'Clapham South', 'Covent Garden', 'Elephant & Castle',
  'Embankment', 'Euston', 'Euston Square', 'Farringdon', 'Finsbury Park',
  'Gloucester Road', 'Goodge Street', 'Green Park', 'Hammersmith',
  'High Street Kensington', 'Highbury & Islington', 'Holborn', 'Hyde Park Corner',
  'Kennington', 'King\'s Cross St. Pancras', 'Knightsbridge', 'Leicester Square',
  'Liverpool Street', 'London Bridge', 'London City Airport', 'London Fields',
  'Marylebone', 'Mile End', 'Moorgate', 'Monument', 'Notting Hill Gate',
  'Old Street', 'Oxford Circus', 'Paddington', 'Piccadilly Circus',
  'Pimlico', 'Putney Bridge', 'Queensway', 'Shepherd\'s Bush', 'Sloane Square',
  'South Kensington', 'Southwark', 'St. James\'s Park', 'St. Paul\'s',
  'Stockwell', 'Stratford', 'Temple', 'Tottenham Court Road',
  'Tower Hill', 'Vauxhall', 'Victoria', 'Waterloo', 'Westminster',
]

export { KNOWN_STATIONS as ALL_LINES_DISPLAY }

const ALL_LINES = [
  'bakerloo', 'central', 'circle', 'district', 'hammersmith-city',
  'jubilee', 'metropolitan', 'northern', 'piccadilly', 'victoria',
  'waterloo-city', 'elizabeth', 'dlr', 'overground',
]

// Settings options cycle (shown in Settings screen)
export const REFRESH_OPTIONS = [1, 2, 5, 10, 30]

const STORAGE_KEY = 'tfl_settings'

/** Watched lines shown on Favourites “My Lines” (cap matches Favourites screen). */
export const MAX_WATCHED_LINES = 5

/** Favourite stations (route picker ★ + Favourites screen). */
export const MAX_FAVOURITE_STATIONS = 5

const DEFAULT_SETTINGS: AppSettings = {
  favouriteStations: ['King\'s Cross St. Pancras', 'Waterloo', 'Liverpool Street'],
  watchedLines: ['central', 'jubilee', 'victoria'],
  refreshMinutes: 2,
  showReasons: false,
}

export class Storage {
  private bridge: EvenAppBridge
  private settings: AppSettings = { ...DEFAULT_SETTINGS }

  constructor(bridge: EvenAppBridge) {
    this.bridge = bridge
  }

  async load() {
    try {
      const raw = await this.bridge.getLocalStorage(STORAGE_KEY)
      if (raw) this.settings = { ...DEFAULT_SETTINGS, ...JSON.parse(raw) }
    } catch {
      // First run — use defaults
    }
    if (this.settings.watchedLines.length > MAX_WATCHED_LINES) {
      this.settings.watchedLines = this.settings.watchedLines.slice(0, MAX_WATCHED_LINES)
      await this.save()
    }
    if (this.settings.favouriteStations.length > MAX_FAVOURITE_STATIONS) {
      this.settings.favouriteStations = this.settings.favouriteStations.slice(
        0,
        MAX_FAVOURITE_STATIONS
      )
      await this.save()
    }
  }

  private async save() {
    await this.bridge.setLocalStorage(STORAGE_KEY, JSON.stringify(this.settings))
  }

  getSettings(): AppSettings {
    return this.settings
  }

  getFavouriteStations(): string[] {
    return this.settings.favouriteStations
  }

  /**
   * Stations for route / pickers: favourites first (any name), then the rest of `fullPool`.
   * Defaults to KNOWN_STATIONS when offline or before TfL list loads.
   */
  getAllStations(fullPool: string[] = KNOWN_STATIONS): string[] {
    const favSet = new Set(this.settings.favouriteStations)
    const rest = fullPool.filter(s => !favSet.has(s))
    return [...this.settings.favouriteStations, ...rest]
  }

  async toggleFavouriteStation(name: string) {
    const idx = this.settings.favouriteStations.indexOf(name)
    if (idx >= 0) {
      this.settings.favouriteStations.splice(idx, 1)
    } else if (
      this.settings.favouriteStations.length < MAX_FAVOURITE_STATIONS
    ) {
      this.settings.favouriteStations.push(name)
    }
    await this.save()
  }

  async toggleWatchedLine(lineId: string) {
    const idx = this.settings.watchedLines.indexOf(lineId)
    if (idx >= 0) this.settings.watchedLines.splice(idx, 1)
    else if (this.settings.watchedLines.length < MAX_WATCHED_LINES) {
      this.settings.watchedLines.push(lineId)
    }
    await this.save()
  }

  async cycleSettingOption(settingIndex: number) {
    // Settings screen has 3 options: refresh rate, show reasons, (future: alerts)
    if (settingIndex === 0) {
      const i = REFRESH_OPTIONS.indexOf(this.settings.refreshMinutes)
      const next = REFRESH_OPTIONS[(i + 1) % REFRESH_OPTIONS.length]
      this.settings.refreshMinutes = next
    } else if (settingIndex === 1) {
      this.settings.showReasons = !this.settings.showReasons
    }
    await this.save()
  }
}
