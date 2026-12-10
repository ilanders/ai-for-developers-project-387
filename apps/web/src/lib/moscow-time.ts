const MOSCOW_TIME_ZONE = 'Europe/Moscow'

const moscowDateParts = new Intl.DateTimeFormat('en-CA', {
  timeZone: MOSCOW_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

const moscowDateButtonLabel = new Intl.DateTimeFormat('ru-RU', {
  timeZone: MOSCOW_TIME_ZONE,
  weekday: 'long',
  day: 'numeric',
  month: 'short',
})

const moscowTimeLabel = new Intl.DateTimeFormat('ru-RU', {
  timeZone: MOSCOW_TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

const moscowDateTimeLabel = new Intl.DateTimeFormat('ru-RU', {
  timeZone: MOSCOW_TIME_ZONE,
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

export function getMoscowDateKey(instant: string): string {
  const dateParts = Object.fromEntries(
    moscowDateParts.formatToParts(new Date(instant)).map(({ type, value }) => [type, value]),
  )

  return `${dateParts.year}-${dateParts.month}-${dateParts.day}`
}

export function formatMoscowDateButtonLabel(dateKey: string): {
  weekday: string
  dayAndMonth: string
} {
  const parts = Object.fromEntries(
    moscowDateButtonLabel
      .formatToParts(new Date(`${dateKey}T12:00:00+03:00`))
      .map(({ type, value }) => [type, value]),
  )

  return {
    weekday: parts.weekday!,
    dayAndMonth: `${parts.day} ${parts.month}`,
  }
}

export function formatMoscowTime(instant: string): string {
  return moscowTimeLabel.format(new Date(instant))
}

export function formatMoscowDateTime(instant: string): string {
  return moscowDateTimeLabel.format(new Date(instant))
}
