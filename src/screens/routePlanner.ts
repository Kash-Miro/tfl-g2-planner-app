import {
  EvenAppBridge,
  ListContainerProperty,
  ListItemContainerProperty,
  RebuildPageContainer,
  TextContainerProperty,
} from '@evenrealities/even_hub_sdk'
import { Storage } from '../storage'
import type { TflService } from '../tfl'

// ─── Plan Route: hub-style header (24 / 22 px) + form list (From / To rows) ──
//
// Form: ONE list (2 items) — SDK allows only one isEventCapture=1; Up/Down + ● work.
// Pick: full station list; double / DblPress cancels to form.
//

export type RoutePlannerPhase = 'form' | 'pickFrom' | 'pickTo'

const MAX_LIST_CHARS = 64
const MAX_ROW_CHARS = 44

const HEADER_TITLE_H = 24
const HEADER_SUB_H = 22
const HEADER_SUB_Y = HEADER_TITLE_H
const FORM_LIST_TOP = HEADER_SUB_Y + HEADER_SUB_H
/** Form: list fills space above footer; pick: same top as form list. */
const FORM_FOOTER_H = 22
const FORM_FOOTER_Y = 288 - FORM_FOOTER_H
const FORM_LIST_HEIGHT = FORM_FOOTER_Y - FORM_LIST_TOP

/** Same list top as line-status when picking (below 24+22 header). */
export const ROUTE_PLANNER_LIST_TOP = FORM_LIST_TOP

function truncate(s: string, max: number): string {
  return s.length > max ? s.slice(0, max - 1) + '…' : s
}

function formRowLabel(
  prefix: string,
  value: string,
  choiceCount: number
): string {
  if (value)
    return `${prefix}${truncate(value, MAX_ROW_CHARS)} ▼`
  return `${prefix}Choose · ${choiceCount} stations ▼`
}

function getRoutePlannerPickStations(
  storage: Storage,
  phase: RoutePlannerPhase,
  fromStation: string,
  stationPool: string[]
): string[] {
  const all = storage.getAllStations(stationPool)
  if (phase === 'pickTo') return all.filter(s => s !== fromStation)
  return all
}

export async function renderRoutePlanner(
  bridge: EvenAppBridge,
  storage: Storage,
  tfl: TflService,
  phase: RoutePlannerPhase,
  fromStation: string,
  toStation: string,
  selectedIdx: number
): Promise<{ windowStart: number }> {
  const stationPool = await tfl.getAllPickerStations()

  const titleText = new TextContainerProperty({
    xPosition: 0,
    yPosition: 0,
    width: 576,
    height: HEADER_TITLE_H,
    borderWidth: 0,
    borderColor: 5,
    paddingLength: 0,
    containerID: 1,
    containerName: 'rp-hdr-title',
    content: 'Plan Route',
    isEventCapture: 0,
  })

  if (phase === 'form') {
    const allStations = storage.getAllStations(stationPool)
    const nFrom = allStations.length
    const nTo = fromStation
      ? allStations.filter(s => s !== fromStation).length
      : nFrom

    const subText = new TextContainerProperty({
      xPosition: 0,
      yPosition: HEADER_SUB_Y,
      width: 576,
      height: HEADER_SUB_H,
      borderWidth: 0,
      borderColor: 5,
      paddingLength: 0,
      containerID: 4,
      containerName: 'rp-hdr-sub',
      content: 'Quickest route · ● opens station list',
      isEventCapture: 0,
    })

    const formLabels = [
      truncate(formRowLabel('From: ', fromStation, nFrom), MAX_LIST_CHARS),
      truncate(formRowLabel('To: ', toStation, nTo), MAX_LIST_CHARS),
    ]

    const formList = new ListContainerProperty({
      xPosition: 0,
      yPosition: FORM_LIST_TOP,
      width: 576,
      height: FORM_LIST_HEIGHT,
      borderWidth: 0,
      borderColor: 5,
      paddingLength: 4,
      containerID: 2,
      containerName: 'rp-form-list',
      itemContainer: new ListItemContainerProperty({
        itemCount: 2,
        itemName: formLabels,
      }),
      isEventCapture: 1,
    })

    const footer = new TextContainerProperty({
      xPosition: 0,
      yPosition: FORM_FOOTER_Y,
      width: 576,
      height: FORM_FOOTER_H,
      borderWidth: 0,
      borderColor: 5,
      paddingLength: 0,
      containerID: 7,
      containerName: 'rp-footer',
      content: 'DblPress: Menu',
      isEventCapture: 0,
    })

    await bridge.rebuildPageContainer(
      new RebuildPageContainer({
        containerTotalNum: 4,
        textObject: [titleText, subText, footer],
        listObject: [formList],
      })
    )
    return { windowStart: 0 }
  }

  const subLine =
    phase === 'pickFrom' ? 'Pick starting station' : 'Pick destination'

  const subText = new TextContainerProperty({
    xPosition: 0,
    yPosition: HEADER_SUB_Y,
    width: 576,
    height: HEADER_SUB_H,
    borderWidth: 0,
    borderColor: 5,
    paddingLength: 0,
    containerID: 4,
    containerName: 'rp-hdr-sub',
    content: subLine,
    isEventCapture: 0,
  })

  const stations = getRoutePlannerPickStations(
    storage,
    phase,
    fromStation,
    stationPool
  )
  const favs = storage.getFavouriteStations()
  const listItems = stations.map(s => {
    const isFav = favs.includes(s)
    const prefix = isFav ? '★ ' : '  '
    return truncate(prefix + s, MAX_LIST_CHARS)
  })

  const windowSize = 20
  const windowStart = Math.max(
    0,
    Math.min(selectedIdx - 2, Math.max(0, stations.length - windowSize))
  )
  let windowItems =
    listItems.length === 0
      ? ['No stations in list']
      : listItems.slice(windowStart, windowStart + windowSize)
  if (listItems.length > 0 && windowItems.length === 0) {
    windowItems = listItems.slice(0, Math.min(windowSize, listItems.length))
  }

  const list = new ListContainerProperty({
    xPosition: 0,
    yPosition: ROUTE_PLANNER_LIST_TOP,
    width: 576,
    height: 288 - ROUTE_PLANNER_LIST_TOP,
    borderWidth: 0,
    borderColor: 5,
    paddingLength: 4,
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
      containerTotalNum: 3,
      textObject: [titleText, subText],
      listObject: [list],
    })
  )

  return { windowStart }
}
