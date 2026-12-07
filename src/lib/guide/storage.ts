const PREFIX = 'cps.guide.v1'

function key(guideId: string, storeId?: number | string) {
  return storeId != null && storeId !== ''
    ? `${PREFIX}:${storeId}:${guideId}`
    : `${PREFIX}:${guideId}`
}

function readMap(raw: string | null): Record<string, boolean> {
  if (!raw) return {}
  try {
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object') return {}
    return parsed as Record<string, boolean>
  } catch {
    return {}
  }
}

export function isGuideDismissed(guideId: string, storeId?: number | string): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.localStorage.getItem(key(guideId, storeId)) === '1'
  } catch {
    return false
  }
}

export function dismissGuide(guideId: string, storeId?: number | string) {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(key(guideId, storeId), '1')
  } catch {
    // ignore quota / private mode
  }
}

export function restoreGuide(guideId: string, storeId?: number | string) {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(key(guideId, storeId))
  } catch {
    // ignore
  }
}

export function getGuideStepDone(
  guideId: string,
  stepId: string,
  storeId?: number | string
): boolean {
  if (typeof window === 'undefined') return false
  try {
    const map = readMap(window.localStorage.getItem(`${key(guideId, storeId)}:steps`))
    return Boolean(map[stepId])
  } catch {
    return false
  }
}

export function setGuideStepDone(
  guideId: string,
  stepId: string,
  done = true,
  storeId?: number | string
) {
  if (typeof window === 'undefined') return
  try {
    const storageKey = `${key(guideId, storeId)}:steps`
    const map = readMap(window.localStorage.getItem(storageKey))
    if (done) map[stepId] = true
    else delete map[stepId]
    window.localStorage.setItem(storageKey, JSON.stringify(map))
  } catch {
    // ignore
  }
}
