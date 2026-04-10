import {
  EvenAppBridge,
  ListContainerProperty,
  TextContainerProperty,
} from '@evenrealities/even_hub_sdk'
import { Storage, REFRESH_OPTIONS, KNOWN_STATIONS } from '../storage'

// ─── Settings screen ──────────────────────────────────────────────────────────
//
// A scrollable list of settings. Pressing an item cycles its value.
// Double press exits back to Home.
//
// Layout:
//   ┌─────────────────────────────┐
//   │ Settings  (≪ Home)          │
//   ├─────────────────────────────┤
//   │ > Refresh rate: 2 min       │
//   │   Show reasons: Off         │
//   │   ── Watched Lines ──        │
//   │   [✓] Central               │
//   │   [ ] Jubilee               │
//   │   [✓] Victoria              │
//   │   ── Fav Stations ──         │
//   │   [✓] King's Cross          │
//   └─────────────────────────────┘

// All known lines for settings display
export const ALL_LINES_CONFIG = [
  { id: 'bakerloo',         name: 'Bakerloo' },
  { id: 'central',          name: 'Central' },
  { id: 'circle',           name: 'Circle' },
  { id: 'district',         name: 'District' },
  { id: 'hammersmith-city', name: 'Hammersmith & City' },
  { id: 'jubilee',          name: 'Jubilee' },
  { id: 'metropolitan',     name: 'Metropolitan' },
  { id: 'northern',         name: 'Northern' },
  { id: 'piccadilly',       name: 'Piccadilly' },
  { id: 'victoria',         name: 'Victoria' },
  { id: 'waterloo-city',    name: 'Waterloo & City' },
  { id: 'elizabeth',        name: 'Elizabeth line' },
  { id: 'dlr',              name: 'DLR' },
  { id: 'overground',       name: 'Overground' },
]

export async function renderSettings(
  bridge: EvenAppBridge,
  storage: Storage,
  selectedIdx: number
): Promise<void> {
  const settings = storage.getSettings()

  // Build the settings items list
  const items: string[] = []

  // ① Refresh rate
  items.push(`Refresh: ${settings.refreshMinutes} min  [▶ cycle]`)

  // ② Show disruption reasons
  items.push(`Show reasons: ${settings.showReasons ? 'On ' : 'Off'} [▶ toggle]`)

  // ③ Separator
  items.push('── Watched Lines ──')

  // ④ Line toggles
  for (const line of ALL_LINES_CONFIG) {
    const checked = settings.watchedLines.includes(line.id) ? '✓' : ' '
    items.push(`[${checked}] ${line.name}`)
  }

  // ⑤ Separator
  items.push('── Fav Stations ──')

  // ⑥ Favourite station toggles (first 20)
  for (const station of KNOWN_STATIONS.slice(0, 20)) {
    const checked = settings.favouriteStations.includes(station) ? '★' : '☆'
    const name = station.length > 55 ? station.slice(0, 54) + '…' : station
    items.push(`${checked} ${name}`)
  }

  // Header strip
  const header = new TextContainerProperty({
    xPosition: 0,
    yPosition: 0,
    width: 576,
    height: 48,
    borderWidth: 1,
    borderColor: 8,
    paddingLength: 6,
    containerID: 1,
    containerName: 'settings-hdr',
    content: 'Settings  ● change value  ≪ Home',
    isEventCapture: 0,
  })

  // List of settings
  const windowSize = 20
  const windowStart = Math.max(0, Math.min(selectedIdx, items.length - windowSize))
  const windowItems = items.slice(windowStart, windowStart + windowSize)
  const adjustedSelected = selectedIdx - windowStart

  const list = new ListContainerProperty({
    xPosition: 0,
    yPosition: 48,
    width: 576,
    height: 240,
    borderWidth: 0,
    borderColor: 5,
    paddingLength: 4,
    containerID: 2,
    containerName: 'settings-list',
    dataList: windowItems,
    selectedIndex: Math.max(0, adjustedSelected),
    isEventCapture: 1,
  })

  await bridge.rebuildPageContainer(1, [header, list])
}
