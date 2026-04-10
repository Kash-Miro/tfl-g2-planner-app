import {
  EvenAppBridge,
  ListContainerProperty,
  ListItemContainerProperty,
  RebuildPageContainer,
  TextContainerProperty,
} from '@evenrealities/even_hub_sdk'
import { LineStatus, TflService, severityLabel, LINE_SHORT } from '../tfl'
import { Storage } from '../storage'

// ─── Home: line list + hub-style two-line header (24 / 22 px rows) ─────────────

const HOME_LIST_MAX = 64
const ALL_LINES_LABEL = 'All Lines'

const HEADER_TITLE_H = 24
const HEADER_DATE_H = 22
/** Date row starts exactly under the 24px title (no vertical gap, no overlap). */
const HEADER_DATE_Y = HEADER_TITLE_H
/** List starts flush below the 22px date row. */
const LIST_TOP = HEADER_DATE_Y + HEADER_DATE_H
const CONTAINER_TOTAL = 3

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

    const listLabels: string[] = [ALL_LINES_LABEL]
    for (const s of ordered) {
      const name = LINE_SHORT[s.id] ?? s.name.slice(0, 8)
      const label = severityLabel(s.statusSeverity)
      const starred = settings.watchedLines.includes(s.id)
      const star = starred ? '★' : '☆'
      const row = `${star} ${name.padEnd(8, ' ')}${label}`
      listLabels.push(truncateRow(row))
    }

    const titleText = new TextContainerProperty({
      xPosition: 0,
      yPosition: 0,
      width: 576,
      height: HEADER_TITLE_H,
      borderWidth: 0,
      borderColor: 5,
      paddingLength: 0,
      containerID: 1,
      containerName: 'home-hdr-title',
      content: 'TfL Line Status',
      isEventCapture: 0,
    })

    const dateText = new TextContainerProperty({
      xPosition: 0,
      yPosition: HEADER_DATE_Y,
      width: 576,
      height: HEADER_DATE_H,
      borderWidth: 0,
      borderColor: 5,
      paddingLength: 0,
      containerID: 4,
      containerName: 'home-hdr-date',
      content: `${timeStr}  ${dateStr}`,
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
      yPosition: LIST_TOP,
      width: 576,
      height: 288 - LIST_TOP,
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

    await bridge.rebuildPageContainer(
      new RebuildPageContainer({
        containerTotalNum: CONTAINER_TOTAL,
        textObject: [titleText, dateText],
        listObject: [list],
      })
    )

    return { isError: false, windowStart, orderedLines: ordered }
  } catch {
    const statusText =
      'TfL Status\n\n' +
      'Could not load.\n' +
      'Check your internet\nconnection.\n\n' +
      'Press:Retry  DblPress:Menu'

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

    await bridge.rebuildPageContainer(
      new RebuildPageContainer({
        containerTotalNum: 1,
        textObject: [container],
      })
    )

    return { isError: true, windowStart: 0, orderedLines: [] }
  }
}
