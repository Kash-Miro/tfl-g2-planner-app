import {
  EvenAppBridge,
  ListContainerProperty,
  ListItemContainerProperty,
  RebuildPageContainer,
  TextContainerProperty,
} from '@evenrealities/even_hub_sdk'
import { Storage, MAX_FAVOURITE_STATIONS } from '../storage'
import type { TflService } from '../tfl'

// ─── Settings screen ──────────────────────────────────────────────────────────
//
// Main list: refresh, detail, watched lines, then one row to open favourite picker.
// Pick list: full TfL tube/DLR/Overground/Elizabeth list with ★; ● toggles (max 5).
//

export type SettingsPhase = 'main' | 'pickFavourite'

// All known lines for settings display
export const ALL_LINES_CONFIG = [
  { id: 'bakerloo', name: 'Bakerloo' },
  { id: 'central', name: 'Central' },
  { id: 'circle', name: 'Circle' },
  { id: 'district', name: 'District' },
  { id: 'hammersmith-city', name: 'Hammersmith & City' },
  { id: 'jubilee', name: 'Jubilee' },
  { id: 'metropolitan', name: 'Metropolitan' },
  { id: 'northern', name: 'Northern' },
  { id: 'piccadilly', name: 'Piccadilly' },
  { id: 'victoria', name: 'Victoria' },
  { id: 'waterloo-city', name: 'Waterloo & City' },
  { id: 'elizabeth', name: 'Elizabeth line' },
  { id: 'dlr', name: 'DLR' },
  { id: 'overground', name: 'Overground' },
]

const LINES_BLOCK_START = 3
const LIST_MAX = 58

export function lineBlockEndIndex(): number {
  return LINES_BLOCK_START + ALL_LINES_CONFIG.length - 1
}

/** Separator row under watched lines. */
export function settingsFavouriteSeparatorIndex(): number {
  return lineBlockEndIndex() + 1
}

/** Row that opens the full-station picker. */
export function settingsFavouriteOpenRowIndex(): number {
  return lineBlockEndIndex() + 2
}

function lineRow(checked: boolean, name: string): string {
  const mark = checked ? 'x' : ' '
  return `[${mark}] ${name}`
}

/** Labels for the settings list (`renderSettings` main phase). */
export function buildSettingsItems(storage: Storage): string[] {
  const settings = storage.getSettings()
  const items: string[] = []

  items.push(`Refresh: ${settings.refreshMinutes} min  [▶ cycle]`)
  items.push(
    `Detail text: ${settings.showReasons ? 'Full' : 'Short'} [▶ toggle]`
  )
  items.push('── Lines you follow (★ max 5) ──')

  for (const line of ALL_LINES_CONFIG) {
    items.push(
      lineRow(
        settings.watchedLines.includes(line.id),
        line.name
      )
    )
  }

  const n = settings.favouriteStations.length
  items.push(`── Favourite stations (max ${MAX_FAVOURITE_STATIONS}) ──`)
  items.push(
    `Pick stations ${n}/${MAX_FAVOURITE_STATIONS} · ● open list ▼`
  )

  return items
}

/** Apply list selection on **main** settings only (not picker). */
export async function applySettingsListSelection(
  storage: Storage,
  globalIdx: number
): Promise<void> {
  if (globalIdx === settingsFavouriteOpenRowIndex()) return

  if (globalIdx < 0) return
  if (globalIdx === 0) {
    await storage.cycleSettingOption(0)
    return
  }
  if (globalIdx === 1) {
    await storage.cycleSettingOption(1)
    return
  }
  if (globalIdx === 2) return
  if (globalIdx === settingsFavouriteSeparatorIndex()) return

  const lineEnd = lineBlockEndIndex()
  if (globalIdx >= LINES_BLOCK_START && globalIdx <= lineEnd) {
    const line = ALL_LINES_CONFIG[globalIdx - LINES_BLOCK_START]
    await storage.toggleWatchedLine(line.id)
  }
}

const HEADER_TITLE_H = 24
const HEADER_SUB_H = 22
const HEADER_SUB_Y = HEADER_TITLE_H
const PICK_LIST_TOP = HEADER_SUB_Y + HEADER_SUB_H

export async function renderSettingsFavouritePick(
  bridge: EvenAppBridge,
  storage: Storage,
  tfl: TflService,
  selectedIdx: number
): Promise<{ windowStart: number }> {
  const stations = await tfl.getAllPickerStations()
  const favs = new Set(storage.getSettings().favouriteStations)
  const n = storage.getSettings().favouriteStations.length

  const titleText = new TextContainerProperty({
    xPosition: 0,
    yPosition: 0,
    width: 576,
    height: HEADER_TITLE_H,
    borderWidth: 0,
    borderColor: 5,
    paddingLength: 0,
    containerID: 1,
    containerName: 'set-fav-title',
    content: 'Settings',
    isEventCapture: 0,
  })

  const atCap = n >= MAX_FAVOURITE_STATIONS
  const subText = new TextContainerProperty({
    xPosition: 0,
    yPosition: HEADER_SUB_Y,
    width: 576,
    height: HEADER_SUB_H,
    borderWidth: 0,
    borderColor: 5,
    paddingLength: 0,
    containerID: 4,
    containerName: 'set-fav-sub',
    content: atCap
      ? `Favourites 5/5 (full) · ● off to free a slot  Dbl:back`
      : `Favourites ${n}/${MAX_FAVOURITE_STATIONS} · ● toggle  Dbl:back`,
    isEventCapture: 0,
  })

  const listItems = stations.map(s => {
    const star = favs.has(s) ? '★ ' : '  '
    const label = s.length > LIST_MAX ? s.slice(0, LIST_MAX - 1) + '…' : s
    return `${star}${label}`
  })

  const windowSize = 20
  const windowStart = Math.max(
    0,
    Math.min(selectedIdx - 2, Math.max(0, stations.length - windowSize))
  )
  let windowItems = listItems.slice(windowStart, windowStart + windowSize)
  if (listItems.length > 0 && windowItems.length === 0) {
    windowItems = listItems.slice(0, Math.min(windowSize, listItems.length))
  }

  const list = new ListContainerProperty({
    xPosition: 0,
    yPosition: PICK_LIST_TOP,
    width: 576,
    height: 288 - PICK_LIST_TOP,
    borderWidth: 0,
    borderColor: 5,
    paddingLength: 4,
    containerID: 2,
    containerName: 'set-fav-list',
    itemContainer: new ListItemContainerProperty({
      itemCount: windowItems.length,
      itemName: windowItems,
    }),
    isEventCapture: 1,
  })

  await bridge.rebuildPageContainer(
    new RebuildPageContainer({
      containerTotalNum: 3,
      textObject: [titleText, subText],
      listObject: [list],
    })
  )

  return { windowStart }
}

export async function renderSettings(
  bridge: EvenAppBridge,
  storage: Storage,
  selectedIdx: number
): Promise<{ windowStart: number }> {
  const items = buildSettingsItems(storage)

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
    content: 'Settings  ● pick row  Dbl:Menu  Hold:Menu',
    isEventCapture: 0,
  })

  const windowSize = 20
  const windowStart = Math.max(0, Math.min(selectedIdx, items.length - windowSize))
  const windowItems = items.slice(windowStart, windowStart + windowSize)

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
