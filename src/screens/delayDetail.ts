import { EvenAppBridge, RebuildPageContainer, TextContainerProperty } from '@evenrealities/even_hub_sdk'
import { LineStatus, LINE_SHORT, severityLabel } from '../tfl'

const MAX_DETAIL_CHARS = 720
const WRAP_WIDTH = 34

function softWrap(s: string, lineLen: number): string {
  const words = s.split(/\s+/)
  const lines: string[] = []
  let cur = ''
  for (const w of words) {
    if (!w) continue
    const next = cur ? `${cur} ${w}` : w
    if (next.length <= lineLen) cur = next
    else {
      if (cur) lines.push(cur)
      cur = w.length > lineLen ? w.slice(0, lineLen) : w
    }
  }
  if (cur) lines.push(cur)
  return lines.join('\n')
}

function truncateBody(text: string): string {
  if (text.length <= MAX_DETAIL_CHARS) return text
  return text.slice(0, MAX_DETAIL_CHARS - 3) + '...'
}

export async function renderDelayDetail(
  bridge: EvenAppBridge,
  line: LineStatus,
  showFullDisruptionReason: boolean
): Promise<void> {
  const short = LINE_SHORT[line.id] ?? line.name.slice(0, 10)
  const summary = line.statusDescription?.trim() || severityLabel(line.statusSeverity)

  let detail: string
  if (showFullDisruptionReason) {
    let body = line.reason?.trim() ?? ''
    if (!body) {
      body =
        line.statusSeverity >= 10
          ? 'Good service — there is no disruption message for this line.'
          : `TfL reports "${line.statusDescription}" but did not include extra wording.`
    }
    detail = truncateBody(softWrap(body, WRAP_WIDTH))
  } else {
    detail = softWrap(
      line.statusSeverity >= 10
        ? 'Good service.'
        : (line.statusDescription?.trim() || severityLabel(line.statusSeverity)),
      WRAP_WIDTH
    )
  }

  const content =
    `${short} / ${line.name}\n` +
    `${summary}\n` +
    '─'.repeat(28) + '\n' +
    detail + '\n' +
    '─'.repeat(28) + '\n' +
    'Press:Line status  DblPress:Line status'

  const container = new TextContainerProperty({
    xPosition: 0,
    yPosition: 0,
    width: 576,
    height: 288,
    borderWidth: 0,
    borderColor: 5,
    paddingLength: 6,
    containerID: 1,
    containerName: 'delay-detail',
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
