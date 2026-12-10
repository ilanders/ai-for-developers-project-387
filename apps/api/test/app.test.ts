import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { FastifyInstance } from 'fastify'
import { buildApp } from '../src/app.js'

const FIXED_NOW = new Date('2026-12-11T10:15:00+03:00')

type TestBookingInput = {
  meetingTypeId: string
  startsAt: string
  guestName: string
  guestEmail: string
}

async function addMeetingType(app: FastifyInstance, name: string, durationMinutes: number) {
  const response = await app.inject({
    method: 'POST',
    url: '/api/admin/meeting-types',
    payload: { name, durationMinutes },
  })

  assert.equal(response.statusCode, 201)
  return response.json()
}

function createBooking(app: FastifyInstance, payload: TestBookingInput) {
  return app.inject({
    method: 'POST',
    url: '/api/public/bookings',
    payload,
  })
}

describe('GET /health', () => {
  it('returns an OK status', async () => {
    const app = buildApp()

    try {
      const response = await app.inject({
        method: 'GET',
        url: '/health',
      })

      assert.equal(response.statusCode, 200)
      assert.deepEqual(response.json(), { status: 'ok' })
    } finally {
      await app.close()
    }
  })
})

describe('POST /api/admin/meeting-types', () => {
  it('creates a normalized meeting type and returns it', async () => {
    const app = buildApp()

    try {
      const response = await app.inject({
        method: 'POST',
        url: '/api/admin/meeting-types',
        payload: {
          name: '  Консультация  ',
          description: '  Обсуждение задачи  ',
          durationMinutes: 45,
        },
      })

      assert.equal(response.statusCode, 201)
      const { id, ...meetingType } = response.json()
      assert.match(id, /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i)
      assert.deepEqual(meetingType, {
        name: 'Консультация',
        description: 'Обсуждение задачи',
        durationMinutes: 45,
      })
    } finally {
      await app.close()
    }
  })

  it('omits a blank description after trimming', async () => {
    const app = buildApp()

    try {
      const response = await app.inject({
        method: 'POST',
        url: '/api/admin/meeting-types',
        payload: {
          name: 'Консультация',
          description: '   ',
          durationMinutes: 45,
        },
      })

      assert.equal(response.statusCode, 201)
      const { id, ...meetingType } = response.json()
      assert.match(id, /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i)
      assert.deepEqual(meetingType, {
        name: 'Консультация',
        durationMinutes: 45,
      })
    } finally {
      await app.close()
    }
  })

  it('rejects duplicate names without regard to case', async () => {
    const app = buildApp()

    try {
      await app.inject({
        method: 'POST',
        url: '/api/admin/meeting-types',
        payload: {
          name: 'Консультация',
          durationMinutes: 45,
        },
      })

      const response = await app.inject({
        method: 'POST',
        url: '/api/admin/meeting-types',
        payload: {
          name: '  консультация ',
          durationMinutes: 60,
        },
      })

      assert.equal(response.statusCode, 422)
      assert.deepEqual(response.json(), {
        code: 'VALIDATION_ERROR',
        message: 'Проверьте введённые данные',
        details: [
          {
            field: 'name',
            message: 'Тип встречи с таким названием уже существует',
          },
        ],
      })
    } finally {
      await app.close()
    }
  })

  it('returns field errors for invalid name, description, and duration', async () => {
    const app = buildApp()

    try {
      const response = await app.inject({
        method: 'POST',
        url: '/api/admin/meeting-types',
        payload: {
          name: '   ',
          description: 'x'.repeat(1001),
          durationMinutes: 16,
        },
      })

      assert.equal(response.statusCode, 422)
      assert.deepEqual(response.json(), {
        code: 'VALIDATION_ERROR',
        message: 'Проверьте введённые данные',
        details: [
          {
            field: 'name',
            message: 'Название должно содержать от 1 до 100 символов',
          },
          {
            field: 'description',
            message: 'Описание не должно превышать 1000 символов',
          },
          {
            field: 'durationMinutes',
            message: 'Длительность должна быть от 15 до 180 минут с шагом 15 минут',
          },
        ],
      })
    } finally {
      await app.close()
    }
  })

  it('rejects a name longer than 100 characters after trimming', async () => {
    const app = buildApp()

    try {
      const response = await app.inject({
        method: 'POST',
        url: '/api/admin/meeting-types',
        payload: {
          name: 'x'.repeat(101),
          durationMinutes: 45,
        },
      })

      assert.equal(response.statusCode, 422)
      assert.equal(response.json().details[0].field, 'name')
    } finally {
      await app.close()
    }
  })

  it('returns contract-shaped validation errors for malformed request fields', async () => {
    const app = buildApp()

    try {
      const response = await app.inject({
        method: 'POST',
        url: '/api/admin/meeting-types',
        payload: {
          name: 'Консультация',
          durationMinutes: '45',
        },
      })

      assert.equal(response.statusCode, 422)
      assert.deepEqual(response.json(), {
        code: 'VALIDATION_ERROR',
        message: 'Проверьте введённые данные',
        details: [
          {
            field: 'durationMinutes',
            message: 'Проверьте поле «durationMinutes»',
          },
        ],
      })
    } finally {
      await app.close()
    }
  })

  it('keeps malformed JSON as a client error', async () => {
    const app = buildApp()

    try {
      const response = await app.inject({
        method: 'POST',
        url: '/api/admin/meeting-types',
        headers: {
          'content-type': 'application/json',
        },
        payload: '{',
      })

      assert.equal(response.statusCode, 400)
      assert.deepEqual(response.json(), {
        code: 'INVALID_REQUEST',
        message: 'Некорректный запрос',
      })
    } finally {
      await app.close()
    }
  })
})

describe('GET /api/public/meeting-types', () => {
  it('returns meeting types in creation order, or an empty list when none exist', async () => {
    const app = buildApp()

    try {
      const emptyResponse = await app.inject({
        method: 'GET',
        url: '/api/public/meeting-types',
      })

      assert.equal(emptyResponse.statusCode, 200)
      assert.deepEqual(emptyResponse.json(), [])

      const firstMeetingTypeResponse = await app.inject({
        method: 'POST',
        url: '/api/admin/meeting-types',
        payload: {
          name: 'Консультация',
          description: 'Обсуждение задачи',
          durationMinutes: 45,
        },
      })
      const secondMeetingTypeResponse = await app.inject({
        method: 'POST',
        url: '/api/admin/meeting-types',
        payload: {
          name: 'Знакомство',
          durationMinutes: 30,
        },
      })

      const response = await app.inject({
        method: 'GET',
        url: '/api/public/meeting-types',
      })

      assert.equal(response.statusCode, 200)
      assert.deepEqual(response.json(), [
        firstMeetingTypeResponse.json(),
        secondMeetingTypeResponse.json(),
      ])
    } finally {
      await app.close()
    }
  })
})

describe('GET /api/public/meeting-types/:meetingTypeId/availability', () => {
  it('returns weekday starts in the 14-day Moscow window, excluding elapsed starts', async () => {
    const now = new Date('2026-12-11T10:15:00+03:00')
    const app = buildApp({ now: () => now })

    try {
      const meetingTypeResponse = await app.inject({
        method: 'POST',
        url: '/api/admin/meeting-types',
        payload: {
          name: 'Длинная встреча',
          durationMinutes: 180,
        },
      })
      const meetingTypeId = meetingTypeResponse.json().id

      const response = await app.inject({
        method: 'GET',
        url: `/api/public/meeting-types/${meetingTypeId}/availability`,
      })

      assert.equal(response.statusCode, 200)
      const { meetingTypeId: responseMeetingTypeId, availableStarts } = response.json()
      assert.equal(responseMeetingTypeId, meetingTypeId)
      assert.equal(availableStarts.length, 29)
      assert.deepEqual(availableStarts.slice(0, 2), [
        '2026-12-11T12:00:00+03:00',
        '2026-12-11T15:00:00+03:00',
      ])
      assert.equal(availableStarts.at(-1), '2026-12-24T15:00:00+03:00')
      assert.ok(availableStarts.includes('2026-12-14T09:00:00+03:00'))
      assert.ok(availableStarts.includes('2026-12-14T15:00:00+03:00'))
      assert.ok(!availableStarts.includes('2026-12-14T18:00:00+03:00'))
      assert.ok(!availableStarts.some((startsAt: string) => startsAt.startsWith('2026-12-12')))
      assert.ok(!availableStarts.some((startsAt: string) => startsAt.startsWith('2026-12-13')))
      assert.ok(!availableStarts.some((startsAt: string) => startsAt.startsWith('2026-12-25')))
      assert.ok(availableStarts.every((startsAt: string) => startsAt.endsWith('+03:00')))
    } finally {
      await app.close()
    }
  })

  it('returns a contract error when the meeting type does not exist', async () => {
    const app = buildApp()

    try {
      const response = await app.inject({
        method: 'GET',
        url: '/api/public/meeting-types/550e8400-e29b-41d4-a716-446655440000/availability',
      })

      assert.equal(response.statusCode, 404)
      assert.deepEqual(response.json(), {
        code: 'NOT_FOUND',
        message: 'Тип встречи не найден',
      })
    } finally {
      await app.close()
    }
  })
})

describe('POST /api/public/bookings', () => {
  for (const guestEmail of [
    'a..b@example.com',
    '.ab@example.com',
    'ab.@example.com',
    'ab@example',
  ]) {
    it(`rejects the malformed email ${guestEmail} after trimming`, async (t) => {
      const app = buildApp({ now: () => FIXED_NOW })
      t.after(() => app.close())
      const meetingType = await addMeetingType(app, 'Консультация', 45)

      const response = await createBooking(app, {
        meetingTypeId: meetingType.id,
        startsAt: '2026-12-11T12:00:00+03:00',
        guestName: 'Анна',
        guestEmail: `  ${guestEmail}  `,
      })

      assert.equal(response.statusCode, 422)
      assert.equal(response.json().code, 'VALIDATION_ERROR')
      assert.deepEqual(response.json().details, [
        { field: 'guestEmail', message: 'Укажите корректный email' },
      ])
    })
  }

  it('returns field-specific errors for invalid trimmed guest contacts', async () => {
    const app = buildApp({ now: () => new Date('2026-12-11T10:15:00+03:00') })

    try {
      const meetingTypeResponse = await app.inject({
        method: 'POST',
        url: '/api/admin/meeting-types',
        payload: {
          name: 'Консультация',
          durationMinutes: 45,
        },
      })

      const response = await app.inject({
        method: 'POST',
        url: '/api/public/bookings',
        payload: {
          meetingTypeId: meetingTypeResponse.json().id,
          startsAt: '2026-12-11T12:00:00+03:00',
          guestName: '   ',
          guestEmail: 'a@.example.com',
        },
      })

      assert.equal(response.statusCode, 422)
      assert.deepEqual(response.json(), {
        code: 'VALIDATION_ERROR',
        message: 'Проверьте введённые данные',
        details: [
          {
            field: 'guestName',
            message: 'Имя должно содержать от 1 до 100 символов',
          },
          {
            field: 'guestEmail',
            message: 'Укажите корректный email',
          },
        ],
      })
    } finally {
      await app.close()
    }
  })

  it('returns not found when the selected meeting type does not exist', async () => {
    const app = buildApp()

    try {
      const response = await app.inject({
        method: 'POST',
        url: '/api/public/bookings',
        payload: {
          meetingTypeId: '550e8400-e29b-41d4-a716-446655440000',
          startsAt: '2026-12-11T12:00:00+03:00',
          guestName: 'Анна',
          guestEmail: 'anna@example.com',
        },
      })

      assert.equal(response.statusCode, 404)
      assert.deepEqual(response.json(), {
        code: 'NOT_FOUND',
        message: 'Тип встречи не найден',
      })
    } finally {
      await app.close()
    }
  })

  it('creates a normalized booking snapshot with Moscow timestamps', async () => {
    const now = new Date('2026-12-11T10:15:00+03:00')
    const app = buildApp({ now: () => now })

    try {
      const meetingTypeResponse = await app.inject({
        method: 'POST',
        url: '/api/admin/meeting-types',
        payload: {
          name: 'Консультация',
          durationMinutes: 45,
        },
      })
      const meetingTypeId = meetingTypeResponse.json().id

      const response = await app.inject({
        method: 'POST',
        url: '/api/public/bookings',
        payload: {
          meetingTypeId,
          startsAt: '2026-12-11T12:00:00+03:00',
          guestName: '  Анна  ',
          guestEmail: '  Anna@Example.com  ',
        },
      })

      assert.equal(response.statusCode, 201)
      const { id, ...booking } = response.json()
      assert.match(id, /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i)
      assert.deepEqual(booking, {
        meetingTypeId,
        meetingTypeName: 'Консультация',
        durationMinutes: 45,
        startsAt: '2026-12-11T12:00:00+03:00',
        endsAt: '2026-12-11T12:45:00+03:00',
        guestName: 'Анна',
        guestEmail: 'Anna@Example.com',
      })
    } finally {
      await app.close()
    }
  })

  it('returns a conflict without another guest’s data when a start is unavailable', async () => {
    const app = buildApp({ now: () => FIXED_NOW })

    try {
      const meetingType = await addMeetingType(app, 'Консультация', 45)
      const payload = {
        meetingTypeId: meetingType.id,
        startsAt: '2026-12-11T12:00:00+03:00',
        guestName: 'Анна',
        guestEmail: 'anna@example.com',
      }

      assert.equal((await createBooking(app, payload)).statusCode, 201)

      const duplicateResponse = await createBooking(app, {
        ...payload,
        guestName: 'Борис',
        guestEmail: 'boris@example.com',
      })

      assert.equal(duplicateResponse.statusCode, 409)
      assert.deepEqual(duplicateResponse.json(), {
        code: 'SLOT_UNAVAILABLE',
        message:
          'Выбранное время больше недоступно. Обновите список доступного времени и выберите другой вариант',
      })
    } finally {
      await app.close()
    }
  })

  it('rejects elapsed or otherwise unavailable starts', async () => {
    const app = buildApp({ now: () => FIXED_NOW })

    try {
      const meetingType = await addMeetingType(app, 'Консультация', 45)

      for (const startsAt of ['2026-12-11T09:00:00+03:00', '2026-12-11T12:15:00+03:00']) {
        const response = await createBooking(app, {
          meetingTypeId: meetingType.id,
          startsAt,
          guestName: 'Анна',
          guestEmail: 'anna@example.com',
        })

        assert.equal(response.statusCode, 409)
        assert.equal(response.json().code, 'SLOT_UNAVAILABLE')
      }
    } finally {
      await app.close()
    }
  })

  it('only books the exact offered start when RFC 3339 includes fractional seconds', async (t) => {
    const app = buildApp({ now: () => FIXED_NOW })
    t.after(() => app.close())
    const meetingType = await addMeetingType(app, 'Консультация', 45)
    const payload = {
      meetingTypeId: meetingType.id,
      guestName: 'Анна',
      guestEmail: 'anna@example.com',
    }

    const unavailable = await createBooking(app, {
      ...payload,
      startsAt: '2026-12-11T12:00:00.0001+03:00',
    })
    assert.equal(unavailable.statusCode, 409)
    assert.equal(unavailable.json().code, 'SLOT_UNAVAILABLE')

    const exactStart = await createBooking(app, {
      ...payload,
      startsAt: '2026-12-11t12:00:00.0000+03:00',
    })
    assert.equal(exactStart.statusCode, 201)
    assert.equal(exactStart.json().startsAt, '2026-12-11T12:00:00+03:00')
  })

  it('prevents cross-type overlaps while allowing adjacent intervals', async () => {
    const app = buildApp({ now: () => FIXED_NOW })

    try {
      const longMeeting = await addMeetingType(app, 'Консультация', 45)
      const shortMeeting = await addMeetingType(app, 'Короткая встреча', 30)
      const quarterHourMeeting = await addMeetingType(app, 'Короткий звонок', 15)

      assert.equal(
        (
          await createBooking(app, {
            meetingTypeId: longMeeting.id,
            startsAt: '2026-12-11T12:00:00+03:00',
            guestName: 'Анна',
            guestEmail: 'anna@example.com',
          })
        ).statusCode,
        201,
      )

      const overlappingResponse = await createBooking(app, {
        meetingTypeId: shortMeeting.id,
        startsAt: '2026-12-11T12:30:00+03:00',
        guestName: 'Борис',
        guestEmail: 'boris@example.com',
      })
      assert.equal(overlappingResponse.statusCode, 409)

      const adjacentResponse = await createBooking(app, {
        meetingTypeId: quarterHourMeeting.id,
        startsAt: '2026-12-11T12:45:00+03:00',
        guestName: 'Вера',
        guestEmail: 'vera@example.com',
      })
      assert.equal(adjacentResponse.statusCode, 201)
    } finally {
      await app.close()
    }
  })

  it('allows only one simultaneous booking for overlapping requests', async () => {
    const app = buildApp({ now: () => FIXED_NOW })

    try {
      const meetingType = await addMeetingType(app, 'Консультация', 45)
      const responses = await Promise.all(
        Array.from({ length: 5 }, (_, index) =>
          createBooking(app, {
            meetingTypeId: meetingType.id,
            startsAt: '2026-12-11T12:00:00+03:00',
            guestName: `Гость ${index}`,
            guestEmail: `guest${index}@example.com`,
          }),
        ),
      )

      assert.equal(responses.filter(({ statusCode }) => statusCode === 201).length, 1)
      const conflicts = responses.filter(({ statusCode }) => statusCode === 409)
      assert.equal(conflicts.length, 4)
      assert.ok(
        conflicts.every(
          ({ json }) =>
            Object.keys(json()).sort().join(',') === 'code,message' &&
            json().code === 'SLOT_UNAVAILABLE',
        ),
      )
    } finally {
      await app.close()
    }
  })
})

describe('GET /api/public/meeting-types/:meetingTypeId/availability with bookings', () => {
  it('filters starts overlapping bookings of every meeting type', async () => {
    const app = buildApp({ now: () => FIXED_NOW })

    try {
      const longMeeting = await addMeetingType(app, 'Консультация', 45)
      const shortMeeting = await addMeetingType(app, 'Короткая встреча', 30)
      const bookingResponse = await createBooking(app, {
        meetingTypeId: longMeeting.id,
        startsAt: '2026-12-11T12:00:00+03:00',
        guestName: 'Анна',
        guestEmail: 'anna@example.com',
      })
      assert.equal(bookingResponse.statusCode, 201)

      const response = await app.inject({
        method: 'GET',
        url: `/api/public/meeting-types/${shortMeeting.id}/availability`,
      })
      const { availableStarts } = response.json()

      assert.equal(response.statusCode, 200)
      assert.ok(!availableStarts.includes('2026-12-11T12:00:00+03:00'))
      assert.ok(!availableStarts.includes('2026-12-11T12:30:00+03:00'))
      assert.ok(availableStarts.includes('2026-12-11T13:00:00+03:00'))
    } finally {
      await app.close()
    }
  })
})

describe('GET /api/admin/bookings', () => {
  it('returns upcoming bookings of all meeting types sorted by start, or an empty list', async () => {
    let now = new Date('2026-12-11T09:00:00+03:00')
    const app = buildApp({ now: () => now })

    try {
      const consultation = await app.inject({
        method: 'POST',
        url: '/api/admin/meeting-types',
        payload: { name: 'Консультация', durationMinutes: 45 },
      })
      const introduction = await app.inject({
        method: 'POST',
        url: '/api/admin/meeting-types',
        payload: { name: 'Знакомство', durationMinutes: 30 },
      })

      await app.inject({
        method: 'POST',
        url: '/api/public/bookings',
        payload: {
          meetingTypeId: consultation.json().id,
          startsAt: '2026-12-11T12:00:00+03:00',
          guestName: 'Анна',
          guestEmail: 'anna@example.com',
        },
      })
      await app.inject({
        method: 'POST',
        url: '/api/public/bookings',
        payload: {
          meetingTypeId: introduction.json().id,
          startsAt: '2026-12-11T10:00:00+03:00',
          guestName: 'Борис',
          guestEmail: 'boris@example.com',
        },
      })

      const response = await app.inject({ method: 'GET', url: '/api/admin/bookings' })

      assert.equal(response.statusCode, 200)
      const bookings = response.json()
      assert.deepEqual(
        bookings.map(({ meetingTypeName, startsAt, guestName }: Record<string, string>) => ({
          meetingTypeName,
          startsAt,
          guestName,
        })),
        [
          {
            meetingTypeName: 'Знакомство',
            startsAt: '2026-12-11T10:00:00+03:00',
            guestName: 'Борис',
          },
          {
            meetingTypeName: 'Консультация',
            startsAt: '2026-12-11T12:00:00+03:00',
            guestName: 'Анна',
          },
        ],
      )

      now = new Date('2026-12-11T11:00:00+03:00')
      const laterResponse = await app.inject({ method: 'GET', url: '/api/admin/bookings' })
      assert.deepEqual(
        laterResponse.json().map(({ guestName }: { guestName: string }) => guestName),
        ['Анна'],
      )

      now = new Date('2026-12-11T13:00:00+03:00')
      const emptyResponse = await app.inject({ method: 'GET', url: '/api/admin/bookings' })
      assert.deepEqual(emptyResponse.json(), [])
    } finally {
      await app.close()
    }
  })
})

describe('POST /api/public/bookings time normalization', () => {
  it('rejects timestamps that do not use the Moscow offset', async () => {
    const app = buildApp({ now: () => new Date('2026-12-11T09:00:00+03:00') })

    try {
      const meetingTypeResponse = await app.inject({
        method: 'POST',
        url: '/api/admin/meeting-types',
        payload: { name: 'Консультация', durationMinutes: 45 },
      })

      for (const startsAt of ['2026-12-11T09:00:00Z', '2026-12-11T11:00:00+02:00']) {
        const response = await app.inject({
          method: 'POST',
          url: '/api/public/bookings',
          payload: {
            meetingTypeId: meetingTypeResponse.json().id,
            startsAt,
            guestName: 'Анна',
            guestEmail: 'anna@example.com',
          },
        })

        assert.equal(response.statusCode, 409, `startsAt=${startsAt}`)
        assert.equal(response.json().code, 'SLOT_UNAVAILABLE', `startsAt=${startsAt}`)
      }
    } finally {
      await app.close()
    }
  })
})
