import type { MeetingType } from './meeting-type-service.js'

const MOSCOW_TIME_ZONE = 'Europe/Moscow'
const MOSCOW_OFFSET = '+03:00'
const WINDOW_LENGTH_DAYS = 14
const START_OF_WORKDAY_MINUTES = 9 * 60
const END_OF_WORKDAY_MINUTES = 18 * 60

const moscowDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: MOSCOW_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

function getMoscowDate(date: Date): string {
  const dateParts = Object.fromEntries(
    moscowDateFormatter.formatToParts(date).map(({ type, value }) => [type, value]),
  )

  return `${dateParts.year}-${dateParts.month}-${dateParts.day}`
}

export function getAvailableStarts(
  meetingType: MeetingType,
  now: Date,
  bookings: readonly { startsAt: string; endsAt: string }[],
): string[] {
  const [year, month, day] = getMoscowDate(now).split('-').map(Number)
  const firstDate = Date.UTC(year!, month! - 1, day!)
  const availableStarts: string[] = []

  for (let dayOffset = 0; dayOffset < WINDOW_LENGTH_DAYS; dayOffset += 1) {
    const date = new Date(firstDate + dayOffset * 24 * 60 * 60 * 1000)
    const weekday = date.getUTCDay()

    if (weekday === 0 || weekday === 6) {
      continue
    }

    const calendarDate = date.toISOString().slice(0, 10)

    for (
      let startMinutes = START_OF_WORKDAY_MINUTES;
      startMinutes + meetingType.durationMinutes <= END_OF_WORKDAY_MINUTES;
      startMinutes += meetingType.durationMinutes
    ) {
      const hours = String(Math.floor(startMinutes / 60)).padStart(2, '0')
      const minutes = String(startMinutes % 60).padStart(2, '0')
      const startsAt = `${calendarDate}T${hours}:${minutes}:00${MOSCOW_OFFSET}`

      const startsAtTimestamp = Date.parse(startsAt)
      const endsAtTimestamp = startsAtTimestamp + meetingType.durationMinutes * 60 * 1000
      const overlapsBooking = bookings.some(
        (booking) =>
          startsAtTimestamp < Date.parse(booking.endsAt) &&
          Date.parse(booking.startsAt) < endsAtTimestamp,
      )

      if (startsAtTimestamp > now.getTime() && !overlapsBooking) {
        availableStarts.push(startsAt)
      }
    }
  }

  return availableStarts
}
