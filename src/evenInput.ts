import { List_ItemEvent, OsEventTypeList, Text_ItemEvent } from '@evenrealities/even_hub_sdk'

type ListGesture = 'confirm' | 'double' | 'scroll'

/** Normalise list row events from the glasses / simulator (camelCase or PB keys, string enums). */
export function classifyListGesture(
  raw: unknown,
  opts?: { treatForegroundEnterAsConfirm?: boolean }
): ListGesture {
  if (raw == null || typeof raw !== 'object') return 'scroll'
  const le = List_ItemEvent.fromJson(raw)
  const r = raw as Record<string, unknown>
  const typeRaw = le.eventType ?? r.Event_Type ?? r.event_type ?? r.EventType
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

export function textIsDoubleClick(textRaw: unknown): boolean {
  return readOsEventType(eventTypeRaw(textRaw)) === OsEventTypeList.DOUBLE_CLICK_EVENT
}

export function textIsClick(textRaw: unknown): boolean {
  const t = readOsEventType(eventTypeRaw(textRaw))
  if (t === OsEventTypeList.DOUBLE_CLICK_EVENT) return false
  if (t === OsEventTypeList.CLICK_EVENT) return true
  return t === undefined || t === null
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
