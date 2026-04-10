import {
  List_ItemEvent,
  OsEventTypeList,
  Sys_ItemEvent,
  Text_ItemEvent,
} from '@evenrealities/even_hub_sdk'

export type ListGesture = 'confirm' | 'double' | 'scroll' | 'longpress'

/** Normalise list row events from the glasses / simulator (camelCase or PB keys, string enums). */
export function classifyListGesture(
  raw: unknown,
  opts?: { treatForegroundEnterAsConfirm?: boolean }
): ListGesture {
  if (raw == null || typeof raw !== 'object') return 'scroll'
  const le = List_ItemEvent.fromJson(raw)
  const r = raw as Record<string, unknown>
  const typeRaw = le.eventType ?? r.Event_Type ?? r.event_type ?? r.EventType

  const typeStr = String(typeRaw ?? '')
    .toUpperCase()
    .replace(/\s+/g, '_')
  if (typeStr.includes('LONG')) return 'longpress'

  const t = OsEventTypeList.fromJson(typeRaw)

  if (t === OsEventTypeList.DOUBLE_CLICK_EVENT) return 'double'
  if (t === OsEventTypeList.SCROLL_TOP_EVENT || t === OsEventTypeList.SCROLL_BOTTOM_EVENT) {
    return 'scroll'
  }
  if (t === OsEventTypeList.CLICK_EVENT) return 'confirm'
  // Many builds omit eventType on “confirm”.
  if (t === undefined || t === null) return 'confirm'
  if (
    opts?.treatForegroundEnterAsConfirm &&
    t === OsEventTypeList.FOREGROUND_ENTER_EVENT
  ) {
    return 'confirm'
  }
  return 'scroll'
}

/** Raw list event type (SCROLL / CLICK / …) for gesture handling. */
export function listEventOsType(raw: unknown): OsEventTypeList | undefined {
  if (raw == null || typeof raw !== 'object') return undefined
  const le = List_ItemEvent.fromJson(raw)
  const r = raw as Record<string, unknown>
  return OsEventTypeList.fromJson(
    le.eventType ?? r.Event_Type ?? r.event_type ?? r.EventType
  )
}

/** Hosts sometimes send scroll as string labels; enum parse alone can miss them. */
export function listEventIsScroll(raw: unknown): boolean {
  if (raw == null || typeof raw !== 'object') return false
  const le = List_ItemEvent.fromJson(raw)
  const r = raw as Record<string, unknown>
  const typeRaw =
    le.eventType ?? r.Event_Type ?? r.event_type ?? r.EventType
  const t = OsEventTypeList.fromJson(typeRaw)
  if (
    t === OsEventTypeList.SCROLL_TOP_EVENT ||
    t === OsEventTypeList.SCROLL_BOTTOM_EVENT
  ) {
    return true
  }
  const typeStr = String(typeRaw ?? '')
    .toUpperCase()
    .replace(/\s+/g, '_')
  return typeStr.includes('SCROLL')
}

export function listEventIsScrollBottom(raw: unknown): boolean {
  if (raw == null || typeof raw !== 'object') return false
  const le = List_ItemEvent.fromJson(raw)
  const r = raw as Record<string, unknown>
  const typeRaw = le.eventType ?? r.Event_Type ?? r.event_type ?? r.EventType
  const t = OsEventTypeList.fromJson(typeRaw)
  if (t === OsEventTypeList.SCROLL_BOTTOM_EVENT) return true
  const typeStr = String(typeRaw ?? '')
    .toUpperCase()
    .replace(/\s+/g, '_')
  return typeStr.includes('SCROLL') && typeStr.includes('BOTTOM')
}

export function listEventIsScrollTop(raw: unknown): boolean {
  if (raw == null || typeof raw !== 'object') return false
  const le = List_ItemEvent.fromJson(raw)
  const r = raw as Record<string, unknown>
  const typeRaw = le.eventType ?? r.Event_Type ?? r.event_type ?? r.EventType
  const t = OsEventTypeList.fromJson(typeRaw)
  if (t === OsEventTypeList.SCROLL_TOP_EVENT) return true
  const typeStr = String(typeRaw ?? '')
    .toUpperCase()
    .replace(/\s+/g, '_')
  return typeStr.includes('SCROLL') && typeStr.includes('TOP')
}

export function listRowContainerId(raw: unknown): number | undefined {
  if (raw == null || typeof raw !== 'object') return undefined
  const le = List_ItemEvent.fromJson(raw)
  const r = raw as Record<string, unknown>
  const id = le.containerID ?? r.Container_ID ?? r.containerID
  if (id == null) return undefined
  const n = typeof id === 'number' ? id : parseInt(String(id), 10)
  return Number.isFinite(n) ? n : undefined
}

export function listSelectedIndex(raw: unknown): number {
  if (raw == null || typeof raw !== 'object') return 0
  const le = List_ItemEvent.fromJson(raw)
  const r = raw as Record<string, unknown>
  const idx =
    le.currentSelectItemIndex ??
    r.CurrentSelect_ItemIndex ??
    r.currentSelectItemIndex
  if (idx == null) return 0
  const n = typeof idx === 'number' ? idx : parseInt(String(idx), 10)
  return Number.isFinite(n) ? n : 0
}

function eventTypeRaw(textRaw: unknown): unknown {
  if (textRaw == null || typeof textRaw !== 'object') return undefined
  const te = Text_ItemEvent.fromJson(textRaw)
  const r = textRaw as Record<string, unknown>
  return te.eventType ?? r.Event_Type ?? r.event_type ?? r.EventType
}

/** Single full-screen text tap handling (matches list gesture rules where possible). */
export function classifyTextGesture(
  textRaw: unknown,
  opts?: { treatForegroundEnterAsSingle?: boolean }
): 'single' | 'double' | 'ignore' {
  if (textRaw == null || typeof textRaw !== 'object') return 'ignore'
  const t = readOsEventType(eventTypeRaw(textRaw))
  if (t === OsEventTypeList.DOUBLE_CLICK_EVENT) return 'double'
  if (t === OsEventTypeList.SCROLL_TOP_EVENT || t === OsEventTypeList.SCROLL_BOTTOM_EVENT) {
    return 'ignore'
  }
  if (t === OsEventTypeList.CLICK_EVENT) return 'single'
  if (t === undefined || t === null) return 'single'
  if (
    opts?.treatForegroundEnterAsSingle &&
    t === OsEventTypeList.FOREGROUND_ENTER_EVENT
  ) {
    return 'single'
  }
  return 'ignore'
}

export function textIsDoubleClick(textRaw: unknown): boolean {
  return classifyTextGesture(textRaw) === 'double'
}

export function textIsClick(textRaw: unknown): boolean {
  const g = classifyTextGesture(textRaw)
  return g === 'single'
}

function readOsEventType(typeRaw: unknown): OsEventTypeList | undefined {
  return OsEventTypeList.fromJson(typeRaw)
}

export function textContainerId(textRaw: unknown): number | undefined {
  if (textRaw == null || typeof textRaw !== 'object') return undefined
  const te = Text_ItemEvent.fromJson(textRaw)
  const r = textRaw as Record<string, unknown>
  const id = te.containerID ?? r.Container_ID ?? r.containerID
  if (id == null) return undefined
  const n = typeof id === 'number' ? id : parseInt(String(id), 10)
  return Number.isFinite(n) ? n : undefined
}

/** Taps sometimes arrive as sysEvent (no textEvent/listEvent) — ignore IMU streams. */
export function classifySysTap(raw: unknown): 'single' | 'double' | 'ignore' {
  if (raw == null || typeof raw !== 'object') return 'ignore'
  const s = Sys_ItemEvent.fromJson(raw)
  const r = raw as Record<string, unknown>
  if (s.imuData) return 'ignore'
  const typeRaw = s.eventType ?? r.Event_Type ?? r.event_type ?? r.EventType
  const t = OsEventTypeList.fromJson(typeRaw)
  if (t === OsEventTypeList.IMU_DATA_REPORT) return 'ignore'
  if (t === OsEventTypeList.DOUBLE_CLICK_EVENT) return 'double'
  if (t === OsEventTypeList.SCROLL_TOP_EVENT || t === OsEventTypeList.SCROLL_BOTTOM_EVENT) {
    return 'ignore'
  }
  if (t === OsEventTypeList.CLICK_EVENT) return 'single'
  if (t === undefined || t === null) return 'single'
  if (t === OsEventTypeList.FOREGROUND_ENTER_EVENT) return 'single'
  return 'ignore'
}
