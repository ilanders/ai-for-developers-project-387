import { randomUUID } from 'node:crypto'

export type MeetingType = {
  id: string
  name: string
  description?: string
  durationMinutes: number
}

export type MeetingTypeInput = {
  name: string
  description?: string
  durationMinutes: number
}

export type ValidationErrorDetail = {
  field: string
  message: string
}

export type CreateMeetingTypeResult =
  | { meetingType: MeetingType; errors?: never }
  | { meetingType?: never; errors: ValidationErrorDetail[] }

export function createMeetingType(
  meetingTypes: MeetingType[],
  input: MeetingTypeInput,
): CreateMeetingTypeResult {
  const name = input.name.trim()
  const description = input.description?.trim()
  const errors: ValidationErrorDetail[] = []

  if (name.length === 0 || name.length > 100) {
    errors.push({
      field: 'name',
      message: 'Название должно содержать от 1 до 100 символов',
    })
  } else if (
    meetingTypes.some((meetingType) => meetingType.name.toLowerCase() === name.toLowerCase())
  ) {
    errors.push({
      field: 'name',
      message: 'Тип встречи с таким названием уже существует',
    })
  }

  if (description && description.length > 1000) {
    errors.push({
      field: 'description',
      message: 'Описание не должно превышать 1000 символов',
    })
  }

  if (
    !Number.isInteger(input.durationMinutes) ||
    input.durationMinutes < 15 ||
    input.durationMinutes > 180 ||
    input.durationMinutes % 15 !== 0
  ) {
    errors.push({
      field: 'durationMinutes',
      message: 'Длительность должна быть от 15 до 180 минут с шагом 15 минут',
    })
  }

  if (errors.length > 0) {
    return { errors }
  }

  const meetingType: MeetingType = {
    id: randomUUID(),
    name,
    ...(description ? { description } : {}),
    durationMinutes: input.durationMinutes,
  }

  meetingTypes.push(meetingType)

  return { meetingType }
}
