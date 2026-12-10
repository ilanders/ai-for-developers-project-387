import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { it } from 'node:test'
import { Ajv, type AnySchemaObject } from 'ajv'
import addFormats from 'ajv-formats'
import { parse } from 'yaml'
import { buildApp } from '../src/app.js'

type JsonContent = { content: { 'application/json': { schema: AnySchemaObject } } }
type Operation = {
  parameters: { name: string; in: string; schema: AnySchemaObject }[]
  requestBody?: JsonContent
  responses: Record<string, JsonContent>
}
type Contract = {
  paths: Record<string, Partial<Record<'get' | 'post', Operation>>>
  components: { schemas: Record<string, AnySchemaObject> }
}

const openApiUrl = new URL('../../../tsp-output/@typespec/openapi3/openapi.yaml', import.meta.url)
const contract: Contract = parse(readFileSync(openApiUrl, 'utf8'))
const validator = new Ajv({ allErrors: true })
addFormats.default(validator)
validator.addKeyword('components')
validator.addKeyword('example')

function assertSchema(schema: AnySchemaObject, value: unknown, context: string) {
  const valid = validator.validate({ ...schema, components: contract.components }, value)
  assert.ok(valid, `${context}: ${validator.errorsText()}`)
}

it('serves every OpenAPI operation and documented response', async (t) => {
  const app = buildApp({ now: () => new Date('2026-12-11T10:15:00+03:00') })
  t.after(() => app.close())

  const exercisedResponses = new Set<string>()

  async function request(
    method: 'GET' | 'POST',
    path: string,
    status: number,
    {
      params = {},
      payload,
    }: {
      params?: Record<string, string>
      payload?: Record<string, unknown>
    } = {},
  ) {
    const operation = contract.paths[path]?.[method === 'GET' ? 'get' : 'post']
    const context = `${method} ${path} → ${status}`
    assert.ok(operation, `Missing OpenAPI operation for ${context}`)
    const responseContent = operation.responses[status]?.content['application/json']
    assert.ok(responseContent, `Missing OpenAPI response for ${context}`)

    const pathParameters = operation.parameters.filter((parameter) => parameter.in === 'path')
    assert.deepEqual(Object.keys(params).sort(), pathParameters.map(({ name }) => name).sort())
    const requestContent = operation.requestBody?.content['application/json']
    assert.equal(Boolean(payload), Boolean(requestContent), `Request body for ${context}`)

    let url = path
    for (const { name, schema } of pathParameters) {
      const value = params[name]
      assert.ok(value !== undefined, `Missing ${name} for ${context}`)
      if (status !== 422) {
        assertSchema(schema, value, `${context} path parameter ${name}`)
      }
      url = url.replace(`{${name}}`, encodeURIComponent(value))
    }
    if (requestContent && status !== 422) {
      assertSchema(requestContent.schema, payload, `${context} request body`)
    }

    const response = await app.inject({ method, url, ...(payload && { payload }) })
    assert.equal(response.statusCode, status, context)
    assert.match(String(response.headers['content-type']), /^application\/json(?:;|$)/, context)
    assertSchema(responseContent.schema, response.json(), `${context} response body`)
    exercisedResponses.add(context)
    return response
  }

  const meetingTypePayload = {
    name: 'Консультация',
    description: 'Обсуждение задачи',
    durationMinutes: 45,
  }
  const createdType = await request('POST', '/api/admin/meeting-types', 201, {
    payload: meetingTypePayload,
  })
  const { id: meetingTypeId } = createdType.json<{ id: string }>()
  await request('POST', '/api/admin/meeting-types', 422, {
    payload: { ...meetingTypePayload, durationMinutes: '45' },
  })
  await request('GET', '/api/public/meeting-types', 200)

  const availability = '/api/public/meeting-types/{meetingTypeId}/availability'
  const unknownMeetingTypeId = '550e8400-e29b-41d4-a716-446655440000'
  await request('GET', availability, 200, { params: { meetingTypeId } })
  await request('GET', availability, 404, { params: { meetingTypeId: unknownMeetingTypeId } })
  const invalidId = await request('GET', availability, 422, {
    params: { meetingTypeId: 'not-a-uuid' },
  })
  assert.deepEqual(invalidId.json(), {
    code: 'VALIDATION_ERROR',
    message: 'Проверьте введённые данные',
    details: [{ field: 'meetingTypeId', message: 'Проверьте поле «meetingTypeId»' }],
  })

  const bookingPayload = {
    meetingTypeId,
    startsAt: '2026-12-11T12:00:00+03:00',
    guestName: 'Анна',
    guestEmail: 'anna@example.com',
  }
  await request('POST', '/api/public/bookings', 201, { payload: bookingPayload })
  await request('POST', '/api/public/bookings', 409, {
    payload: { ...bookingPayload, guestName: 'Борис', guestEmail: 'boris@example.com' },
  })
  await request('POST', '/api/public/bookings', 404, {
    payload: { ...bookingPayload, meetingTypeId: unknownMeetingTypeId },
  })
  await request('POST', '/api/public/bookings', 422, {
    payload: { ...bookingPayload, guestEmail: 'not-an-email' },
  })
  await request('GET', '/api/admin/bookings', 200)

  const documentedResponses = Object.entries(contract.paths).flatMap(([path, operations]) =>
    Object.entries(operations).flatMap(([method, { responses }]) =>
      Object.keys(responses).map((status) => `${method.toUpperCase()} ${path} → ${status}`),
    ),
  )
  assert.deepEqual(exercisedResponses, new Set(documentedResponses))
})
