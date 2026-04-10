import {
  evenHubEventFromJson,
  waitForEvenAppBridge,
  type EvenHubEvent,
} from '@evenrealities/even_hub_sdk'
import { LineStatus, TflService } from './tfl'
import { Storage } from './storage'
import { renderMenu } from './screens/menu'
import { renderLineStatusScreen } from './screens/lineStatus'
import { renderExitConfirm } from './screens/exitConfirm'
import { renderDelayDetail } from './screens/delayDetail'
import { renderFavourites } from './screens/favourites'
import { applySettingsListSelection, renderSettings } from './screens/settings'
import { renderRoutePicker } from './screens/routePicker'
import { renderRouteResults } from './screens/routeResults'
import {
  classifyListGesture,
  classifySysTap,
  classifyTextGesture,
  listRowContainerId,
  listSelectedIndex,
  textContainerId,
  textIsClick,
  textIsDoubleClick,
} from './evenInput'

type Screen =
  | 'menu'
  | 'lineStatus'
  | 'exitConfirm'
  | 'delayDetail'
  | 'favourites'
  | 'settings'
  | 'routeFrom'
  | 'routeTo'
  | 'routeResults'

function mergeEvenHubEvent(incoming: EvenHubEvent): EvenHubEvent {
  try {
    const parsed = evenHubEventFromJson(incoming as Record<string, unknown>)
    return {
      listEvent: incoming.listEvent ?? parsed.listEvent,
      textEvent: incoming.textEvent ?? parsed.textEvent,
      sysEvent: incoming.sysEvent ?? parsed.sysEvent,
      audioEvent: incoming.audioEvent ?? parsed.audioEvent,
      jsonData: incoming.jsonData ?? parsed.jsonData,
    }
  } catch {
    return incoming
  }
}

function extractTextPayload(event: EvenHubEvent): unknown {
  if (event.textEvent) return event.textEvent
  const jd = event.jsonData
  if (jd && typeof jd === 'object') {
    const o = jd as Record<string, unknown>
    const nested = o.textEvent
    if (nested && typeof nested === 'object') return nested
    const hasListIndex =
      'currentSelectItemIndex' in o ||
      'CurrentSelect_ItemIndex' in o ||
      (typeof o.currentSelectItemIndex === 'number' &&
        !Number.isNaN(o.currentSelectItemIndex)) ||
      (typeof o.CurrentSelect_ItemIndex === 'number' &&
        !Number.isNaN(o.CurrentSelect_ItemIndex as number))
    if (hasListIndex) return undefined
    if (
      'eventType' in o ||
      'Event_Type' in o ||
      'containerID' in o ||
      'Container_ID' in o ||
      'containerName' in o ||
      'Container_Name' in o
    ) {
      return o
    }
  }
  return undefined
}

function extractSysPayload(event: EvenHubEvent): unknown {
  if (event.sysEvent) return event.sysEvent
  const jd = event.jsonData
  if (jd && typeof jd === 'object') {
    const o = jd as Record<string, unknown>
    const nested = o.sysEvent
    if (nested && typeof nested === 'object') return nested
  }
  return undefined
}

function extractListPayload(event: EvenHubEvent): unknown {
  if (event.listEvent) return event.listEvent
  const jd = event.jsonData
  if (jd && typeof jd === 'object') {
    const o = jd as Record<string, unknown>
    if (o.listEvent) return o.listEvent
    const hasListIndex =
      'CurrentSelect_ItemIndex' in o ||
      'currentSelectItemIndex' in o ||
      typeof o.currentSelectItemIndex === 'number' ||
      typeof o.CurrentSelect_ItemIndex === 'number'
    if (
      hasListIndex &&
      ('Container_ID' in o || 'containerID' in o)
    ) {
      return o
    }
  }
  return undefined
}

async function init() {
  const bridge = await waitForEvenAppBridge()
  const storage = new Storage(bridge)
  await storage.load()
  const tfl = new TflService()

  let screen: Screen = 'menu'
  let menuSel = 0
  let lastMenuWindow = 0

  let lineStatusSel = 0
  let lastLineStatusWindow = 0
  let lineStatusOrderedLines: LineStatus[] = []
  let lineStatusIsError = false

  let exitConfirmSel = 0
  let lastExitWindow = 0

  /** Delay detail: navigation depends on where we opened from */
  let delayDetailOnSingle: () => Promise<void> = async () => {
    await enterMenu()
  }
  let delayDetailOnDouble: () => Promise<void> = async () => {
    await enterMenu()
  }

  let settingsSel = 0
  let routeFromSel = 0
  let routeToSel = 0
  let fromStation = ''
  let toStation = ''
  let routeMode: 'quickest' | 'fewest' = 'quickest'

  let lastSettingsWindow = 0
  let lastRouteWindow = 0

  let refreshTimer: ReturnType<typeof setInterval> | null = null

  function clearRefresh() {
    if (refreshTimer) {
      clearInterval(refreshTimer)
      refreshTimer = null
    }
  }

  async function enterMenu() {
    clearRefresh()
    screen = 'menu'
    lastMenuWindow = (await renderMenu(bridge, menuSel)).windowStart
  }

  async function applyLineStatusRender() {
    const r = await renderLineStatusScreen(bridge, tfl, storage, lineStatusSel)
    lineStatusIsError = r.isError
    lastLineStatusWindow = r.windowStart
    lineStatusOrderedLines = r.orderedLines
  }

  function scheduleLineStatusRefresh() {
    clearRefresh()
    const mins = storage.getSettings().refreshMinutes
    refreshTimer = setInterval(() => {
      if (screen !== 'lineStatus' || lineStatusIsError) return
      void (async () => {
        await applyLineStatusRender()
      })()
    }, Math.max(1, mins) * 60 * 1000)
  }

  async function enterLineStatus() {
    clearRefresh()
    screen = 'lineStatus'
    await applyLineStatusRender()
    if (!lineStatusIsError) scheduleLineStatusRefresh()
  }

  async function enterExitConfirm() {
    clearRefresh()
    screen = 'exitConfirm'
    exitConfirmSel = 0
    lastExitWindow = (await renderExitConfirm(bridge, exitConfirmSel)).windowStart
  }

  async function enterDelayDetailFromLineStatus(line: LineStatus) {
    clearRefresh()
    screen = 'delayDetail'
    delayDetailOnSingle = async () => {
      await enterLineStatus()
    }
    delayDetailOnDouble = async () => {
      await enterMenu()
    }
    await renderDelayDetail(bridge, line, 'Press:All lines  DblPress:Menu')
  }

  async function enterFavourites() {
    clearRefresh()
    screen = 'favourites'
    await renderFavourites(bridge, tfl, storage)
  }

  async function enterSettings() {
    clearRefresh()
    screen = 'settings'
    settingsSel = 0
    lastSettingsWindow = (await renderSettings(bridge, storage, settingsSel)).windowStart
  }

  async function enterRouteFrom() {
    clearRefresh()
    screen = 'routeFrom'
    routeFromSel = 0
    fromStation = ''
    toStation = ''
    lastRouteWindow = (
      await renderRoutePicker(bridge, storage, 'from', routeFromSel)
    ).windowStart
  }

  async function enterRouteTo() {
    screen = 'routeTo'
    routeToSel = 0
    lastRouteWindow = (
      await renderRoutePicker(bridge, storage, 'to', routeToSel, fromStation)
    ).windowStart
  }

  async function enterRouteResults() {
    screen = 'routeResults'
    await renderRouteResults(bridge, tfl, fromStation, toStation, routeMode)
  }

  bridge.onEvenHubEvent(incoming => {
    void (async () => {
      try {
        const event = mergeEvenHubEvent(incoming)
        const textRaw = extractTextPayload(event)
        if (textRaw != null && typeof textRaw === 'object') {
          const id = textContainerId(textRaw)

          if (screen === 'lineStatus' && lineStatusIsError && (id === 1 || id === undefined)) {
            if (textIsDoubleClick(textRaw)) await enterMenu()
            else if (textIsClick(textRaw)) await enterLineStatus()
            return
          }

          if (screen === 'delayDetail') {
            const g = classifyTextGesture(textRaw, {
              treatForegroundEnterAsSingle: true,
            })
            if (g === 'double') {
              await delayDetailOnDouble()
              return
            }
            if (g === 'single') {
              await delayDetailOnSingle()
              return
            }
          }

          if (screen === 'favourites' && (id === 1 || id === undefined)) {
            const g = classifyTextGesture(textRaw, {
              treatForegroundEnterAsSingle: true,
            })
            if (g === 'double') await enterMenu()
            else if (g === 'single') await enterRouteFrom()
            return
          }

          if (screen === 'routeResults' && (id === 1 || id === undefined)) {
            const g = classifyTextGesture(textRaw, {
              treatForegroundEnterAsSingle: true,
            })
            if (g === 'double') {
              routeMode = routeMode === 'quickest' ? 'fewest' : 'quickest'
              await enterRouteResults()
            } else if (g === 'single') {
              await enterMenu()
            }
            return
          }
        }

        if (screen === 'delayDetail') {
          const sysRaw = extractSysPayload(event)
          if (sysRaw != null && typeof sysRaw === 'object') {
            const g = classifySysTap(sysRaw)
            if (g === 'double') {
              await delayDetailOnDouble()
              return
            }
            if (g === 'single') {
              await delayDetailOnSingle()
              return
            }
          }
        }

        const listRaw = extractListPayload(event)
        if (listRaw != null && typeof listRaw === 'object') {
          const cid = listRowContainerId(listRaw)
          if (cid !== undefined && cid !== 2) return

          const local = listSelectedIndex(listRaw)

          if (screen === 'menu') {
            const gesture = classifyListGesture(listRaw, {
              treatForegroundEnterAsConfirm: true,
            })
            if (gesture === 'double') {
              await enterExitConfirm()
              return
            }
            if (gesture !== 'confirm') return
            const globalIdx = lastMenuWindow + local
            menuSel = globalIdx
            if (globalIdx === 0) await enterFavourites()
            else if (globalIdx === 1) await enterLineStatus()
            else if (globalIdx === 2) await enterRouteFrom()
            return
          }

          if (screen === 'exitConfirm') {
            const gesture = classifyListGesture(listRaw, {
              treatForegroundEnterAsConfirm: true,
            })
            if (gesture === 'double') {
              await enterMenu()
              return
            }
            if (gesture !== 'confirm') return
            const globalIdx = lastExitWindow + local
            exitConfirmSel = globalIdx
            if (globalIdx === 0) {
              await bridge.shutDownPageContainer(0)
              return
            }
            if (globalIdx === 1) await enterMenu()
            return
          }

          if (screen === 'lineStatus' && !lineStatusIsError) {
            const gesture = classifyListGesture(listRaw, {
              treatForegroundEnterAsConfirm: true,
            })
            if (gesture === 'double') {
              await enterSettings()
              return
            }
            if (gesture !== 'confirm') return
            const globalIdx = lastLineStatusWindow + local
            lineStatusSel = globalIdx
            if (globalIdx >= 0 && globalIdx < lineStatusOrderedLines.length) {
              await enterDelayDetailFromLineStatus(lineStatusOrderedLines[globalIdx])
            }
            return
          }

          const gesture = classifyListGesture(listRaw)

          if (screen === 'settings') {
            if (gesture === 'double') {
              await enterMenu()
              return
            }
            if (gesture !== 'confirm') return
            const globalIdx = lastSettingsWindow + local
            settingsSel = globalIdx
            await applySettingsListSelection(storage, globalIdx)
            lastSettingsWindow = (
              await renderSettings(bridge, storage, settingsSel)
            ).windowStart
            return
          }

          if (screen === 'routeFrom') {
            if (gesture === 'double') {
              await enterMenu()
              return
            }
            if (gesture !== 'confirm') return
            const stations = storage.getAllStations()
            const globalIdx = lastRouteWindow + local
            if (globalIdx < 0 || globalIdx >= stations.length) return
            fromStation = stations[globalIdx]
            routeFromSel = globalIdx
            await enterRouteTo()
            return
          }

          if (screen === 'routeTo') {
            if (gesture === 'double') {
              screen = 'routeFrom'
              lastRouteWindow = (
                await renderRoutePicker(bridge, storage, 'from', routeFromSel)
              ).windowStart
              return
            }
            if (gesture !== 'confirm') return
            const stations = storage.getAllStations()
            const globalIdx = lastRouteWindow + local
            if (globalIdx < 0 || globalIdx >= stations.length) return
            toStation = stations[globalIdx]
            routeToSel = globalIdx
            await enterRouteResults()
            return
          }
        }
      } catch (err) {
        console.log('Input handler error: ' + (err as Error).message)
      }
    })()
  })

  await enterMenu()
  console.log('TfL G2 ready — main menu.')
}

init().catch(e => console.log('ERROR: ' + e.message))
