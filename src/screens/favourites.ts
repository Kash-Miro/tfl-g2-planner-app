import { EvenAppBridge, RebuildPageContainer, TextContainerProperty } from '@evenrealities/even_hub_sdk'
import { TflService, severityLabel, LINE_SHORT, isGoodService } from '../tfl'
import { Storage } from '../storage'

// ─── Favourites: TfL Service Update layout + disruptions only ─────────────────

const DIV = '─'.repeat(26)

function shortLineName(s: { id: string; name: string }): string {
  const short = LINE_SHORT[s.id]
  if (short) return short.length > 11 ? short.slice(0, 10) : short
  return s.name.length > 11 ? s.name.slice(0, 10) : s.name
}

export async function renderFavourites(
  bridge: EvenAppBridge,
  tfl: TflService,
  storage: Storage
): Promise<void> {
  let content: string

  try {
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

    const lineStatuses =
      settings.watchedLines.length > 0
        ? await tfl.getStatusForLines(settings.watchedLines)
        : []

    let linesBlock: string
    if (!settings.watchedLines.length) {
      linesBlock = 'No watched lines yet.\nAdd some in Settings.'
    } else {
      const disrupted = lineStatuses.filter(s => !isGoodService(s))
      if (disrupted.length === 0) {
        linesBlock = 'All clear — your watched lines\nare running normally.'
      } else {
        linesBlock = disrupted
          .map(s => {
            const name = shortLineName(s)
            return `${name.padEnd(12)} ${severityLabel(s.statusSeverity)}`
          })
          .join('\n')
      }
    }

    const favStations = settings.favouriteStations.slice(0, 5)
    const stationsBlock =
      favStations.length > 0
        ? favStations.map(s => `• ${s}`).join('\n')
        : 'No favourites — add in Settings'

    content =
      `TfL Service Update\n` +
      `${timeStr}  ${dateStr}\n` +
      `${DIV}\n` +
      `MY LINES\n` +
      `${linesBlock}\n` +
      `${DIV}\n` +
      `STATIONS\n` +
      `${stationsBlock}\n` +
      `${DIV}\n` +
      `Press:Route  DblPress:Menu`
  } catch {
    content =
      `TfL Service Update\n\n` +
      `Could not load.\n` +
      `Check connection.\n\n` +
      `DblPress:Menu`
  }

  const container = new TextContainerProperty({
    xPosition: 0,
    yPosition: 0,
    width: 576,
    height: 288,
    borderWidth: 0,
    borderColor: 5,
    paddingLength: 6,
    containerID: 1,
    containerName: 'favs',
    content,
    isEventCapture: 1,
  })

  await bridge.rebuildPageContainer(
    new RebuildPageContainer({
      containerTotalNum: 1,
      textObject: [container],
    })
  )
}
