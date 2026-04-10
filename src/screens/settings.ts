import {
  EvenAppBridge,
  ListContainerProperty,
  ListItemContainerProperty,
  RebuildPageContainer,
  TextContainerProperty,
} from '@evenrealities/even_hub_sdk'
import { Storage, KNOWN_STATIONS } from '../storage'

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

/** Labels for the settings list (same order as in `renderSettings`). */
export function buildSettingsItems(storage: Storage): string[] {
  const settings = storage.getSettings()
  const items: string[] = []

  items.push(`Refresh: ${settings.refreshMinutes} min  [▶ cycle]`)
  items.push(`Show reasons: ${settings.showReasons ? 'On ' : 'Off'} [▶ toggle]`)
  items.push('── Watched Lines ──')

  for (const line of ALL_LINES_CONFIG) {
    const checked = settings.watchedLines.includes(line.id) ? '✓' : ' '
    items.push(`[${checked}] ${line.name}`)
  }

  items.push('── Fav Stations ──')

  for (const station of KNOWN_STATIONS.slice(0, 20)) {
    const checked = settings.favouriteStations.includes(station) ? '★' : '☆'
    const name = station.length > 55 ? station.slice(0, 54) + '…' : station
    items.push(`${checked} ${name}`)
  }

  return items
}

const LINES_BLOCK_START = 3
/** First list index of the favourite-stations block (after both separators and line toggles). */
function favStationsStartIndex(): number {
  return LINES_BLOCK_START + ALL_LINES_CONFIG.length + 1
}

function lineBlockEndIndex(): number {
  return LINES_BLOCK_START + ALL_LINES_CONFIG.length - 1
}

/** Apply a list selection from the settings screen (`buildSettingsItems` indices). */
export async function applySettingsListSelection(
  storage: Storage,
  globalIdx: number
): Promise<void> {
  const items = buildSettingsItems(storage)
  if (globalIdx < 0 || globalIdx >= items.length) return

  if (globalIdx === 0) {
    await storage.cycleSettingOption(0)
    return
  }
  if (globalIdx === 1) {
    await storage.cycleSettingOption(1)
    return
  }
  if (globalIdx === 2) return

  const lineEnd = lineBlockEndIndex()
  if (globalIdx >= LINES_BLOCK_START && globalIdx <= lineEnd) {
    const line = ALL_LINES_CONFIG[globalIdx - LINES_BLOCK_START]
    await storage.toggleWatchedLine(line.id)
    return
  }

  if (globalIdx === lineEnd + 1) return

  const favStart = favStationsStartIndex()
  const j = globalIdx - favStart
  if (j >= 0 && j < 20) {
    await storage.toggleFavouriteStation(KNOWN_STATIONS[j])
  }
}

export async function renderSettings(
  bridge: EvenAppBridge,
  storage: Storage,
  selectedIdx: number
): Promise<{ windowStart: number }> {
  const items = buildSettingsItems(storage)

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
    itemContainer: new ListItemContainerProperty({
      itemCount: windowItems.length,
      itemName: windowItems,
    }),
    isEventCapture: 1,
  })

  await bridge.rebuildPageContainer(
    new RebuildPageContainer({
      containerTotalNum: 2,
      textObject: [header],
      listObject: [list],
    })
  )

  return { windowStart }
}
