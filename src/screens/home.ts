import { EvenAppBridge, TextContainerProperty } from '@evenrealities/even_hub_sdk'
import { TflService, severityLabel, LINE_SHORT } from '../tfl'
import { Storage } from '../storage'

// ─── Home screen: all tube line statuses ──────────────────────────────────────

let booted = false

export async function renderHome(
  bridge: EvenAppBridge,
  tfl: TflService,
  storage: Storage
): Promise<void> {
  let statusText: string

  try {
    const statuses = await tfl.getLineStatuses()
    const settings = storage.getSettings()
    const now = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })

    const watched = statuses.filter(s => settings.watchedLines.includes(s.id))
    const rest = statuses.filter(s => !settings.watchedLines.includes(s.id))
    const ordered = [...watched, ...rest]

    const lines = ordered.map(s => {
      const name = LINE_SHORT[s.id] ?? s.name.slice(0, 8)
      const label = severityLabel(s.statusSeverity)
      return `${name.padEnd(9, ' ')}${label}`
    })

    statusText =
      `TfL Status  ${now}\n` +
      '─'.repeat(26) + '\n' +
      lines.join('\n') + '\n' +
      '─'.repeat(26) + '\n' +
      'Press:Favs  DblPress:Settings'
  } catch {
    statusText =
      'TfL Status\n\n' +
      'Could not load.\n' +
      'Check your internet\nconnection.\n\n' +
      'Press:Favs  DblPress:Settings'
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
    containerName: 'home',
    content: statusText,
    isEventCapture: 1,
  })

  if (!booted) {
    await bridge.createStartUpPageContainer(1, [container])
    booted = true
  } else {
    await bridge.rebuildPageContainer(1, [container])
  }
}

export function resetBootFlag() {
  booted = false
}
