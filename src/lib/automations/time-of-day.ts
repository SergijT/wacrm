export const LEGACY_CONDITION_TIMEZONE = 'UTC'

export function isValidTimeZone(timeZone: unknown): timeZone is string {
  if (typeof timeZone !== 'string' || timeZone.trim() === '') return false
  try {
    new Intl.DateTimeFormat('en-US', { timeZone })
    return true
  } catch {
    return false
  }
}

export function minutesInTimeZone(now: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now)
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? 0) % 24
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? 0)
  return hour * 60 + minute
}

function parseClock(s: string): number {
  const [h, m] = s.split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}

// ------------------------------------------------------------
// Optional flags after the window, e.g. "20:00-08:00 +weekend +holidays".
// The condition is then true inside the time window OR all day on a
// Saturday/Sunday (+weekend) OR all day on a nationwide German public
// holiday (+holidays). A bare "HH:mm-HH:mm" behaves exactly as before.
// ------------------------------------------------------------

export interface LocalDate {
  year: number
  month: number
  day: number
  /** 0 = Sunday … 6 = Saturday */
  weekday: number
}

export function localDateInTimeZone(now: Date, timeZone: string): LocalDate {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    weekday: 'short',
  }).formatToParts(now)
  const num = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0)
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  const weekday = names.indexOf(parts.find((p) => p.type === 'weekday')?.value ?? '')
  return { year: num('year'), month: num('month'), day: num('day'), weekday }
}

/** Easter Sunday (Gregorian), anonymous algorithm. Returns [month, day]. */
function easterSunday(year: number): [number, number] {
  const a = year % 19
  const b = Math.floor(year / 100)
  const c = year % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const month = Math.floor((h + l - 7 * m + 114) / 31)
  const day = ((h + l - 7 * m + 114) % 31) + 1
  return [month, day]
}

/**
 * Nationwide German public holidays: the nine days that are a holiday
 * in every federal state. State-specific days (Fronleichnam,
 * Reformationstag, Allerheiligen, …) are deliberately not included.
 */
export function isGermanPublicHoliday(date: Pick<LocalDate, 'year' | 'month' | 'day'>): boolean {
  const fixed: Array<[number, number]> = [
    [1, 1], // Neujahr
    [5, 1], // Tag der Arbeit
    [10, 3], // Tag der Deutschen Einheit
    [12, 25], // 1. Weihnachtstag
    [12, 26], // 2. Weihnachtstag
  ]
  if (fixed.some(([m, d]) => m === date.month && d === date.day)) return true
  const [em, ed] = easterSunday(date.year)
  const easter = Date.UTC(date.year, em - 1, ed)
  const today = Date.UTC(date.year, date.month - 1, date.day)
  const offset = Math.round((today - easter) / 86_400_000)
  // Karfreitag, Ostermontag, Christi Himmelfahrt, Pfingstmontag
  return offset === -2 || offset === 1 || offset === 39 || offset === 50
}

export function isWithinTimeWindow(
  window: string | undefined,
  now: Date,
  timeZone: string | undefined,
): boolean {
  const tokens = (window ?? '').trim().split(/\s+/).filter(Boolean)
  const flags = new Set(
    tokens.filter((tok) => tok.startsWith('+')).map((tok) => tok.slice(1).toLowerCase()),
  )
  const range = tokens.find((tok) => !tok.startsWith('+')) ?? ''
  const wantsWeekend = flags.has('weekend')
  const wantsHolidays = flags.has('holidays') || flags.has('holidays:de')

  const zone = timeZone ?? LEGACY_CONDITION_TIMEZONE
  if (!isValidTimeZone(zone)) return false

  if (wantsWeekend || wantsHolidays) {
    const local = localDateInTimeZone(now, zone)
    if (wantsWeekend && (local.weekday === 0 || local.weekday === 6)) return true
    if (wantsHolidays && isGermanPublicHoliday(local)) return true
  }

  const [from, to] = range.split('-')
  if (!from || !to) return false
  const mins = minutesInTimeZone(now, zone)
  const f = parseClock(from)
  const t = parseClock(to)
  return f <= t ? mins >= f && mins < t : mins >= f || mins < t
}

export function browserTimeZone(): string {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
    return isValidTimeZone(zone) ? zone : LEGACY_CONDITION_TIMEZONE
  } catch {
    return LEGACY_CONDITION_TIMEZONE
  }
}

export function listTimeZones(current?: string): string[] {
  const supported =
    typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : []
  const zones = new Set<string>([LEGACY_CONDITION_TIMEZONE, ...supported])
  if (current && isValidTimeZone(current)) zones.add(current)
  return [...zones]
}

export function withConditionTimezone(
  stepConfig: Record<string, unknown>,
  timeZone: string,
): Record<string, unknown> {
  if (stepConfig.subject !== 'time_of_day' || stepConfig.timezone) return stepConfig
  return { ...stepConfig, timezone: timeZone }
}

export function editConditionConfig(
  current: Record<string, unknown>,
  patch: Record<string, unknown>,
  timeZone: string,
): Record<string, unknown> {
  return withConditionTimezone({ ...current, ...patch }, timeZone)
}
