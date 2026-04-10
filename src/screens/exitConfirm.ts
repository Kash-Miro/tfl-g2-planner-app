import {
  EvenAppBridge,
  ListContainerProperty,
  ListItemContainerProperty,
  RebuildPageContainer,
  TextContainerProperty,
} from '@evenrealities/even_hub_sdk'

// ─── Exit confirmation (Yes / No) ─────────────────────────────────────────────

const LABELS = ['Yes — exit app', 'No — stay']

export async function renderExitConfirm(
  bridge: EvenAppBridge,
  selectedIdx: number
): Promise<{ windowStart: number }> {
  const header = new TextContainerProperty({
    xPosition: 0,
    yPosition: 0,
    width: 576,
    height: 56,
    borderWidth: 1,
    borderColor: 8,
    paddingLength: 6,
    containerID: 1,
    containerName: 'exit-hdr',
    content: 'Exit TfL?\nTap once to choose',
    isEventCapture: 0,
  })

  const windowSize = 20
  const windowStart = Math.max(
    0,
    Math.min(selectedIdx, LABELS.length - windowSize)
  )
  const windowItems = LABELS.slice(windowStart, windowStart + windowSize)

  const list = new ListContainerProperty({
    xPosition: 0,
    yPosition: 56,
    width: 576,
    height: 232,
    borderWidth: 0,
    borderColor: 5,
    paddingLength: 4,
    containerID: 2,
    containerName: 'exit-list',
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

  return { windowStart }
}
