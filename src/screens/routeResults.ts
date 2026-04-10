import { EvenAppBridge, RebuildPageContainer, TextContainerProperty } from '@evenrealities/even_hub_sdk'
import type { Journey, JourneyLeg } from '../tfl'
import { TflService } from '../tfl'

// ─── Route Results screen ─────────────────────────────────────────────────────

const MODE_LABEL: Record<string, string> = {
  tube: 'Tube',
  walking: 'Walk',
  bus: 'Bus',
  'elizabeth-line': 'Elizabeth',
  dlr: 'DLR',
  overground: 'Overground',
  'national-rail': 'National Rail',
}

const LINE_WIDTH = 32
const SEP = '─'.repeat(28)

function modeLabelLine(mode: string): string {
  return MODE_LABEL[mode.toLowerCase()] ?? mode
}

/** Strip stop suffixes; truncate without a trailing "." (avoids "St.."). */
function shortStop(name: string, max: number): string {
  const s = name
    .replace(/ Underground Station| DLR Station| Rail Station/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (s.length <= max) return s
  return s.slice(0, max - 1).trimEnd() + '…'
}

function wrapLines(text: string, width: number): string[] {
  const words = text.split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let cur = ''
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w
    if (next.length <= width) cur = next
    else {
      if (cur) lines.push(cur)
      cur = w.length > width ? w.slice(0, width - 1) + '…' : w
    }
  }
  if (cur) lines.push(cur)
  return lines.length ? lines : ['']
}

/** When TfL omits instruction text, build a readable line summary. */
function legFallbackLine(leg: JourneyLeg): string {
  const mode = modeLabelLine(leg.mode)
  if (leg.lineName?.trim()) {
    const line = leg.lineName.trim().replace(/\s+line$/i, '')
    const dest = shortStop(leg.arrivalPoint, 22)
    return `${line} line → ${dest}  (${leg.duration}m)`
  }
  const from = shortStop(leg.departurePoint, 12)
  const to = shortStop(leg.arrivalPoint, 12)
  return `${mode}  ${from} → ${to}  (${leg.duration}m)`
}

function formatLegBlock(leg: JourneyLeg, index: number, total: number): string {
  const raw = leg.instruction?.trim() || legFallbackLine(leg)
  const prefix = total > 1 ? `${index + 1}/${total} ` : ''
  return wrapLines(prefix + raw, LINE_WIDTH).join('\n')
}

function buildJourneyBody(best: Journey): string {
  const legs = best.legs.slice(0, 4)
  if (legs.length === 0) return 'No step details.'

  return legs
    .map((leg, i) => formatLegBlock(leg, i, legs.length))
    .join('\n')
}

export async function renderRouteResults(
  bridge: EvenAppBridge,
  tfl: TflService,
  from: string,
  to: string,
  mode: 'quickest' | 'fewest'
): Promise<void> {
  const fromDisp = shortStop(from, 20)
  const toDisp = shortStop(to, 20)

  let content: string

  try {
    const journeys = await tfl.planJourney(from, to, mode)

    if (!journeys.length) {
      content =
        `${fromDisp} → ${toDisp}\n` +
        `${SEP}\n` +
        'No journeys found.\n' +
        'Try other stations.\n' +
        `${SEP}\n` +
        'Press: Menu  DblPress: Plan route'
    } else {
      const best = journeys[0]
      const modeLabel = mode === 'quickest' ? 'Quickest' : 'Fewest stops'
      const journeyBody = buildJourneyBody(best)

      const altLines = journeys.slice(1, 3).map((j, i) => `Alt ${i + 2}: ${j.duration}m`)

      content = [
        `${fromDisp} → ${toDisp}`,
        `${modeLabel}  Dep ${best.departureTime}   ${best.duration}m   Arr ${best.arrivalTime}`,
        SEP,
        'TAKE:',
        journeyBody,
        SEP,
        altLines.join('   '),
        'Press: Menu  DblPress: Plan route',
      ].join('\n')
    }
  } catch {
    content =
      `${fromDisp} → ${toDisp}\n\n` +
      'Could not plan route.\n' +
      'Check connection.\n\n' +
      'Press: Menu  DblPress: Plan route'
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
