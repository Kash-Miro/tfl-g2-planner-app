import {
  EvenAppBridge,
  ListContainerProperty,
  ListItemContainerProperty,
  RebuildPageContainer,
  TextContainerProperty,
} from '@evenrealities/even_hub_sdk'
import {
  LineStatus,
  TflService,
  isGoodService,
  severityLabel,
  LINE_SHORT,
} from '../tfl'
import { Storage } from '../storage'

// ─── Full network status: all Tube / Elizabeth / DLR / Overground lines ──────

const LIST_MAX = 64

function trunc(s: string): string {
  return s.length > LIST_MAX ? s.slice(0, LIST_MAX - 1) + '…' : s
}

export type LineStatusScreenResult = {
  isError: boolean
  windowStart: number
  orderedLines: LineStatus[]
}

export async function renderLineStatusScreen(
  bridge: EvenAppBridge,
  tfl: TflService,
  storage: Storage,
  selectedIdx: number
): Promise<LineStatusScreenResult> {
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

    const listLabels: string[] = []
    for (const s of ordered) {
      const name = LINE_SHORT[s.id] ?? s.name.slice(0, 8)
      const label = severityLabel(s.statusSeverity)
      const mark = isGoodService(s) ? ' ' : '*'
      const row = `${mark}${name.padEnd(9, ' ')}${label}`
      listLabels.push(trunc(row))
    }

    const headerHeight = 64
    const header = new TextContainerProperty({
      xPosition: 0,
      yPosition: 0,
      width: 576,
      height: headerHeight,
      borderWidth: 1,
      borderColor: 8,
      paddingLength: 6,
      containerID: 1,
      containerName: 'lines-hdr',
      content:
        `TfL Service Update\n${timeStr}  ${dateStr}\n` +
        `● Line detail  Dbl:Menu  Set`,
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
      containerName: 'lines-list',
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

    return { isError: false, windowStart, orderedLines: ordered }
  } catch {
    const content =
      'Line status\n\n' +
      'Could not load.\n' +
      'Check connection.\n\n' +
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
      containerName: 'lines-err',
      content,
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
