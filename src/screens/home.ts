import {
  CreateStartUpPageContainer,
  EvenAppBridge,
  ListContainerProperty,
  ListItemContainerProperty,
  RebuildPageContainer,
  TextContainerProperty,
} from '@evenrealities/even_hub_sdk'
import { LineStatus, TflService, severityLabel, LINE_SHORT } from '../tfl'
import { Storage } from '../storage'

// ─── Home screen: scrollable line list + delay detail on select ───────────────

const HOME_LIST_MAX = 64
const FAV_ROW = '★ Favourites'

let booted = false

function truncateRow(s: string): string {
  return s.length > HOME_LIST_MAX ? s.slice(0, HOME_LIST_MAX - 1) + '…' : s
}

export type HomeRenderResult = {
  isError: boolean
  windowStart: number
  orderedLines: LineStatus[]
}

export async function renderHome(
  bridge: EvenAppBridge,
  tfl: TflService,
  storage: Storage,
  selectedIdx: number
): Promise<HomeRenderResult> {
  try {
    const statuses = await tfl.getLineStatuses()
    const settings = storage.getSettings()
    const clock = new Date()
    const timeStr = clock.toLocaleTimeString('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
    })
    const dateStr = clock.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    })

    const watched = statuses.filter(s => settings.watchedLines.includes(s.id))
    const rest = statuses.filter(s => !settings.watchedLines.includes(s.id))
    const ordered: LineStatus[] = [...watched, ...rest]

    const listLabels: string[] = [FAV_ROW]
    for (const s of ordered) {
      const name = LINE_SHORT[s.id] ?? s.name.slice(0, 8)
      const label = severityLabel(s.statusSeverity)
      const hasDetail = s.statusSeverity < 10 || !!(s.reason && s.reason.length > 0)
      const mark = hasDetail ? '*' : ' '
      const row = `${mark}${name.padEnd(9, ' ')}${label}`
      listLabels.push(truncateRow(row))
    }

    const headerHeight = 56

    const header = new TextContainerProperty({
      xPosition: 0,
      yPosition: 0,
      width: 576,
      height: headerHeight,
      borderWidth: 1,
      borderColor: 8,
      paddingLength: 6,
      containerID: 1,
      containerName: 'home-hdr',
      content: `TfL ${timeStr} & ${dateStr}\nLine Status`,
      isEventCapture: 0,
    })

    const windowSize = 20
    const windowStart = Math.max(
      0,
      Math.min(selectedIdx, listLabels.length - windowSize)
    )
    const windowItems = listLabels.slice(windowStart, windowStart + windowSize)

    const list = new ListContainerProperty({
      xPosition: 0,
      yPosition: headerHeight,
      width: 576,
      height: 288 - headerHeight,
      borderWidth: 0,
      borderColor: 5,
      paddingLength: 4,
      containerID: 2,
      containerName: 'home-list',
      itemContainer: new ListItemContainerProperty({
        itemCount: windowItems.length,
        itemName: windowItems,
      }),
      isEventCapture: 1,
    })

    const body = {
      containerTotalNum: 2,
      textObject: [header],
      listObject: [list],
    }

    if (!booted) {
      await bridge.createStartUpPageContainer(new CreateStartUpPageContainer(body))
      booted = true
    } else {
      await bridge.rebuildPageContainer(new RebuildPageContainer(body))
    }

    return { isError: false, windowStart, orderedLines: ordered }
  } catch {
    const statusText =
      'TfL Status\n\n' +
      'Could not load.\n' +
      'Check your internet\nconnection.\n\n' +
      'Press:Favs  DblPress:Settings'

    const container = new TextContainerProperty({
      xPosition: 0,
      yPosition: 0,
      width: 576,
      height: 288,
      borderWidth: 0,
      borderColor: 5,
      paddingLength: 6,
      containerID: 1,
      containerName: 'home',
      content: statusText,
      isEventCapture: 1,
    })

    const body = {
      containerTotalNum: 1,
      textObject: [container],
    }

    if (!booted) {
      await bridge.createStartUpPageContainer(new CreateStartUpPageContainer(body))
      booted = true
    } else {
      await bridge.rebuildPageContainer(new RebuildPageContainer(body))
    }

    return { isError: true, windowStart: 0, orderedLines: [] }
  }
}

export function resetBootFlag() {
  booted = false
}
