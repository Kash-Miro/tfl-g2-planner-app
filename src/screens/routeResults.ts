import { EvenAppBridge, RebuildPageContainer, TextContainerProperty } from '@evenrealities/even_hub_sdk'
import { TflService } from '../tfl'

// ─── Route Results screen ─────────────────────────────────────────────────────

const MODE_LABEL: Record<string, string> = {
  tube: '[T]',
  walking: '[W]',
  bus: '[B]',
  'elizabeth-line': '[E]',
  dlr: '[D]',
  overground: '[O]',
  'national-rail': '[R]',
}

function modeIcon(mode: string): string {
  return MODE_LABEL[mode.toLowerCase()] ?? '[?]'
}

export async function renderRouteResults(
  bridge: EvenAppBridge,
  tfl: TflService,
  from: string,
  to: string,
  mode: 'quickest' | 'fewest'
): Promise<void> {
  const fromShort = from.length > 18 ? from.slice(0, 17) + '.' : from
  const toShort = to.length > 18 ? to.slice(0, 17) + '.' : to

  let content: string

  try {
    const journeys = await tfl.planJourney(from, to, mode)

    if (!journeys.length) {
      content =
        `${fromShort}\n-> ${toShort}\n` +
        '─'.repeat(26) + '\n' +
        'No journeys found.\n' +
        'Try different stations.\n' +
        '─'.repeat(26) + '\n' +
        'DblPress:toggle mode  Back'
    } else {
      const best = journeys[0]
      const modeLabel = mode === 'quickest' ? 'Quickest' : 'Fewest stops'

      const legLines = best.legs.slice(0, 5).map((leg, i) => {
        const icon = modeIcon(leg.mode)
        const place = leg.departurePoint
          .replace(/ Underground Station| DLR Station/g, '')
          .slice(0, 16)
        const line = leg.lineName ? ` ${leg.lineName.slice(0, 6)}` : ''
        return `${i + 1}. ${icon}${line} ${place} ${leg.duration}m`
      })

      const altLines = journeys.slice(1, 3).map((j, i) =>
        `Alt${i + 2}: ${j.duration}m`
      )

      content =
        `${fromShort}\n-> ${toShort}\n` +
        `${modeLabel} | Dep:${best.departureTime}\n` +
        `Total: ${best.duration}min  Arr:${best.arrivalTime}\n` +
        '─'.repeat(26) + '\n' +
        legLines.join('\n') + '\n' +
        '─'.repeat(26) + '\n' +
        altLines.join('  ') + '\n' +
        'DblPress:toggle  Back'
    }
  } catch {
    content =
      `${fromShort} -> ${toShort}\n\n` +
      'Failed to plan route.\n' +
      'Check connection.\n\n' +
      'DblPress:Back'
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
    containerName: 'route-res',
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
