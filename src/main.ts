import { waitForEvenAppBridge, type EvenHubEvent } from '@evenrealities/even_hub_sdk'
import { LineStatus, TflService } from './tfl'
import { Storage } from './storage'
import { renderHome } from './screens/home'
import { renderDelayDetail } from './screens/delayDetail'
import { renderFavourites } from './screens/favourites'
import { applySettingsListSelection, renderSettings } from './screens/settings'
import { renderRoutePicker } from './screens/routePicker'
import { renderRouteResults } from './screens/routeResults'
import {
  classifyListGesture,
  listRowContainerId,
  listSelectedIndex,
  textContainerId,
  textIsClick,
  textIsDoubleClick,
} from './evenInput'

type Screen =
  | 'home'
  | 'delayDetail'
  | 'favourites'
  | 'settings'
  | 'routeFrom'
  | 'routeTo'
  | 'routeResults'

function extractListPayload(event: EvenHubEvent): unknown {
  if (event.listEvent) return event.listEvent
  const jd = event.jsonData
  if (jd && typeof jd === 'object') {
    const o = jd as Record<string, unknown>
    if (o.listEvent) return o.listEvent
    if (
      'Container_ID' in o ||
      'containerID' in o ||
      'CurrentSelect_ItemIndex' in o ||
      'currentSelectItemIndex' in o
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

  let screen: Screen = 'home'
  let homeSel = 0
  let homeIsError = false
  let homeOrderedLines: LineStatus[] = []
  let lastHomeWindow = 0

  let settingsSel = 0
  let routeFromSel = 0
  let routeToSel = 0
  let fromStation = ''
  let toStation = ''
  let routeMode: 'quickest' | 'fewest' = 'quickest'

  let lastSettingsWindow = 0
  let lastRouteWindow = 0

  let refreshTimer: ReturnType<typeof setInterval> | null = null

  function clearHomeRefresh() {
    if (refreshTimer) {
      clearInterval(refreshTimer)
      refreshTimer = null
    }
  }

  async function applyHomeRender() {
    const r = await renderHome(bridge, tfl, storage, homeSel)
    homeIsError = r.isError
    lastHomeWindow = r.windowStart
    homeOrderedLines = r.orderedLines
  }

  function scheduleHomeRefresh() {
    clearHomeRefresh()
    const mins = storage.getSettings().refreshMinutes
    refreshTimer = setInterval(() => {
      if (screen !== 'home') return
      void (async () => {
        await applyHomeRender()
      })()
    }, Math.max(1, mins) * 60 * 1000)
  }

  async function enterHome() {
    screen = 'home'
    await applyHomeRender()
    scheduleHomeRefresh()
  }

  async function enterDelayDetail(line: LineStatus) {
    clearHomeRefresh()
    screen = 'delayDetail'
    await renderDelayDetail(bridge, line)
  }

  async function enterFavourites() {
    clearHomeRefresh()
    screen = 'favourites'
    await renderFavourites(bridge, tfl, storage)
  }

  async function enterSettings() {
    clearHomeRefresh()
    screen = 'settings'
    settingsSel = 0
    lastSettingsWindow = (await renderSettings(bridge, storage, settingsSel)).windowStart
  }

  async function enterRouteFrom() {
    clearHomeRefresh()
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

  bridge.onEvenHubEvent(event => {
    void (async () => {
      try {
        if (event.textEvent) {
          const te = event.textEvent
          const id = textContainerId(te)

          if (screen === 'home' && homeIsError && id === 1) {
            if (textIsDoubleClick(te)) await enterSettings()
            else if (textIsClick(te)) await enterFavourites()
            return
          }

          if (screen === 'delayDetail' && id === 1) {
            if (textIsDoubleClick(te)) await enterFavourites()
            else if (textIsClick(te)) await enterHome()
            return
          }

          if (screen === 'favourites' && id === 1) {
            if (textIsDoubleClick(te)) await enterHome()
            else if (textIsClick(te)) await enterRouteFrom()
            return
          }

          if (screen === 'routeResults' && id === 1) {
            if (textIsDoubleClick(te)) {
              routeMode = routeMode === 'quickest' ? 'fewest' : 'quickest'
              await enterRouteResults()
            } else if (textIsClick(te)) {
              await enterFavourites()
            }
            return
          }
        }

        const listRaw = extractListPayload(event)
        if (listRaw != null && typeof listRaw === 'object') {
          const cid = listRowContainerId(listRaw)
          if (cid !== undefined && cid !== 2) return

          const local = listSelectedIndex(listRaw)

          if (screen === 'home' && !homeIsError) {
            const gesture = classifyListGesture(listRaw, {
              treatForegroundEnterAsConfirm: true,
            })
            if (gesture === 'double') {
              await enterSettings()
              return
            }
            if (gesture !== 'confirm') return
            const globalIdx = lastHomeWindow + local
            homeSel = globalIdx
            if (globalIdx === 0) {
              await enterFavourites()
              return
            }
            const lineIdx = globalIdx - 1
            if (lineIdx >= 0 && lineIdx < homeOrderedLines.length) {
              await enterDelayDetail(homeOrderedLines[lineIdx])
            }
            return
          }

          const gesture = classifyListGesture(listRaw)

          if (screen === 'settings') {
            if (gesture === 'double') {
              await enterHome()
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
              await enterFavourites()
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

  await enterHome()
  console.log('TfL G2 ready — Home shows line status.')
}

init().catch(e => console.log('ERROR: ' + e.message))
