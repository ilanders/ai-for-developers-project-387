import Fastify, { type FastifySchemaValidationError } from 'fastify'
import fastifyStatic from '@fastify/static'
import {
  createMeetingType,
  type MeetingType,
  type MeetingTypeInput,
  type ValidationErrorDetail,
} from './meeting-types/meeting-type-service.js'
import { getAvailableStarts } from './meeting-types/availability-service.js'
import { createBooking, type Booking, type CreateBookingInput } from './bookings/booking-service.js'

type AppOptions = {
  now?: () => Date
  staticRoot?: string
}

type RequestError = Error & {
  validation?: FastifySchemaValidationError[]
  statusCode?: number
}

function validationErrorResponse(details: ValidationErrorDetail[]) {
  return {
    code: 'VALIDATION_ERROR',
    message: 'Проверьте введённые данные',
    details,
  }
}

export function buildApp(options: AppOptions = {}) {
  const app = Fastify({
    logger: true,
    ajv: {
      customOptions: {
        coerceTypes: false,
      },
    },
  })
  const meetingTypes: MeetingType[] = []
  const bookings: Booking[] = []

  app.setErrorHandler<RequestError>((error, _request, reply) => {
    if (error.validation) {
      const details: ValidationErrorDetail[] = error.validation.map((validationError) => {
        const path = validationError.instancePath.split('/').filter(Boolean).at(-1)
        const field =
          path ??
          ('missingProperty' in validationError.params
            ? String(validationError.params.missingProperty)
            : 'body')

        return {
          field,
          message: `Проверьте поле «${field}»`,
        }
      })

      return reply.code(422).send(validationErrorResponse(details))
    }

    if (error.statusCode && error.statusCode < 500) {
      return reply.code(error.statusCode).send({
        code: 'INVALID_REQUEST',
        message: 'Некорректный запрос',
      })
    }

    app.log.error(error)
    return reply.code(500).send({
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Внутренняя ошибка сервера',
    })
  })

  app.get('/health', async () => ({ status: 'ok' }))

  app.post<{ Body: MeetingTypeInput }>(
    '/api/admin/meeting-types',
    {
      schema: {
        body: {
          type: 'object',
          additionalProperties: false,
          required: ['name', 'durationMinutes'],
          properties: {
            name: { type: 'string' },
            description: { type: 'string' },
            durationMinutes: { type: 'integer' },
          },
        },
      },
    },
    async (request, reply) => {
      const result = createMeetingType(meetingTypes, request.body)

      if (result.errors) {
        return reply.code(422).send(validationErrorResponse(result.errors))
      }

      return reply.code(201).send(result.meetingType)
    },
  )

  app.get('/api/public/meeting-types', async () => meetingTypes)

  app.post<{ Body: CreateBookingInput }>(
    '/api/public/bookings',
    {
      schema: {
        body: {
          type: 'object',
          additionalProperties: false,
          required: ['meetingTypeId', 'startsAt', 'guestName', 'guestEmail'],
          properties: {
            meetingTypeId: { type: 'string', format: 'uuid' },
            startsAt: { type: 'string', format: 'date-time' },
            guestName: { type: 'string' },
            guestEmail: { type: 'string' },
          },
        },
      },
    },
    async (request, reply) => {
      const meetingType = meetingTypes.find(({ id }) => id === request.body.meetingTypeId)

      if (!meetingType) {
        return reply.code(404).send({
          code: 'NOT_FOUND',
          message: 'Тип встречи не найден',
        })
      }

      const result = createBooking(
        bookings,
        meetingType,
        request.body,
        options.now?.() ?? new Date(),
      )

      if (result.errors) {
        return reply.code(422).send(validationErrorResponse(result.errors))
      }

      if (result.unavailable) {
        return reply.code(409).send({
          code: 'SLOT_UNAVAILABLE',
          message:
            'Выбранное время больше недоступно. Обновите список доступного времени и выберите другой вариант',
        })
      }

      return reply.code(201).send(result.booking)
    },
  )

  app.get('/api/admin/bookings', async () => {
    const now = (options.now?.() ?? new Date()).getTime()

    return bookings
      .filter((booking) => Date.parse(booking.startsAt) > now)
      .sort((first, second) => Date.parse(first.startsAt) - Date.parse(second.startsAt))
  })

  app.get<{ Params: { meetingTypeId: string } }>(
    '/api/public/meeting-types/:meetingTypeId/availability',
    {
      schema: {
        params: {
          type: 'object',
          additionalProperties: false,
          required: ['meetingTypeId'],
          properties: {
            meetingTypeId: { type: 'string', format: 'uuid' },
          },
        },
      },
    },
    async (request, reply) => {
      const meetingType = meetingTypes.find(({ id }) => id === request.params.meetingTypeId)

      if (!meetingType) {
        return reply.code(404).send({
          code: 'NOT_FOUND',
          message: 'Тип встречи не найден',
        })
      }

      return {
        meetingTypeId: meetingType.id,
        availableStarts: getAvailableStarts(meetingType, options.now?.() ?? new Date(), bookings),
      }
    },
  )

  if (options.staticRoot) {
    app.register(fastifyStatic, {
      root: options.staticRoot,
      prefix: '/',
    })

    app.setNotFoundHandler((request, reply) => {
      if (request.method === 'GET' && request.headers.accept?.includes('text/html')) {
        return reply.sendFile('index.html', { maxAge: 0, immutable: false })
      }

      return reply.code(404).send({
        code: 'NOT_FOUND',
        message: 'Маршрут не найден',
      })
    })
  }

  return app
}
