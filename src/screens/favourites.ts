import { EvenAppBridge, RebuildPageContainer, TextContainerProperty } from '@evenrealities/even_hub_sdk'
import { TflService, severityLabel } from '../tfl'
import { Storage } from '../storage'

// ─── Favourites screen ────────────────────────────────────────────────────────

export async function renderFavourites(
  bridge: EvenAppBridge,
  tfl: TflService,
  storage: Storage
): Promise<void> {
  let content: string

  try {
    const settings = storage.getSettings()
    const now = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })

    const lineStatuses = settings.watchedLines.length > 0
      ? await tfl.getStatusForLines(settings.watchedLines)
      : []

    const lineRows = lineStatuses.map(s => {
      const name = s.name.length > 12 ? s.name.slice(0, 12) : s.name
      return `${name.padEnd(13)}${severityLabel(s.statusSeverity)}`
    })

    const favStations = settings.favouriteStations.slice(0, 5)

    content =
      `My Lines & Stations  ${now}\n` +
      '─'.repeat(26) + '\n' +
      (lineRows.length ? lineRows.join('\n') : 'No watched lines set') + '\n' +
      '─'.repeat(26) + '\n' +
      'Fav Stations:\n' +
      favStations.map(s => `* ${s}`).join('\n') + '\n' +
      '─'.repeat(26) + '\n' +
      'Press:Route  DblPress:Home'
  } catch {
    content =
      'My Lines\n\n' +
      'Failed to load.\n\n' +
      'DblPress:Home'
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
