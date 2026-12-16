import {
  Alert,
  Button,
  Container,
  NativeSelect,
  Paper,
  Stack,
  Text,
  TextInput,
  Textarea,
  Title,
} from '@mantine/core'
import { useEffect, useState, type FormEvent } from 'react'
import {
  adminBookingsList,
  adminMeetingTypesCreate,
  publicMeetingTypesList,
  type Booking,
  type MeetingType,
} from '../generated/api'
import { formatMoscowDateTime } from '../lib/moscow-time'

const durationOptions = Array.from({ length: 12 }, (_, index) => String((index + 1) * 15))
const allMeetingTypesValue = 'all'

function OwnerPage() {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [durationMinutes, setDurationMinutes] = useState('30')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [meetingTypes, setMeetingTypes] = useState<MeetingType[]>([])
  const [meetingTypesState, setMeetingTypesState] = useState<'loading' | 'loaded' | 'error'>(
    'loading',
  )
  const [meetingTypesRequestNumber, setMeetingTypesRequestNumber] = useState(0)
  const [bookings, setBookings] = useState<Booking[]>([])
  const [bookingsState, setBookingsState] = useState<'loading' | 'loaded' | 'error'>('loading')
  const [bookingsRequestNumber, setBookingsRequestNumber] = useState(0)
  const [selectedMeetingTypeId, setSelectedMeetingTypeId] = useState(allMeetingTypesValue)

  useEffect(() => {
    let isCurrentRequest = true

    async function loadMeetingTypes() {
      setMeetingTypesState('loading')

      try {
        const response = await publicMeetingTypesList()
        if (response.status !== 200) {
          throw new Error('Meeting types request failed')
        }

        if (isCurrentRequest) {
          setMeetingTypes((currentMeetingTypes) => {
            const mergedMeetingTypes = new Map(
              response.data.map((meetingType) => [meetingType.id, meetingType]),
            )

            for (const meetingType of currentMeetingTypes) {
              if (!mergedMeetingTypes.has(meetingType.id)) {
                mergedMeetingTypes.set(meetingType.id, meetingType)
              }
            }

            return [...mergedMeetingTypes.values()]
          })
          setMeetingTypesState('loaded')
        }
      } catch {
        if (isCurrentRequest) {
          setMeetingTypesState('error')
        }
      }
    }

    void loadMeetingTypes()

    return () => {
      isCurrentRequest = false
    }
  }, [meetingTypesRequestNumber])

  useEffect(() => {
    let isCurrentRequest = true

    async function loadBookings() {
      setBookingsState('loading')

      try {
        const response = await adminBookingsList()
        if (response.status !== 200) {
          throw new Error('Bookings request failed')
        }

        if (isCurrentRequest) {
          setBookings(response.data)
          setBookingsState('loaded')
        }
      } catch {
        if (isCurrentRequest) {
          setBookingsState('error')
        }
      }
    }

    void loadBookings()

    return () => {
      isCurrentRequest = false
    }
  }, [bookingsRequestNumber])

  function retryMeetingTypes() {
    setMeetingTypesState('loading')
    setMeetingTypesRequestNumber((currentRequestNumber) => currentRequestNumber + 1)
  }

  function retryBookings() {
    setBookingsState('loading')
    setBookingsRequestNumber((currentRequestNumber) => currentRequestNumber + 1)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (isSubmitting) {
      return
    }

    const trimmedName = name.trim()
    const trimmedDescription = description.trim()
    const clientErrors: Record<string, string> = {}

    if (trimmedName.length < 1 || trimmedName.length > 100) {
      clientErrors.name = 'Название должно содержать от 1 до 100 символов'
    }

    if (trimmedDescription.length > 1000) {
      clientErrors.description = 'Описание не должно превышать 1000 символов'
    }

    if (Object.keys(clientErrors).length > 0) {
      setFieldErrors(clientErrors)
      setFormError('')
      return
    }

    setFieldErrors({})
    setFormError('')
    setIsSubmitting(true)

    try {
      const response = await adminMeetingTypesCreate({
        name,
        ...(description ? { description } : {}),
        durationMinutes: Number(durationMinutes),
      })

      if (response.status === 201) {
        setMeetingTypes((currentMeetingTypes) => {
          const existingIndex = currentMeetingTypes.findIndex(
            (meetingType) => meetingType.id === response.data.id,
          )

          if (existingIndex === -1) {
            return [...currentMeetingTypes, response.data]
          }

          return currentMeetingTypes.map((meetingType) =>
            meetingType.id === response.data.id ? response.data : meetingType,
          )
        })
        setMeetingTypesState('loaded')
        setName('')
        setDescription('')
        setDurationMinutes('30')
        return
      }

      const fieldNames = new Set(['name', 'description', 'durationMinutes'])
      const nextFieldErrors: Record<string, string> = {}
      let unexpectedError = ''
      for (const detail of response.data.details) {
        if (fieldNames.has(detail.field)) {
          nextFieldErrors[detail.field] = detail.message
        } else {
          unexpectedError = detail.message
        }
      }
      setFieldErrors(nextFieldErrors)
      setFormError(
        unexpectedError || (response.data.details.length === 0 ? response.data.message : ''),
      )
    } catch {
      setFormError('Не удалось создать тип встречи. Повторите попытку.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const meetingTypeFilterOptions = [
    { value: allMeetingTypesValue, label: 'Все типы' },
    ...meetingTypes.map((meetingType) => ({ value: meetingType.id, label: meetingType.name })),
  ]
  const visibleBookings =
    selectedMeetingTypeId === allMeetingTypesValue
      ? bookings
      : bookings.filter((booking) => booking.meetingTypeId === selectedMeetingTypeId)

  return (
    <Container size="sm" py="xl">
      <Paper withBorder p="xl" radius="lg">
        <Stack gap="md">
          <Title order={1}>Создание типа встречи</Title>

          <form noValidate onSubmit={handleSubmit}>
            <Stack gap="md">
              <TextInput
                label="Название"
                value={name}
                onChange={(event) => setName(event.currentTarget.value)}
                error={fieldErrors.name}
              />
              <Textarea
                label="Описание"
                value={description}
                onChange={(event) => setDescription(event.currentTarget.value)}
                error={fieldErrors.description}
              />
              <NativeSelect
                label="Длительность, минут"
                data={durationOptions}
                value={durationMinutes}
                onChange={(event) => setDurationMinutes(event.currentTarget.value)}
                error={fieldErrors.durationMinutes}
              />
              <Button type="submit" loading={isSubmitting}>
                Создать тип встречи
              </Button>
            </Stack>
          </form>

          {formError && (
            <Alert color="red" role="alert">
              {formError}
            </Alert>
          )}

          <Stack component="section" aria-labelledby="meeting-types-heading" gap="sm">
            <Title id="meeting-types-heading" order={2}>
              Типы встреч
            </Title>

            {meetingTypesState === 'loading' && <Text role="status">Загружаем типы встреч…</Text>}

            {meetingTypesState === 'error' && (
              <Alert color="red" role="alert" title="Не удалось загрузить Типы встреч">
                <Stack gap="sm" align="flex-start">
                  <Text>Проверьте соединение и попробуйте ещё раз.</Text>
                  <Button onClick={retryMeetingTypes}>Повторить загрузку Типов встреч</Button>
                </Stack>
              </Alert>
            )}

            {meetingTypesState === 'loaded' && meetingTypes.length === 0 && (
              <Text role="status">Типов встреч пока нет.</Text>
            )}

            {meetingTypes.length > 0 && (
              <Stack
                component="ul"
                aria-labelledby="meeting-types-heading"
                gap="sm"
                style={{ listStyle: 'none', margin: 0, padding: 0 }}
              >
                {meetingTypes.map((meetingType) => (
                  <Paper key={meetingType.id} component="li" withBorder p="md" radius="md">
                    <Stack gap="xs">
                      <Text fw={600}>{meetingType.name}</Text>
                      <Text c="dimmed">{meetingType.durationMinutes} минут</Text>
                      {meetingType.description && <Text>{meetingType.description}</Text>}
                    </Stack>
                  </Paper>
                ))}
              </Stack>
            )}
          </Stack>

          <Stack gap="sm">
            <Title order={2}>Предстоящие записи</Title>

            {bookingsState === 'loaded' && (
              <NativeSelect
                label="Тип встречи"
                data={meetingTypeFilterOptions}
                value={selectedMeetingTypeId}
                onChange={(event) => setSelectedMeetingTypeId(event.currentTarget.value)}
              />
            )}

            {bookingsState === 'loading' && <Text role="status">Загружаем записи…</Text>}

            {bookingsState === 'error' && (
              <Alert color="red" role="alert" title="Не удалось загрузить записи">
                <Stack gap="sm" align="flex-start">
                  <Text>Проверьте соединение и попробуйте ещё раз.</Text>
                  <Button onClick={retryBookings}>Повторить загрузку записей</Button>
                </Stack>
              </Alert>
            )}

            {bookingsState === 'loaded' && bookings.length === 0 && (
              <Text role="status">Предстоящих записей пока нет.</Text>
            )}

            {bookingsState === 'loaded' && bookings.length > 0 && visibleBookings.length === 0 && (
              <Stack gap="sm" align="flex-start">
                <Text role="status">Предстоящих записей выбранного типа встречи пока нет.</Text>
                <Button onClick={() => setSelectedMeetingTypeId(allMeetingTypesValue)}>
                  Показать все записи
                </Button>
              </Stack>
            )}

            {bookingsState === 'loaded' &&
              visibleBookings.map((booking) => (
                <Paper key={booking.id} withBorder p="md" radius="md">
                  <Stack gap="xs">
                    <Text fw={600}>{booking.meetingTypeName}</Text>
                    <Text>{booking.durationMinutes} минут</Text>
                    <Text>Начало: {formatMoscowDateTime(booking.startsAt)}</Text>
                    <Text>Окончание: {formatMoscowDateTime(booking.endsAt)}</Text>
                    <Text c="dimmed">
                      {booking.guestName}, {booking.guestEmail}
                    </Text>
                  </Stack>
                </Paper>
              ))}
          </Stack>
        </Stack>
      </Paper>
    </Container>
  )
}

export default OwnerPage
