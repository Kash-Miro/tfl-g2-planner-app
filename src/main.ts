import {
  evenHubEventFromJson,
  waitForEvenAppBridge,
  type EvenHubEvent,
} from '@evenrealities/even_hub_sdk'
import { LineStatus, TflService } from './tfl'
import { Storage } from './storage'
import { renderHome } from './screens/home'
import { renderMenu } from './screens/menu'
import { renderExitConfirm } from './screens/exitConfirm'
import { renderDelayDetail } from './screens/delayDetail'
import { renderFavourites } from './screens/favourites'
import {
  applySettingsListSelection,
  renderSettings,
  renderSettingsFavouritePick,
  settingsFavouriteOpenRowIndex,
  type SettingsPhase,
} from './screens/settings'
import { renderRoutePlanner, type RoutePlannerPhase } from './screens/routePlanner'
import { renderRouteResults } from './screens/routeResults'
import {
  classifyListGesture,
  classifySysTap,
  classifyTextGesture,
  listEventIsScroll,
  listEventIsScrollBottom,
  listEventIsScrollTop,
  listRowContainerId,
  listSelectedIndex,
  textContainerId,
  textIsClick,
  textIsDoubleClick,
} from './evenInput'

type Screen =
  | 'menu'
  | 'exitConfirm'
  | 'home'
  | 'delayDetail'
  | 'favourites'
  | 'settings'
  | 'routePlanner'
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
    // Text taps also carry containerID; require list selection fields so we do not swallow text as “list”.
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

  let exitConfirmSel = 0
  let lastExitWindow = 0

  let homeSel = 0
  let homeIsError = false
  let homeOrderedLines: LineStatus[] = []
  let lastHomeWindow = 0

  let settingsSel = 0
  let settingsPhase: SettingsPhase = 'main'
  let settingsFavPickSel = 0
  let routePlannerPhase: RoutePlannerPhase = 'form'
  /** Highlighted row on Plan Route form list (0 = From, 1 = To). */
  let routeFormSel = 0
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

  async function enterMenu() {
    clearHomeRefresh()
    screen = 'menu'
    lastMenuWindow = (await renderMenu(bridge, menuSel)).windowStart
  }

  async function enterExitConfirm() {
    clearHomeRefresh()
    screen = 'exitConfirm'
    exitConfirmSel = 0
    lastExitWindow = (await renderExitConfirm(bridge, exitConfirmSel)).windowStart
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
    clearHomeRefresh()
    screen = 'home'
    await applyHomeRender()
    scheduleHomeRefresh()
  }

  async function enterDelayDetail(line: LineStatus) {
    clearHomeRefresh()
    screen = 'delayDetail'
    await renderDelayDetail(bridge, line, storage.getSettings().showReasons)
  }

  async function enterFavourites() {
    clearHomeRefresh()
    screen = 'favourites'
    await renderFavourites(bridge, tfl, storage)
  }

  async function enterSettings() {
    clearHomeRefresh()
    screen = 'settings'
    settingsPhase = 'main'
    settingsSel = 0
    lastSettingsWindow = (await renderSettings(bridge, storage, settingsSel)).windowStart
  }

  async function enterRouteFrom() {
    clearHomeRefresh()
    screen = 'routePlanner'
    routePlannerPhase = 'form'
    routeFormSel = 0
    routeFromSel = 0
    routeToSel = 0
    fromStation = ''
    toStation = ''
    routeMode = 'quickest'
    lastRouteWindow = (
      await renderRoutePlanner(
        bridge,
        storage,
        tfl,
        'form',
        '',
        '',
        routeFormSel
      )
    ).windowStart
  }

  async function enterRouteResults() {
    screen = 'routeResults'
    await renderRouteResults(bridge, tfl, fromStation, toStation, routeMode)
  }

  /** Back from results: same From/To, form UI. */
  async function reenterRoutePlannerForm() {
    clearHomeRefresh()
    screen = 'routePlanner'
    routePlannerPhase = 'form'
    lastRouteWindow = (
      await renderRoutePlanner(
        bridge,
        storage,
        tfl,
        'form',
        fromStation,
        toStation,
        routeFormSel
      )
    ).windowStart
  }

  bridge.onEvenHubEvent(incoming => {
    void (async () => {
      try {
        const event = mergeEvenHubEvent(incoming)
        const textRaw = extractTextPayload(event)
        if (textRaw != null && typeof textRaw === 'object') {
          const id = textContainerId(textRaw)

          if (screen === 'home' && homeIsError && (id === 1 || id === undefined)) {
            if (textIsDoubleClick(textRaw)) await enterMenu()
            else if (textIsClick(textRaw)) await enterHome()
            return
          }

          // Simulator / device may emit line-status double as textEvent, not listEvent.
          if (screen === 'home' && !homeIsError) {
            const g = classifyTextGesture(textRaw, {
              treatForegroundEnterAsSingle: true,
            })
            if (g === 'double') {
              await enterMenu()
              return
            }
          }

          // Only one interactive region on this screen — accept any parsed text tap
          if (screen === 'delayDetail') {
            const g = classifyTextGesture(textRaw, {
              treatForegroundEnterAsSingle: true,
            })
            if (g === 'double') {
              await enterHome()
              return
            }
            if (g === 'single') {
              await enterHome()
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
              await reenterRoutePlannerForm()
              return
            }
            if (g === 'single') {
              await enterMenu()
              return
            }
          }
        }

        if (screen === 'delayDetail') {
          const sysRaw = extractSysPayload(event)
          if (sysRaw != null && typeof sysRaw === 'object') {
            const g = classifySysTap(sysRaw)
            if (g === 'double') {
              await enterHome()
              return
            }
            if (g === 'single') {
              await enterHome()
              return
            }
          }
        }

        if (screen === 'home' && !homeIsError) {
          const sysRaw = extractSysPayload(event)
          if (sysRaw != null && typeof sysRaw === 'object') {
            const g = classifySysTap(sysRaw)
            if (g === 'double') {
              await enterMenu()
              return
            }
          }
        }

        if (screen === 'routePlanner') {
          const sysRaw = extractSysPayload(event)
          if (sysRaw != null && typeof sysRaw === 'object') {
            const g = classifySysTap(sysRaw)
            if (g === 'double') {
              await enterMenu()
              return
            }
          }
        }

        if (screen === 'routeResults') {
          const sysRaw = extractSysPayload(event)
          if (sysRaw != null && typeof sysRaw === 'object') {
            const g = classifySysTap(sysRaw)
            if (g === 'double') {
              await reenterRoutePlannerForm()
              return
            }
          }
        }

        if (screen === 'settings') {
          const sysRaw = extractSysPayload(event)
          if (sysRaw != null && typeof sysRaw === 'object') {
            const g = classifySysTap(sysRaw)
            if (g === 'double') {
              if (settingsPhase === 'pickFavourite') {
                settingsPhase = 'main'
                settingsSel = settingsFavouriteOpenRowIndex()
                lastSettingsWindow = (
                  await renderSettings(bridge, storage, settingsSel)
                ).windowStart
              } else {
                await enterMenu()
              }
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
            else if (globalIdx === 1) await enterHome()
            else if (globalIdx === 2) await enterRouteFrom()
            else if (globalIdx === 3) await enterSettings()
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

          if (screen === 'home' && !homeIsError) {
            const gesture = classifyListGesture(listRaw, {
              treatForegroundEnterAsConfirm: true,
            })
            if (gesture === 'double') {
              await enterMenu()
              return
            }
            const globalIdx = lastHomeWindow + local
            if (gesture === 'longpress') {
              if (globalIdx === 0) return
              const lineIdx = globalIdx - 1
              if (lineIdx >= 0 && lineIdx < homeOrderedLines.length) {
                await storage.toggleWatchedLine(homeOrderedLines[lineIdx].id)
                await applyHomeRender()
              }
              return
            }
            if (gesture !== 'confirm') return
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

          if (screen === 'settings' && settingsPhase === 'pickFavourite') {
            const stations = await tfl.getAllPickerStations()
            const windowSize = 20
            const pickG = classifyListGesture(listRaw, {
              treatForegroundEnterAsConfirm: true,
            })
            if (pickG === 'longpress') {
              await enterMenu()
              return
            }
            if (pickG === 'double') {
              settingsPhase = 'main'
              settingsSel = settingsFavouriteOpenRowIndex()
              lastSettingsWindow = (
                await renderSettings(bridge, storage, settingsSel)
              ).windowStart
              return
            }
            if (listEventIsScroll(listRaw)) {
              let globalSel = lastSettingsWindow + local
              const visibleRows = Math.min(
                windowSize,
                Math.max(0, stations.length - lastSettingsWindow)
              )
              const atLastVisible = visibleRows > 0 && local >= visibleRows - 1
              if (
                listEventIsScrollBottom(listRaw) &&
                atLastVisible &&
                lastSettingsWindow + visibleRows < stations.length
              ) {
                globalSel = Math.min(
                  lastSettingsWindow + local + 1,
                  stations.length - 1
                )
              } else if (
                listEventIsScrollTop(listRaw) &&
                local <= 0 &&
                lastSettingsWindow > 0
              ) {
                globalSel = Math.max(lastSettingsWindow + local - 1, 0)
              }
              lastSettingsWindow = (
                await renderSettingsFavouritePick(
                  bridge,
                  storage,
                  tfl,
                  globalSel
                )
              ).windowStart
              settingsFavPickSel = globalSel
              return
            }
            if (pickG === 'scroll') {
              const globalSel = Math.min(
                Math.max(0, lastSettingsWindow + local),
                Math.max(0, stations.length - 1)
              )
              lastSettingsWindow = (
                await renderSettingsFavouritePick(
                  bridge,
                  storage,
                  tfl,
                  globalSel
                )
              ).windowStart
              settingsFavPickSel = globalSel
              return
            }
            if (pickG !== 'confirm') return
            const pickIdx = lastSettingsWindow + local
            if (pickIdx < 0 || pickIdx >= stations.length) return
            await storage.toggleFavouriteStation(stations[pickIdx])
            settingsFavPickSel = pickIdx
            lastSettingsWindow = (
              await renderSettingsFavouritePick(
                bridge,
                storage,
                tfl,
                pickIdx
              )
            ).windowStart
            return
          }

          if (screen === 'settings' && settingsPhase === 'main') {
            const settingsGesture = classifyListGesture(listRaw, {
              treatForegroundEnterAsConfirm: true,
            })
            if (settingsGesture === 'longpress') {
              await enterMenu()
              return
            }
            if (settingsGesture === 'double') {
              await enterMenu()
              return
            }
            if (settingsGesture !== 'confirm') return
            const globalIdx = lastSettingsWindow + local
            if (globalIdx === settingsFavouriteOpenRowIndex()) {
              settingsPhase = 'pickFavourite'
              settingsFavPickSel = 0
              lastSettingsWindow = (
                await renderSettingsFavouritePick(bridge, storage, tfl, 0)
              ).windowStart
              return
            }
            settingsSel = globalIdx
            await applySettingsListSelection(storage, globalIdx)
            lastSettingsWindow = (
              await renderSettings(bridge, storage, settingsSel)
            ).windowStart
            return
          }

          if (screen === 'routePlanner') {
            if (routePlannerPhase === 'form') {
              const formGesture = classifyListGesture(listRaw, {
                treatForegroundEnterAsConfirm: true,
              })
              if (formGesture === 'double') {
                await enterMenu()
                return
              }
              if (listEventIsScroll(listRaw) || formGesture === 'scroll') {
                routeFormSel = Math.min(1, Math.max(0, local))
                return
              }
              if (formGesture !== 'confirm') return

              routeFormSel = local
              if (local === 0) {
                routePlannerPhase = 'pickFrom'
                lastRouteWindow = (
                  await renderRoutePlanner(
                    bridge,
                    storage,
                    tfl,
                    'pickFrom',
                    fromStation,
                    toStation,
                    routeFromSel
                  )
                ).windowStart
                return
              }
              if (local === 1) {
                if (!fromStation) {
                  routePlannerPhase = 'pickFrom'
                  lastRouteWindow = (
                    await renderRoutePlanner(
                      bridge,
                      storage,
                      tfl,
                      'pickFrom',
                      fromStation,
                      toStation,
                      routeFromSel
                    )
                  ).windowStart
                } else {
                  routePlannerPhase = 'pickTo'
                  lastRouteWindow = (
                    await renderRoutePlanner(
                      bridge,
                      storage,
                      tfl,
                      'pickTo',
                      fromStation,
                      toStation,
                      routeToSel
                    )
                  ).windowStart
                }
                return
              }
              return
            }

            const routePool = await tfl.getAllPickerStations()
            const stationsPick =
              routePlannerPhase === 'pickFrom'
                ? storage.getAllStations(routePool)
                : storage.getAllStations(routePool).filter(s => s !== fromStation)

            const windowSize = 20

            // Scroll must not run the “confirm” path; rebuild the virtual window so >20 items work.
            if (listEventIsScroll(listRaw)) {
              let globalSel = lastRouteWindow + local
              const visibleRows = Math.min(
                windowSize,
                Math.max(0, stationsPick.length - lastRouteWindow)
              )
              const atLastVisible = visibleRows > 0 && local >= visibleRows - 1
              if (
                listEventIsScrollBottom(listRaw) &&
                atLastVisible &&
                lastRouteWindow + visibleRows < stationsPick.length
              ) {
                globalSel = Math.min(
                  lastRouteWindow + local + 1,
                  stationsPick.length - 1
                )
              } else if (
                listEventIsScrollTop(listRaw) &&
                local <= 0 &&
                lastRouteWindow > 0
              ) {
                globalSel = Math.max(lastRouteWindow + local - 1, 0)
              }
              lastRouteWindow = (
                await renderRoutePlanner(
                  bridge,
                  storage,
                  tfl,
                  routePlannerPhase,
                  fromStation,
                  toStation,
                  globalSel
                )
              ).windowStart
              return
            }

            const rpGesture = classifyListGesture(listRaw, {
              treatForegroundEnterAsConfirm: true,
            })
            if (rpGesture === 'double') {
              await enterMenu()
              return
            }
            if (rpGesture === 'scroll') {
              const globalSel = Math.min(
                Math.max(0, lastRouteWindow + local),
                Math.max(0, stationsPick.length - 1)
              )
              lastRouteWindow = (
                await renderRoutePlanner(
                  bridge,
                  storage,
                  tfl,
                  routePlannerPhase,
                  fromStation,
                  toStation,
                  globalSel
                )
              ).windowStart
              return
            }
            if (rpGesture !== 'confirm') return

            const globalIdx = lastRouteWindow + local
            if (globalIdx < 0 || globalIdx >= stationsPick.length) return

            if (routePlannerPhase === 'pickFrom') {
              fromStation = stationsPick[globalIdx]
              routeFromSel = globalIdx
              routePlannerPhase = 'form'
              routeFormSel = 1
              lastRouteWindow = (
                await renderRoutePlanner(
                  bridge,
                  storage,
                  tfl,
                  'form',
                  fromStation,
                  toStation,
                  routeFormSel
                )
              ).windowStart
              return
            }

            toStation = stationsPick[globalIdx]
            routeToSel = globalIdx
            routeMode = 'quickest'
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
  console.log('TfL G2 ready — hub menu.')
}

init().catch(e => console.log('ERROR: ' + e.message))
