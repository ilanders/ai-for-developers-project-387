import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../src/App'
import {
  publicBookingsCreate,
  publicMeetingTypesGetAvailability,
  publicMeetingTypesList,
} from '../src/generated/api'

vi.mock('../src/generated/api', () => ({
  publicBookingsCreate: vi.fn(),
  publicMeetingTypesGetAvailability: vi.fn(),
  publicMeetingTypesList: vi.fn(),
}))

const createBooking = vi.mocked(publicBookingsCreate)
const listMeetingTypes = vi.mocked(publicMeetingTypesList)
const getAvailability = vi.mocked(publicMeetingTypesGetAvailability)

function renderReservationPage() {
  window.history.replaceState({}, '', '/booking')
  return render(<App />)
}

function mockBookableMeeting() {
  listMeetingTypes.mockResolvedValue({
    data: [
      {
        id: '550e8400-e29b-41d4-a716-446655440000',
        name: 'Консультация',
        durationMinutes: 45,
      },
    ],
    status: 200,
    headers: new Headers(),
  })
  getAvailability.mockResolvedValue({
    data: {
      meetingTypeId: '550e8400-e29b-41d4-a716-446655440000',
      availableStarts: ['2026-12-11T12:00:00+03:00'],
    },
    status: 200,
    headers: new Headers(),
  })
}

describe('Guest meeting type list', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('creates a booking and shows its confirmation details', async () => {
    listMeetingTypes.mockResolvedValue({
      data: [
        {
          id: '550e8400-e29b-41d4-a716-446655440000',
          name: 'Консультация',
          durationMinutes: 45,
        },
      ],
      status: 200,
      headers: new Headers(),
    })
    getAvailability.mockResolvedValue({
      data: {
        meetingTypeId: '550e8400-e29b-41d4-a716-446655440000',
        availableStarts: ['2026-12-11T12:00:00+03:00'],
      },
      status: 200,
      headers: new Headers(),
    })
    createBooking.mockResolvedValue({
      data: {
        id: '650e8400-e29b-41d4-a716-446655440000',
        meetingTypeId: '550e8400-e29b-41d4-a716-446655440000',
        meetingTypeName: 'Консультация',
        durationMinutes: 45,
        startsAt: '2026-12-11T12:00:00+03:00',
        endsAt: '2026-12-11T12:45:00+03:00',
        guestName: 'Анна',
        guestEmail: 'anna@example.com',
      },
      status: 201,
      headers: new Headers(),
    })

    renderReservationPage()
    fireEvent.click(await screen.findByRole('button', { name: /Консультация/ }))
    fireEvent.click(await screen.findByRole('button', { name: '12:00' }))

    fireEvent.change(screen.getByRole('textbox', { name: 'Имя' }), {
      target: { value: 'Анна' },
    })
    fireEvent.change(screen.getByRole('textbox', { name: 'Email' }), {
      target: { value: 'anna@example.com' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Подтвердить запись' }))

    expect(await screen.findByRole('heading', { name: 'Запись подтверждена' })).toBeTruthy()
    expect(screen.getByText('Консультация')).toBeTruthy()
    expect(screen.getByText('11 декабря 2026 г. в 12:00')).toBeTruthy()
    expect(screen.getByText('Анна')).toBeTruthy()
    expect(screen.getByText('anna@example.com')).toBeTruthy()
    expect(createBooking).toHaveBeenCalledWith({
      meetingTypeId: '550e8400-e29b-41d4-a716-446655440000',
      startsAt: '2026-12-11T12:00:00+03:00',
      guestName: 'Анна',
      guestEmail: 'anna@example.com',
    })
  })

  it('locks the booking selections while pending and keeps contacts after a conflict', async () => {
    let finishBooking: (
      response: Awaited<ReturnType<typeof publicBookingsCreate>>,
    ) => void = () => {}
    mockBookableMeeting()
    getAvailability.mockResolvedValueOnce({
      data: {
        meetingTypeId: '550e8400-e29b-41d4-a716-446655440000',
        availableStarts: [
          '2026-12-11T12:00:00+03:00',
          '2026-12-11T12:45:00+03:00',
          '2026-12-14T09:00:00+03:00',
        ],
      },
      status: 200,
      headers: new Headers(),
    })
    createBooking.mockReturnValue(
      new Promise((resolve) => {
        finishBooking = resolve
      }),
    )

    renderReservationPage()
    fireEvent.click(await screen.findByRole('button', { name: /Консультация/ }))
    fireEvent.click(await screen.findByRole('button', { name: '12:00' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Имя' }), {
      target: { value: 'Анна' },
    })
    fireEvent.change(screen.getByRole('textbox', { name: 'Email' }), {
      target: { value: 'anna@example.com' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Подтвердить запись' }))

    const pendingButton = screen.getByRole('button', { name: 'Отправляем запись…' })
    expect(pendingButton).toHaveProperty('disabled', true)
    expect(screen.getByRole('button', { name: /Консультация/ }).matches(':disabled')).toBe(true)
    expect(screen.getByRole('button', { name: /11 дек/ }).matches(':disabled')).toBe(true)
    expect(screen.getByRole('button', { name: '12:45' }).matches(':disabled')).toBe(true)
    fireEvent.click(pendingButton)
    expect(createBooking).toHaveBeenCalledTimes(1)

    finishBooking({
      data: {
        code: 'SLOT_UNAVAILABLE',
        message:
          'Выбранное время больше недоступно. Обновите список доступного времени и выберите другой вариант',
      },
      status: 409,
      headers: new Headers(),
    })

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Выбранное время больше недоступно',
    )
    expect(screen.getByRole('button', { name: /Консультация/ }).getAttribute('aria-pressed')).toBe(
      'true',
    )
    expect(screen.getByRole('button', { name: '12:00' }).getAttribute('aria-pressed')).toBe('false')
    expect(screen.getByRole('button', { name: /Консультация/ }).matches(':disabled')).toBe(false)
    expect(screen.getByRole('button', { name: /11 дек/ }).matches(':disabled')).toBe(false)
    expect(screen.getByRole('button', { name: '12:00' }).matches(':disabled')).toBe(false)

    fireEvent.click(screen.getByRole('button', { name: '12:00' }))
    expect(screen.getByRole('textbox', { name: 'Имя' })).toHaveProperty('value', 'Анна')
    expect(screen.getByRole('textbox', { name: 'Email' })).toHaveProperty(
      'value',
      'anna@example.com',
    )
  })

  it('shows a retryable availability error after a conflict without losing the meeting type or contacts', async () => {
    mockBookableMeeting()
    getAvailability
      .mockResolvedValueOnce({
        data: {
          meetingTypeId: '550e8400-e29b-41d4-a716-446655440000',
          availableStarts: ['2026-12-11T12:00:00+03:00'],
        },
        status: 200,
        headers: new Headers(),
      })
      .mockRejectedValueOnce(new Error('Network unavailable'))
      .mockResolvedValueOnce({
        data: {
          meetingTypeId: '550e8400-e29b-41d4-a716-446655440000',
          availableStarts: ['2026-12-11T13:00:00+03:00'],
        },
        status: 200,
        headers: new Headers(),
      })
    createBooking.mockResolvedValue({
      data: {
        code: 'SLOT_UNAVAILABLE',
        message:
          'Выбранное время больше недоступно. Обновите список доступного времени и выберите другой вариант',
      },
      status: 409,
      headers: new Headers(),
    })

    renderReservationPage()
    fireEvent.click(await screen.findByRole('button', { name: /Консультация/ }))
    fireEvent.click(await screen.findByRole('button', { name: '12:00' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Имя' }), {
      target: { value: 'Анна' },
    })
    fireEvent.change(screen.getByRole('textbox', { name: 'Email' }), {
      target: { value: 'anna@example.com' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Подтвердить запись' }))

    expect(await screen.findByText('Не удалось загрузить доступное время')).toBeTruthy()
    expect(screen.getByRole('button', { name: /Консультация/ }).getAttribute('aria-pressed')).toBe(
      'true',
    )

    fireEvent.click(screen.getByRole('button', { name: 'Повторить загрузку времени' }))
    fireEvent.click(await screen.findByRole('button', { name: '13:00' }))

    expect(screen.getByRole('textbox', { name: 'Имя' })).toHaveProperty('value', 'Анна')
    expect(screen.getByRole('textbox', { name: 'Email' })).toHaveProperty(
      'value',
      'anna@example.com',
    )
  })

  it('shows server field errors inline without clearing contact values', async () => {
    mockBookableMeeting()
    createBooking.mockResolvedValue({
      data: {
        code: 'VALIDATION_ERROR',
        message: 'Проверьте введённые данные',
        details: [
          { field: 'guestName', message: 'Имя должно содержать от 1 до 100 символов' },
          { field: 'guestEmail', message: 'Укажите корректный email' },
        ],
      },
      status: 422,
      headers: new Headers(),
    })

    renderReservationPage()
    fireEvent.click(await screen.findByRole('button', { name: /Консультация/ }))
    fireEvent.click(await screen.findByRole('button', { name: '12:00' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Имя' }), {
      target: { value: 'Анна' },
    })
    fireEvent.change(screen.getByRole('textbox', { name: 'Email' }), {
      target: { value: 'anna@example.com' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Подтвердить запись' }))

    expect(await screen.findByText('Имя должно содержать от 1 до 100 символов')).toBeTruthy()
    expect(screen.getByText('Укажите корректный email')).toBeTruthy()
    expect(screen.getByRole('textbox', { name: 'Имя' })).toHaveProperty('value', 'Анна')
    expect(screen.getByRole('textbox', { name: 'Email' })).toHaveProperty(
      'value',
      'anna@example.com',
    )
  })

  it('restarts the booking flow from the confirmation', async () => {
    mockBookableMeeting()
    createBooking.mockResolvedValue({
      data: {
        id: '650e8400-e29b-41d4-a716-446655440000',
        meetingTypeId: '550e8400-e29b-41d4-a716-446655440000',
        meetingTypeName: 'Консультация',
        durationMinutes: 45,
        startsAt: '2026-12-11T12:00:00+03:00',
        endsAt: '2026-12-11T12:45:00+03:00',
        guestName: 'Анна',
        guestEmail: 'anna@example.com',
      },
      status: 201,
      headers: new Headers(),
    })

    renderReservationPage()
    fireEvent.click(await screen.findByRole('button', { name: /Консультация/ }))
    fireEvent.click(await screen.findByRole('button', { name: '12:00' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Имя' }), {
      target: { value: 'Анна' },
    })
    fireEvent.change(screen.getByRole('textbox', { name: 'Email' }), {
      target: { value: 'anna@example.com' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Подтвердить запись' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Записаться ещё раз' }))

    expect(screen.queryByRole('heading', { name: 'Запись подтверждена' })).toBeNull()
    expect(screen.getByRole('button', { name: /Консультация/ }).getAttribute('aria-pressed')).toBe(
      'false',
    )
    expect(screen.queryByRole('textbox', { name: 'Имя' })).toBeNull()
    expect(screen.queryByRole('textbox', { name: 'Email' })).toBeNull()
  })

  it('shows loading before listing meeting details and links to the Owner interface', async () => {
    let resolveList: (
      response: Awaited<ReturnType<typeof publicMeetingTypesList>>,
    ) => void = () => {}
    listMeetingTypes.mockReturnValue(
      new Promise((resolve) => {
        resolveList = resolve
      }),
    )

    renderReservationPage()

    expect(screen.getByRole('status').textContent).toContain('Загружаем типы встреч…')

    resolveList({
      data: [
        {
          id: '550e8400-e29b-41d4-a716-446655440000',
          name: 'Консультация',
          description: 'Обсуждение задачи',
          durationMinutes: 45,
        },
        {
          id: '650e8400-e29b-41d4-a716-446655440000',
          name: 'Знакомство',
          durationMinutes: 30,
        },
      ],
      status: 200,
      headers: new Headers(),
    })

    expect(await screen.findByText('Обсуждение задачи')).toBeTruthy()
    expect(screen.getByText('Консультация')).toBeTruthy()
    expect(screen.getByText('45 минут')).toBeTruthy()
    expect(screen.getByText('Знакомство')).toBeTruthy()
    expect(screen.getByText('30 минут')).toBeTruthy()
    expect(
      screen.queryByRole('link', { name: 'Перейти к интерфейсу владельца календаря' }),
    ).toBeNull()
  })

  it('explains when there are no meeting types', async () => {
    listMeetingTypes.mockResolvedValue({
      data: [],
      status: 200,
      headers: new Headers(),
    })

    renderReservationPage()

    expect(
      await screen.findByText('Пока нет доступных типов встреч. Загляните позже.'),
    ).toBeTruthy()
    expect(screen.queryByText('Загружаем Типы встреч…')).toBeNull()
    expect(screen.queryByRole('link', { name: 'Интерфейс владельца календаря' })).toBeNull()
  })

  it('offers retry after a load error and displays the fetched meeting types', async () => {
    listMeetingTypes.mockRejectedValueOnce(new Error('Network unavailable')).mockResolvedValueOnce({
      data: [
        {
          id: '550e8400-e29b-41d4-a716-446655440000',
          name: 'Знакомство',
          durationMinutes: 30,
        },
      ],
      status: 200,
      headers: new Headers(),
    })

    renderReservationPage()

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Проверьте соединение и попробуйте ещё раз.',
    )
    fireEvent.click(screen.getByRole('button', { name: 'Повторить загрузку' }))

    expect(await screen.findByText('Знакомство')).toBeTruthy()
    expect(listMeetingTypes).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('shows only available weekday choices and lets the Guest choose a time on the booking page', async () => {
    listMeetingTypes.mockResolvedValue({
      data: [
        {
          id: '550e8400-e29b-41d4-a716-446655440000',
          name: 'Консультация',
          durationMinutes: 45,
        },
      ],
      status: 200,
      headers: new Headers(),
    })
    getAvailability.mockResolvedValue({
      data: {
        meetingTypeId: '550e8400-e29b-41d4-a716-446655440000',
        availableStarts: [
          '2026-12-07T09:00:00+03:00',
          '2026-12-07T09:45:00+03:00',
          '2026-12-09T10:30:00+03:00',
        ],
      },
      status: 200,
      headers: new Headers(),
    })

    renderReservationPage()

    fireEvent.click(await screen.findByRole('button', { name: /Консультация/ }))

    const monday = await screen.findByRole('button', { name: /понедельник.*7 дек/ })
    const wednesday = screen.getByRole('button', { name: /среда.*9 дек/ })
    expect(screen.queryByRole('button', { name: /вторник.*8 дек/ })).toBeNull()
    expect(screen.getByText('Показаны только даты со свободным временем')).toBeTruthy()
    expect(monday.getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('button', { name: '09:00' }).getAttribute('aria-pressed')).toBe('false')
    expect(screen.getByRole('button', { name: '09:45' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: '10:30' })).toBeNull()

    fireEvent.click(wednesday)
    expect(monday.getAttribute('aria-pressed')).toBe('false')
    expect(wednesday.getAttribute('aria-pressed')).toBe('true')
    expect(await screen.findByRole('button', { name: '10:30' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: '09:00' })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: '10:30' }))
    expect(screen.getByRole('button', { name: '10:30' }).getAttribute('aria-pressed')).toBe('true')
    expect(await screen.findByRole('heading', { name: 'Ваши контакты' })).toBeTruthy()
    expect(window.location.pathname).toBe('/booking')
    expect(getAvailability).toHaveBeenCalledWith('550e8400-e29b-41d4-a716-446655440000')
  })

  it('reloads availability and clears the chosen start when the Guest changes meeting type', async () => {
    listMeetingTypes.mockResolvedValue({
      data: [
        {
          id: '550e8400-e29b-41d4-a716-446655440000',
          name: 'Консультация',
          durationMinutes: 45,
        },
        {
          id: '650e8400-e29b-41d4-a716-446655440000',
          name: 'Знакомство',
          durationMinutes: 30,
        },
      ],
      status: 200,
      headers: new Headers(),
    })
    getAvailability
      .mockResolvedValueOnce({
        data: {
          meetingTypeId: '550e8400-e29b-41d4-a716-446655440000',
          availableStarts: ['2026-12-07T09:00:00+03:00', '2026-12-07T09:45:00+03:00'],
        },
        status: 200,
        headers: new Headers(),
      })
      .mockResolvedValueOnce({
        data: {
          meetingTypeId: '650e8400-e29b-41d4-a716-446655440000',
          availableStarts: ['2026-12-10T11:00:00+03:00'],
        },
        status: 200,
        headers: new Headers(),
      })

    renderReservationPage()

    fireEvent.click(await screen.findByRole('button', { name: /Консультация/ }))
    fireEvent.click(await screen.findByRole('button', { name: '09:45' }))
    fireEvent.click(screen.getByRole('button', { name: /Знакомство/ }))

    expect(
      (await screen.findByRole('button', { name: /10 дек/ })).getAttribute('aria-pressed'),
    ).toBe('true')
    expect(screen.getByRole('button', { name: '11:00' }).getAttribute('aria-pressed')).toBe('false')
    expect(screen.queryByRole('button', { name: '09:45' })).toBeNull()
    expect(getAvailability).toHaveBeenNthCalledWith(1, '550e8400-e29b-41d4-a716-446655440000')
    expect(getAvailability).toHaveBeenNthCalledWith(2, '650e8400-e29b-41d4-a716-446655440000')
  })

  it('shows loading, empty, and fetch-error states separately and allows retrying', async () => {
    let rejectAvailability: (error: Error) => void = () => {}
    listMeetingTypes.mockResolvedValue({
      data: [
        {
          id: '550e8400-e29b-41d4-a716-446655440000',
          name: 'Консультация',
          durationMinutes: 45,
        },
      ],
      status: 200,
      headers: new Headers(),
    })
    getAvailability
      .mockReturnValueOnce(
        new Promise((_, reject) => {
          rejectAvailability = reject
        }),
      )
      .mockResolvedValueOnce({
        data: {
          meetingTypeId: '550e8400-e29b-41d4-a716-446655440000',
          availableStarts: [],
        },
        status: 200,
        headers: new Headers(),
      })

    renderReservationPage()

    fireEvent.click(await screen.findByRole('button', { name: /Консультация/ }))
    expect(screen.getByRole('status').textContent).toContain('Загружаем доступное время')

    rejectAvailability(new Error('Network unavailable'))
    expect(await screen.findByRole('alert')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Повторить загрузку времени' }))

    expect(await screen.findByText('На ближайшие 14 дней свободного времени нет.')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.queryByText('Загружаем доступное время…')).toBeNull()
    expect(getAvailability).toHaveBeenCalledTimes(2)
  })
})

describe('Guest contact validation', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it.each(['not-an-email', 'a..b@example.com', '.ab@example.com', 'ab.@example.com', 'ab@example'])(
    'shows client errors for a whitespace name and malformed email %s',
    async (guestEmail) => {
      mockBookableMeeting()

      renderReservationPage()
      fireEvent.click(await screen.findByRole('button', { name: /Консультация/ }))
      fireEvent.click(await screen.findByRole('button', { name: '12:00' }))
      fireEvent.change(screen.getByRole('textbox', { name: 'Имя' }), {
        target: { value: '   ' },
      })
      fireEvent.change(screen.getByRole('textbox', { name: 'Email' }), {
        target: { value: guestEmail },
      })
      fireEvent.click(screen.getByRole('button', { name: 'Подтвердить запись' }))

      expect(await screen.findByText('Имя должно содержать от 1 до 100 символов')).toBeTruthy()
      expect(screen.getByText('Укажите корректный email')).toBeTruthy()
      expect(createBooking).not.toHaveBeenCalled()
    },
  )
})
