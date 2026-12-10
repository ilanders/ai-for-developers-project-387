import { randomUUID } from 'node:crypto'
import { getAvailableStarts } from '../meeting-types/availability-service.js'
import type { MeetingType } from '../meeting-types/meeting-type-service.js'

export type Booking = {
  id: string
  meetingTypeId: string
  meetingTypeName: string
  durationMinutes: number
  startsAt: string
  endsAt: string
  guestName: string
  guestEmail: string
}

export type CreateBookingInput = {
  meetingTypeId: string
  startsAt: string
  guestName: string
  guestEmail: string
}

type CreateBookingResult =
  | { booking: Booking; errors?: never; unavailable?: never }
  | { errors: { field: string; message: string }[]; booking?: never; unavailable?: never }
  | { unavailable: true; booking?: never; errors?: never }

const EMAIL_PATTERN =
  /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i
const MOSCOW_OFFSET_MILLISECONDS = 3 * 60 * 60 * 1000

function formatMoscowTimestamp(timestamp: number): string {
  const date = new Date(timestamp + MOSCOW_OFFSET_MILLISECONDS)
  const datePart = date.toISOString().slice(0, 10)
  const timePart = date.toISOString().slice(11, 19)

  return `${datePart}T${timePart}+03:00`
}

export function createBooking(
  bookings: Booking[],
  meetingType: MeetingType,
  input: CreateBookingInput,
  now: Date,
): CreateBookingResult {
  const guestName = input.guestName.trim()
  const guestEmail = input.guestEmail.trim()
  const errors: { field: string; message: string }[] = []

  if (guestName.length < 1 || guestName.length > 100) {
    errors.push({
      field: 'guestName',
      message: 'Имя должно содержать от 1 до 100 символов',
    })
  }

  if (guestEmail.length > 254) {
    errors.push({
      field: 'guestEmail',
      message: 'Email не должен превышать 254 символа',
    })
  } else if (!EMAIL_PATTERN.test(guestEmail)) {
    errors.push({
      field: 'guestEmail',
      message: 'Укажите корректный email',
    })
  }

  if (errors.length > 0) {
    return { errors }
  }

  const requestedStart = Date.parse(input.startsAt)
  // Date.parse truncates sub-millisecond digits. Offered starts have whole-second precision.
  const hasNonzeroFraction = /\.\d*[1-9]\d*\+03:00$/.test(input.startsAt)
  if (
    !Number.isFinite(requestedStart) ||
    !input.startsAt.endsWith('+03:00') ||
    hasNonzeroFraction
  ) {
    return { unavailable: true }
  }

  const matchingStart = getAvailableStarts(meetingType, now, bookings).find(
    (startsAt) => Date.parse(startsAt) === requestedStart,
  )

  if (!matchingStart) {
    return { unavailable: true }
  }

  const startsAtTimestamp = Date.parse(matchingStart)
  const endsAtTimestamp = startsAtTimestamp + meetingType.durationMinutes * 60 * 1000
  const booking: Booking = {
    id: randomUUID(),
    meetingTypeId: meetingType.id,
    meetingTypeName: meetingType.name,
    durationMinutes: meetingType.durationMinutes,
    startsAt: matchingStart,
    endsAt: formatMoscowTimestamp(endsAtTimestamp),
    guestName,
    guestEmail,
  }

  bookings.push(booking)

  return { booking }
}
