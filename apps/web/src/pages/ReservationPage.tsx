import {
  Alert,
  Button,
  Container,
  Paper,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
  Title,
  UnstyledButton,
} from '@mantine/core'
import { useEffect, useState, type FormEvent } from 'react'
import {
  publicBookingsCreate,
  publicMeetingTypesGetAvailability,
  publicMeetingTypesList,
  type Booking,
  type MeetingType,
} from '../generated/api'
import {
  formatMoscowDateButtonLabel,
  formatMoscowDateTime,
  formatMoscowTime,
  getMoscowDateKey,
} from '../lib/moscow-time'
import classes from './ReservationPage.module.css'

const EMAIL_PATTERN =
  /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i

function ReservationPage() {
  const [meetingTypes, setMeetingTypes] = useState<MeetingType[]>([])
  const [loadState, setLoadState] = useState<'loading' | 'loaded' | 'error'>('loading')
  const [requestNumber, setRequestNumber] = useState(0)
  const [selectedMeetingTypeId, setSelectedMeetingTypeId] = useState('')
  const [availabilityState, setAvailabilityState] = useState<
    'idle' | 'loading' | 'loaded' | 'error'
  >('idle')
  const [availableStarts, setAvailableStarts] = useState<string[]>([])
  const [selectedDate, setSelectedDate] = useState('')
  const [selectedStart, setSelectedStart] = useState('')
  const [availabilityRequestNumber, setAvailabilityRequestNumber] = useState(0)
  const [guestName, setGuestName] = useState('')
  const [guestEmail, setGuestEmail] = useState('')
  const [fieldErrors, setFieldErrors] = useState<{ guestName?: string; guestEmail?: string }>({})
  const [bookingError, setBookingError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [booking, setBooking] = useState<Booking | null>(null)

  useEffect(() => {
    let isCurrentRequest = true

    async function loadMeetingTypes() {
      setLoadState('loading')

      try {
        const response = await publicMeetingTypesList()
        if (response.status !== 200) {
          throw new Error('Meeting type list request failed')
        }

        if (isCurrentRequest) {
          setMeetingTypes(response.data)
          setLoadState('loaded')
        }
      } catch {
        if (isCurrentRequest) {
          setLoadState('error')
        }
      }
    }

    void loadMeetingTypes()

    return () => {
      isCurrentRequest = false
    }
  }, [requestNumber])

  useEffect(() => {
    if (!selectedMeetingTypeId) {
      return
    }

    let isCurrentRequest = true

    async function loadAvailability() {
      setAvailabilityState('loading')

      try {
        const response = await publicMeetingTypesGetAvailability(selectedMeetingTypeId)
        if (response.status !== 200 || !('availableStarts' in response.data)) {
          throw new Error('Meeting type availability request failed')
        }

        if (isCurrentRequest) {
          const starts = response.data.availableStarts
          const dates = starts.map(getMoscowDateKey).sort()
          setAvailableStarts(starts)
          setSelectedDate(dates[0] ?? '')
          setSelectedStart('')
          setAvailabilityState('loaded')
        }
      } catch {
        if (isCurrentRequest) {
          setAvailableStarts([])
          setSelectedDate('')
          setSelectedStart('')
          setAvailabilityState('error')
        }
      }
    }

    void loadAvailability()

    return () => {
      isCurrentRequest = false
    }
  }, [selectedMeetingTypeId, availabilityRequestNumber])

  function retryLoading() {
    setLoadState('loading')
    setRequestNumber((currentRequestNumber) => currentRequestNumber + 1)
  }

  function selectMeetingType(meetingTypeId: string) {
    setSelectedMeetingTypeId(meetingTypeId)
    setAvailabilityState('loading')
    setAvailableStarts([])
    setSelectedDate('')
    setSelectedStart('')
    setFieldErrors({})
    setBookingError('')
  }

  function retryAvailability() {
    setAvailabilityState('loading')
    setAvailabilityRequestNumber((currentRequestNumber) => currentRequestNumber + 1)
  }

  async function submitBooking(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selectedMeetingTypeId || !selectedStart || isSubmitting) {
      return
    }

    const trimmedName = guestName.trim()
    const trimmedEmail = guestEmail.trim()
    const clientErrors: { guestName?: string; guestEmail?: string } = {}

    if (trimmedName.length < 1 || trimmedName.length > 100) {
      clientErrors.guestName = 'Имя должно содержать от 1 до 100 символов'
    }

    if (trimmedEmail.length > 254) {
      clientErrors.guestEmail = 'Email не должен превышать 254 символа'
    } else if (!EMAIL_PATTERN.test(trimmedEmail)) {
      clientErrors.guestEmail = 'Укажите корректный email'
    }

    if (Object.keys(clientErrors).length > 0) {
      setFieldErrors(clientErrors)
      setBookingError('')
      return
    }

    setIsSubmitting(true)
    setFieldErrors({})
    setBookingError('')

    try {
      const response = await publicBookingsCreate({
        meetingTypeId: selectedMeetingTypeId,
        startsAt: selectedStart,
        guestName,
        guestEmail,
      })

      if (response.status === 201) {
        setBooking(response.data)
        return
      }

      if (response.status === 422) {
        const errors: { guestName?: string; guestEmail?: string } = {}
        let unhandledMessage = ''
        for (const detail of response.data.details) {
          if (detail.field === 'guestName' || detail.field === 'guestEmail') {
            errors[detail.field] = detail.message
          } else {
            unhandledMessage = detail.message
          }
        }
        setFieldErrors(errors)
        setBookingError(unhandledMessage)
        return
      }

      if (response.status === 409) {
        setBookingError(response.data.message)
        setSelectedStart('')
        setAvailabilityRequestNumber((currentRequestNumber) => currentRequestNumber + 1)
        return
      }

      setBookingError('Не удалось создать запись. Попробуйте ещё раз.')
    } catch {
      setBookingError('Не удалось создать запись. Проверьте соединение и попробуйте ещё раз.')
    } finally {
      setIsSubmitting(false)
    }
  }

  function restartBooking() {
    setBooking(null)
    setSelectedMeetingTypeId('')
    setAvailabilityState('idle')
    setAvailableStarts([])
    setSelectedDate('')
    setSelectedStart('')
    setGuestName('')
    setGuestEmail('')
    setFieldErrors({})
    setBookingError('')
  }

  const startsByDate = new Map<string, string[]>()
  for (const startsAt of availableStarts) {
    const date = getMoscowDateKey(startsAt)
    const startsForDate = startsByDate.get(date) ?? []
    startsForDate.push(startsAt)
    startsByDate.set(date, startsForDate)
  }

  const selectedDateStarts = startsByDate.get(selectedDate) ?? []

  return (
    <Container size="sm" py="xl">
      <Paper className={classes.bookingCard} withBorder p="xl" radius="lg">
        <Stack gap="xl">
          <Title order={1}>Запись на встречу</Title>

          {booking && (
            <Stack gap="sm" role="status">
              <Title order={2}>Запись подтверждена</Title>
              <Text>{booking.meetingTypeName}</Text>
              <Text>{formatMoscowDateTime(booking.startsAt)}</Text>
              <Text>{booking.guestName}</Text>
              <Text>{booking.guestEmail}</Text>
              <Button onClick={restartBooking}>Записаться ещё раз</Button>
            </Stack>
          )}

          {!booking && (
            <>
              {loadState === 'loading' && <Text role="status">Загружаем типы встреч…</Text>}

              {loadState === 'error' && (
                <Alert color="red" role="alert" title="Не удалось загрузить типы встреч">
                  <Stack gap="sm" align="flex-start">
                    <Text>Проверьте соединение и попробуйте ещё раз.</Text>
                    <Button onClick={retryLoading}>Повторить загрузку</Button>
                  </Stack>
                </Alert>
              )}

              {loadState === 'loaded' && meetingTypes.length === 0 && (
                <Text role="status">Пока нет доступных типов встреч. Загляните позже.</Text>
              )}

              {loadState === 'loaded' && meetingTypes.length > 0 && (
                <>
                  <section
                    className={classes.selectionSection}
                    aria-labelledby="meeting-type-title"
                  >
                    <Text id="meeting-type-title" className={classes.sectionLabel}>
                      Выберите тип встречи
                    </Text>
                    <SimpleGrid cols={{ base: 1, sm: 2 }}>
                      {meetingTypes.map((meetingType) => {
                        const isSelected = selectedMeetingTypeId === meetingType.id

                        return (
                          <UnstyledButton
                            key={meetingType.id}
                            type="button"
                            className={classes.meetingTypeCard}
                            data-selected={isSelected || undefined}
                            aria-pressed={isSelected}
                            disabled={isSubmitting}
                            onClick={() => selectMeetingType(meetingType.id)}
                          >
                            <span className={classes.meetingTypeContent}>
                              <Title component="span" order={2} size="h3">
                                {meetingType.name}
                              </Title>
                              {meetingType.description && (
                                <Text component="span">{meetingType.description}</Text>
                              )}
                              <Text component="span" c="dimmed">
                                {meetingType.durationMinutes} минут
                              </Text>
                            </span>
                          </UnstyledButton>
                        )
                      })}
                    </SimpleGrid>
                  </section>

                  {availabilityState === 'loading' && (
                    <Text role="status">Загружаем доступное время…</Text>
                  )}

                  {availabilityState === 'error' && (
                    <Alert color="red" role="alert" title="Не удалось загрузить доступное время">
                      <Stack gap="sm" align="flex-start">
                        <Text>Проверьте соединение и попробуйте ещё раз.</Text>
                        <Button onClick={retryAvailability}>Повторить загрузку времени</Button>
                      </Stack>
                    </Alert>
                  )}

                  {availabilityState === 'loaded' && availableStarts.length === 0 && (
                    <Text role="status">На ближайшие 14 дней свободного времени нет.</Text>
                  )}

                  {availabilityState === 'loaded' && availableStarts.length > 0 && (
                    <Stack gap="lg">
                      <section className={classes.selectionSection} aria-labelledby="date-title">
                        <Text id="date-title" className={classes.sectionLabel}>
                          Выберите дату
                        </Text>
                        <SimpleGrid cols={{ base: 2, sm: 3, md: 4 }} spacing="sm">
                          {[...startsByDate.keys()].sort().map((date) => {
                            const dateLabel = formatMoscowDateButtonLabel(date)
                            const isSelected = selectedDate === date

                            return (
                              <UnstyledButton
                                key={date}
                                type="button"
                                className={classes.dateButton}
                                data-selected={isSelected || undefined}
                                aria-pressed={isSelected}
                                disabled={isSubmitting}
                                onClick={() => {
                                  setSelectedDate(date)
                                  setSelectedStart('')
                                }}
                              >
                                <Text component="span" size="xs" className={classes.dateWeekday}>
                                  {dateLabel.weekday}
                                </Text>
                                <Text component="span" fw={600}>
                                  {dateLabel.dayAndMonth}
                                </Text>
                              </UnstyledButton>
                            )
                          })}
                        </SimpleGrid>
                        <Text size="sm" c="dimmed">
                          Показаны только даты со свободным временем
                        </Text>
                      </section>

                      <section className={classes.selectionSection} aria-labelledby="time-title">
                        <Text id="time-title" className={classes.sectionLabel}>
                          Выберите время
                        </Text>
                        <SimpleGrid cols={{ base: 3, sm: 4 }} spacing="sm">
                          {selectedDateStarts.map((startsAt) => {
                            const time = formatMoscowTime(startsAt)
                            const isSelected = selectedStart === startsAt

                            return (
                              <UnstyledButton
                                key={startsAt}
                                type="button"
                                className={classes.timeButton}
                                data-selected={isSelected || undefined}
                                aria-pressed={isSelected}
                                disabled={isSubmitting}
                                onClick={() => {
                                  setSelectedStart(startsAt)
                                  setBookingError('')
                                }}
                              >
                                {time}
                              </UnstyledButton>
                            )
                          })}
                        </SimpleGrid>
                      </section>
                    </Stack>
                  )}
                </>
              )}

              {bookingError && (
                <Alert color="red" role="alert" title="Не удалось создать запись">
                  {bookingError}
                </Alert>
              )}

              {!booking && selectedStart && (
                <form noValidate onSubmit={submitBooking}>
                  <Stack gap="sm">
                    <Title order={2}>Ваши контакты</Title>
                    <TextInput
                      label="Имя"
                      value={guestName}
                      required
                      disabled={isSubmitting}
                      error={fieldErrors.guestName}
                      onChange={(event) => {
                        setGuestName(event.currentTarget.value)
                        setFieldErrors((current) => ({ ...current, guestName: undefined }))
                      }}
                    />
                    <TextInput
                      label="Email"
                      type="email"
                      value={guestEmail}
                      required
                      disabled={isSubmitting}
                      error={fieldErrors.guestEmail}
                      onChange={(event) => {
                        setGuestEmail(event.currentTarget.value)
                        setFieldErrors((current) => ({ ...current, guestEmail: undefined }))
                      }}
                    />
                    <Button
                      type="submit"
                      fullWidth
                      disabled={isSubmitting || !selectedMeetingTypeId}
                    >
                      {isSubmitting ? 'Отправляем запись…' : 'Подтвердить запись'}
                    </Button>
                  </Stack>
                </form>
              )}
            </>
          )}
        </Stack>
      </Paper>
    </Container>
  )
}

export default ReservationPage
