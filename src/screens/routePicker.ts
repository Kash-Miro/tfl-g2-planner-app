import {
  EvenAppBridge,
  ListContainerProperty,
  ListItemContainerProperty,
  RebuildPageContainer,
  TextContainerProperty,
} from '@evenrealities/even_hub_sdk'
import { Storage } from '../storage'

// ─── Route Picker screen ──────────────────────────────────────────────────────
//
// Shows a scrollable list of stations. Used for both "from" and "to" selection.
// Favourites appear at the top of the list, then all known stations.
//
// Layout:
//   ┌─────────────────────────────┐
//   │ Plan Route — Pick FROM      │  ← header (text container)
//   ├─────────────────────────────┤
//   │ > King's Cross St. Pancras  │  ← list container (firmware scrolls)
//   │   Waterloo                  │
//   │   Liverpool Street          │
//   │   Angel                     │
//   │   ...                       │
//   └─────────────────────────────┘
//
// R1/G2: swipe up/down to scroll, press to confirm, double press to go back.

const MAX_LIST_CHARS = 64  // SDK list item limit

function truncate(s: string): string {
  return s.length > MAX_LIST_CHARS ? s.slice(0, MAX_LIST_CHARS - 1) + '…' : s
}

export async function renderRoutePicker(
  bridge: EvenAppBridge,
  storage: Storage,
  direction: 'from' | 'to',
  selectedIdx: number,
  fromStation?: string
): Promise<{ windowStart: number }> {
  const stations = storage.getAllStations()

  // Header text container (top strip)
  const headerText =
    direction === 'from'
      ? 'Plan Route\nPick starting station\n↕ Scroll  ● Select  ≪ Back'
      : `From: ${(fromStation ?? '').slice(0, 20)}\nPick destination\n↕ Scroll  ● Select  ≪ Back`

  const headerContainer = new TextContainerProperty({
    xPosition: 0,
    yPosition: 0,
    width: 576,
    height: 72,
    borderWidth: 1,
    borderColor: 8,
    paddingLength: 6,
    containerID: 1,
    containerName: 'rp-header',
    content: headerText,
    isEventCapture: 0,
  })

  // List container fills remaining space
  const listItems = stations.map((s, i) => {
    const favs = storage.getFavouriteStations()
    const isFav = favs.includes(s)
    const prefix = isFav ? '★ ' : '  '
    return truncate(prefix + s)
  })

  // SDK list max is 20 items — show a window around selectedIdx
  const windowSize = 20
  const windowStart = Math.max(0, Math.min(selectedIdx - 2, stations.length - windowSize))
  const windowItems = listItems.slice(windowStart, windowStart + windowSize)
  const adjustedSelected = selectedIdx - windowStart

  const listContainer = new ListContainerProperty({
    xPosition: 0,
    yPosition: 72,
    width: 576,
    height: 216,
    borderWidth: 0,
    borderColor: 5,
    paddingLength: 6,
    containerID: 2,
    containerName: 'rp-list',
    itemContainer: new ListItemContainerProperty({
      itemCount: windowItems.length,
      itemName: windowItems,
    }),
    isEventCapture: 1,
  })

  await bridge.rebuildPageContainer(
    new RebuildPageContainer({
      containerTotalNum: 2,
      textObject: [headerContainer],
      listObject: [listContainer],
    })
  )

  return { windowStart }
}
