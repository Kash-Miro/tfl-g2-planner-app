import {
  CreateStartUpPageContainer,
  EvenAppBridge,
  ImageContainerProperty,
  ListContainerProperty,
  ListItemContainerProperty,
  RebuildPageContainer,
  TextContainerProperty,
} from '@evenrealities/even_hub_sdk'
import {
  MENU_ROUNDEL_CONTAINER_ID,
  MENU_ROUNDEL_NAME,
  MENU_ROUNDEL_SIZE,
  pushMenuRoundelBitmap,
} from '../menuRoundel'

// ─── Main menu (hub): Favourites · Line Status · Plan Route ───────────────────

export const MENU_LABELS = [
  'Favourites',
  'Line Status',
  'Plan Route',
  'Settings',
] as const

const LIST_MAX = 64
let booted = false

function trunc(s: string): string {
  return s.length > LIST_MAX ? s.slice(0, LIST_MAX - 1) + '…' : s
}

const HEADER_TOP = 56

export async function renderMenu(
  bridge: EvenAppBridge,
  selectedIdx: number
): Promise<{ windowStart: number }> {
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

  const leftGutter = 6 + MENU_ROUNDEL_SIZE + 4

  const roundel = new ImageContainerProperty({
    xPosition: 6,
    yPosition: 10,
    width: MENU_ROUNDEL_SIZE,
    height: MENU_ROUNDEL_SIZE,
    containerID: MENU_ROUNDEL_CONTAINER_ID,
    containerName: MENU_ROUNDEL_NAME,
  })

  const titleText = new TextContainerProperty({
    xPosition: leftGutter,
    yPosition: 4,
    width: 576 - leftGutter,
    height: 26,
    borderWidth: 0,
    borderColor: 5,
    paddingLength: 2,
    containerID: 1,
    containerName: 'menu-title',
    content: 'TfL Service Update',
    isEventCapture: 0,
  })

  const dateText = new TextContainerProperty({
    xPosition: leftGutter,
    yPosition: 30,
    width: 576 - leftGutter,
    height: 22,
    borderWidth: 0,
    borderColor: 5,
    paddingLength: 0,
    containerID: 4,
    containerName: 'menu-datetime',
    content: `${timeStr}  ${dateStr}`,
    isEventCapture: 0,
  })

  const labels = [...MENU_LABELS].map(s => trunc(s))
  const windowSize = 20
  const windowStart = Math.max(
    0,
    Math.min(selectedIdx, labels.length - windowSize)
  )
  const windowItems = labels.slice(windowStart, windowStart + windowSize)

  const list = new ListContainerProperty({
    xPosition: 0,
    yPosition: HEADER_TOP,
    width: 576,
    height: 288 - HEADER_TOP,
    borderWidth: 0,
    borderColor: 5,
    paddingLength: 4,
    containerID: 2,
    containerName: 'menu-list',
    itemContainer: new ListItemContainerProperty({
      itemCount: windowItems.length,
      itemName: windowItems,
    }),
    isEventCapture: 1,
  })

  const body = {
    containerTotalNum: 4,
    imageObject: [roundel],
    textObject: [titleText, dateText],
    listObject: [list],
  }

  if (!booted) {
    await bridge.createStartUpPageContainer(new CreateStartUpPageContainer(body))
    booted = true
  } else {
    await bridge.rebuildPageContainer(new RebuildPageContainer(body))
  }

  await pushMenuRoundelBitmap(bridge)

  return { windowStart }
}
