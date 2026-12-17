import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../src/App'
import {
  adminBookingsList,
  adminMeetingTypesCreate,
  publicMeetingTypesList,
} from '../src/generated/api'

vi.mock('../src/generated/api', () => ({
  adminBookingsList: vi.fn(),
  adminMeetingTypesCreate: vi.fn(),
  publicMeetingTypesList: vi.fn(),
}))

const createMeetingType = vi.mocked(adminMeetingTypesCreate)
const listBookings = vi.mocked(adminBookingsList)
const listMeetingTypes = vi.mocked(publicMeetingTypesList)

function createDeferred<T>() {
  let resolvePromise: (value: T | PromiseLike<T>) => void = () => {}
  let rejectPromise: (reason?: unknown) => void = () => {}
  const promise = new Promise<T>((resolve, reject) => {
    resolvePromise = resolve
    rejectPromise = reject
  })

  return { promise, resolve: resolvePromise, reject: rejectPromise }
}

function renderOwnerPage() {
  window.history.replaceState({}, '', '/owner')
  return render(<App />)
}

describe('Owner meeting type creation', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    listMeetingTypes.mockResolvedValue({
      data: [],
      status: 200,
      headers: new Headers(),
    })
    listBookings.mockResolvedValue({
      data: [],
      status: 200,
      headers: new Headers(),
    })
  })

  it('creates a meeting type and shows the returned result', async () => {
    createMeetingType.mockResolvedValue({
      data: {
        id: '550e8400-e29b-41d4-a716-446655440000',
        name: 'Консультация',
        description: 'Обсуждение задачи',
        durationMinutes: 45,
      },
      status: 201,
      headers: new Headers(),
    })

    renderOwnerPage()

    fireEvent.change(screen.getByRole('textbox', { name: 'Название' }), {
      target: { value: '  Консультация  ' },
    })
    fireEvent.change(screen.getByRole('textbox', { name: 'Описание' }), {
      target: { value: '  Обсуждение задачи  ' },
    })
    fireEvent.change(screen.getByRole('combobox', { name: 'Длительность, минут' }), {
      target: { value: '45' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Создать тип встречи' }))

    await waitFor(() => {
      expect(createMeetingType).toHaveBeenCalledWith({
        name: '  Консультация  ',
        description: '  Обсуждение задачи  ',
        durationMinutes: 45,
      })
    })
    expect(await screen.findByRole('heading', { name: 'Типы встреч' })).toBeTruthy()
    const meetingTypesList = await screen.findByRole('list', { name: 'Типы встреч' })
    expect(within(meetingTypesList).getByText('Консультация')).toBeTruthy()
    expect(within(meetingTypesList).getByText('45 минут')).toBeTruthy()
    expect(within(meetingTypesList).getByText('Обсуждение задачи')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('shows all existing meeting types, including optional descriptions, before upcoming bookings', async () => {
    listMeetingTypes.mockResolvedValue({
      data: [
        {
          id: '550e8400-e29b-41d4-a716-446655440000',
          name: 'Консультация',
          description: 'Обсуждение задачи',
          durationMinutes: 45,
        },
        {
          id: '650e8400-e29b-41d4-a716-446655440001',
          name: 'Знакомство',
          durationMinutes: 30,
        },
      ],
      status: 200,
      headers: new Headers(),
    })
    listBookings.mockResolvedValue({
      data: [
        {
          id: '750e8400-e29b-41d4-a716-446655440000',
          meetingTypeId: '550e8400-e29b-41d4-a716-446655440000',
          meetingTypeName: 'Консультация',
          durationMinutes: 45,
          startsAt: '2026-12-11T12:00:00+03:00',
          endsAt: '2026-12-11T12:45:00+03:00',
          guestName: 'Анна',
          guestEmail: 'anna@example.com',
        },
      ],
      status: 200,
      headers: new Headers(),
    })

    renderOwnerPage()

    const meetingTypesList = await screen.findByRole('list', { name: 'Типы встреч' })
    expect(within(meetingTypesList).getByText('Консультация')).toBeTruthy()
    expect(within(meetingTypesList).getByText('45 минут')).toBeTruthy()
    expect(within(meetingTypesList).getByText('Обсуждение задачи')).toBeTruthy()
    expect(within(meetingTypesList).getByText('Знакомство')).toBeTruthy()
    expect(within(meetingTypesList).getByText('30 минут')).toBeTruthy()
    expect(within(meetingTypesList).queryByText('Предстоящих записей пока нет.')).toBeNull()

    const upcomingBookingsHeading = screen.getByRole('heading', { name: 'Предстоящие записи' })
    expect(
      meetingTypesList.compareDocumentPosition(upcomingBookingsHeading) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  })

  it('distinguishes loading and empty meeting type lists', async () => {
    const listRequest = createDeferred<Awaited<ReturnType<typeof publicMeetingTypesList>>>()
    listMeetingTypes.mockReturnValue(listRequest.promise)

    renderOwnerPage()

    expect(screen.getByText('Загружаем типы встреч…')).toBeTruthy()
    listRequest.resolve({
      data: [],
      status: 200,
      headers: new Headers(),
    })
    expect(await screen.findByText('Типов встреч пока нет.')).toBeTruthy()
  })

  it('explains a meeting type list error and allows retrying', async () => {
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

    renderOwnerPage()

    expect(
      await screen.findByRole('alert', { name: 'Не удалось загрузить Типы встреч' }),
    ).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Повторить загрузку Типов встреч' }))

    const meetingTypesList = await screen.findByRole('list', { name: 'Типы встреч' })
    expect(within(meetingTypesList).getByText('Знакомство')).toBeTruthy()
    expect(listMeetingTypes).toHaveBeenCalledTimes(2)
  })

  it('keeps a created meeting type visible if the initial list request later fails', async () => {
    const listRequest = createDeferred<Awaited<ReturnType<typeof publicMeetingTypesList>>>()
    listMeetingTypes.mockReturnValue(listRequest.promise)
    createMeetingType.mockResolvedValue({
      data: {
        id: '550e8400-e29b-41d4-a716-446655440000',
        name: 'Консультация',
        durationMinutes: 45,
      },
      status: 201,
      headers: new Headers(),
    })

    renderOwnerPage()
    fireEvent.change(screen.getByRole('textbox', { name: 'Название' }), {
      target: { value: 'Консультация' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Создать тип встречи' }))

    const meetingTypesList = await screen.findByRole('list', { name: 'Типы встреч' })
    expect(within(meetingTypesList).getByText('Консультация')).toBeTruthy()
    listRequest.reject(new Error('List request failed'))

    expect(
      await screen.findByRole('alert', { name: 'Не удалось загрузить Типы встреч' }),
    ).toBeTruthy()
    const reloadedMeetingTypesList = screen.getByRole('list', { name: 'Типы встреч' })
    expect(within(reloadedMeetingTypesList).getByText('Консультация')).toBeTruthy()
  })

  it('shows server validation next to the field and retains entered values', async () => {
    createMeetingType.mockResolvedValue({
      data: {
        code: 'VALIDATION_ERROR',
        message: 'Проверьте введённые данные',
        details: [
          {
            field: 'name',
            message: 'Тип встречи с таким названием уже существует',
          },
        ],
      },
      status: 422,
      headers: new Headers(),
    })

    renderOwnerPage()

    const nameInput = screen.getByRole('textbox', { name: 'Название' })
    const descriptionInput = screen.getByRole('textbox', { name: 'Описание' })
    fireEvent.change(nameInput, { target: { value: '  Консультация  ' } })
    fireEvent.change(descriptionInput, { target: { value: '  Новое описание  ' } })
    fireEvent.change(screen.getByRole('combobox', { name: 'Длительность, минут' }), {
      target: { value: '45' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Создать тип встречи' }))

    expect(await screen.findByText('Тип встречи с таким названием уже существует')).toBeTruthy()
    expect(createMeetingType).toHaveBeenCalledWith({
      name: '  Консультация  ',
      description: '  Новое описание  ',
      durationMinutes: 45,
    })
    expect(nameInput).toHaveProperty('value', '  Консультация  ')
    expect(descriptionInput).toHaveProperty('value', '  Новое описание  ')
  })

  it('validates an empty name on the client without calling the API', async () => {
    renderOwnerPage()

    fireEvent.click(screen.getByRole('button', { name: 'Создать тип встречи' }))

    expect(await screen.findByText('Название должно содержать от 1 до 100 символов')).toBeTruthy()
    expect(createMeetingType).not.toHaveBeenCalled()
  })
})

describe('Owner upcoming bookings', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    listMeetingTypes.mockResolvedValue({
      data: [],
      status: 200,
      headers: new Headers(),
    })
  })

  it('shows upcoming booking details with Moscow start and end times', async () => {
    listBookings.mockResolvedValue({
      data: [
        {
          id: '650e8400-e29b-41d4-a716-446655440000',
          meetingTypeId: '550e8400-e29b-41d4-a716-446655440000',
          meetingTypeName: 'Консультация',
          durationMinutes: 45,
          startsAt: '2026-12-11T12:00:00+03:00',
          endsAt: '2026-12-11T12:45:00+03:00',
          guestName: 'Анна',
          guestEmail: 'anna@example.com',
        },
      ],
      status: 200,
      headers: new Headers(),
    })

    renderOwnerPage()

    expect(await screen.findByText('Консультация')).toBeTruthy()
    expect(screen.getByText('45 минут')).toBeTruthy()
    expect(screen.getByText('Начало: 11 декабря 2026 г. в 12:00')).toBeTruthy()
    expect(screen.getByText('Окончание: 11 декабря 2026 г. в 12:45')).toBeTruthy()
    expect(screen.getByText('Анна, anna@example.com')).toBeTruthy()
  })

  it('shows all upcoming bookings on open and filters by meeting type preserving server order', async () => {
    listMeetingTypes.mockResolvedValue({
      data: [
        {
          id: '550e8400-e29b-41d4-a716-446655440000',
          name: 'Консультация',
          durationMinutes: 45,
        },
        {
          id: '650e8400-e29b-41d4-a716-446655440001',
          name: 'Знакомство',
          durationMinutes: 30,
        },
        {
          id: '750e8400-e29b-41d4-a716-446655440002',
          name: 'Онлайн-консультация',
          durationMinutes: 60,
        },
      ],
      status: 200,
      headers: new Headers(),
    })
    listBookings.mockResolvedValue({
      data: [
        {
          id: '850e8400-e29b-41d4-a716-446655440000',
          meetingTypeId: '550e8400-e29b-41d4-a716-446655440000',
          meetingTypeName: 'Консультация',
          durationMinutes: 45,
          startsAt: '2026-12-11T12:00:00+03:00',
          endsAt: '2026-12-11T12:45:00+03:00',
          guestName: 'Анна',
          guestEmail: 'anna@example.com',
        },
        {
          id: '850e8400-e29b-41d4-a716-446655440001',
          meetingTypeId: '650e8400-e29b-41d4-a716-446655440001',
          meetingTypeName: 'Знакомство',
          durationMinutes: 30,
          startsAt: '2026-12-12T10:00:00+03:00',
          endsAt: '2026-12-12T10:30:00+03:00',
          guestName: 'Борис',
          guestEmail: 'boris@example.com',
        },
        {
          id: '850e8400-e29b-41d4-a716-446655440002',
          meetingTypeId: '550e8400-e29b-41d4-a716-446655440000',
          meetingTypeName: 'Консультация',
          durationMinutes: 45,
          startsAt: '2026-12-13T15:00:00+03:00',
          endsAt: '2026-12-13T15:45:00+03:00',
          guestName: 'Вера',
          guestEmail: 'vera@example.com',
        },
      ],
      status: 200,
      headers: new Headers(),
    })

    renderOwnerPage()

    const filter = await screen.findByRole('combobox', { name: 'Тип встречи' })
    expect(filter).toHaveProperty('value', 'all')
    expect(
      within(filter)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['Все типы', 'Консультация', 'Знакомство', 'Онлайн-консультация'])

    const anna = await screen.findByText('Анна, anna@example.com')
    const boris = screen.getByText('Борис, boris@example.com')
    const vera = screen.getByText('Вера, vera@example.com')
    expect(anna.compareDocumentPosition(boris) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(boris.compareDocumentPosition(vera) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

    fireEvent.change(filter, { target: { value: '550e8400-e29b-41d4-a716-446655440000' } })

    const filteredAnna = screen.getByText('Анна, anna@example.com')
    const filteredVera = screen.getByText('Вера, vera@example.com')
    expect(screen.queryByText('Борис, boris@example.com')).toBeNull()
    expect(
      filteredAnna.compareDocumentPosition(filteredVera) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  })

  it('adds no filter options when there are no meeting types', async () => {
    listBookings.mockResolvedValue({
      data: [
        {
          id: '850e8400-e29b-41d4-a716-446655440000',
          meetingTypeId: '550e8400-e29b-41d4-a716-446655440000',
          meetingTypeName: 'Консультация',
          durationMinutes: 45,
          startsAt: '2026-12-11T12:00:00+03:00',
          endsAt: '2026-12-11T12:45:00+03:00',
          guestName: 'Анна',
          guestEmail: 'anna@example.com',
        },
      ],
      status: 200,
      headers: new Headers(),
    })

    renderOwnerPage()

    const filter = await screen.findByRole('combobox', { name: 'Тип встречи' })
    expect(
      within(filter)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['Все типы'])
    expect(screen.getByText('Анна, anna@example.com')).toBeTruthy()
  })

  it('shows a dedicated empty state for a filtered type and returns to all bookings', async () => {
    listMeetingTypes.mockResolvedValue({
      data: [
        {
          id: '550e8400-e29b-41d4-a716-446655440000',
          name: 'Консультация',
          durationMinutes: 45,
        },
        {
          id: '650e8400-e29b-41d4-a716-446655440001',
          name: 'Знакомство',
          durationMinutes: 30,
        },
      ],
      status: 200,
      headers: new Headers(),
    })
    listBookings.mockResolvedValue({
      data: [
        {
          id: '850e8400-e29b-41d4-a716-446655440000',
          meetingTypeId: '550e8400-e29b-41d4-a716-446655440000',
          meetingTypeName: 'Консультация',
          durationMinutes: 45,
          startsAt: '2026-12-11T12:00:00+03:00',
          endsAt: '2026-12-11T12:45:00+03:00',
          guestName: 'Анна',
          guestEmail: 'anna@example.com',
        },
        {
          id: '850e8400-e29b-41d4-a716-446655440002',
          meetingTypeId: '550e8400-e29b-41d4-a716-446655440000',
          meetingTypeName: 'Консультация',
          durationMinutes: 45,
          startsAt: '2026-12-13T15:00:00+03:00',
          endsAt: '2026-12-13T15:45:00+03:00',
          guestName: 'Вера',
          guestEmail: 'vera@example.com',
        },
      ],
      status: 200,
      headers: new Headers(),
    })

    renderOwnerPage()

    const filter = await screen.findByRole('combobox', { name: 'Тип встречи' })
    await screen.findByText('Анна, anna@example.com')
    fireEvent.change(filter, { target: { value: '650e8400-e29b-41d4-a716-446655440001' } })

    expect(
      await screen.findByText('Предстоящих записей выбранного типа встречи пока нет.'),
    ).toBeTruthy()
    expect(screen.queryByText('Анна, anna@example.com')).toBeNull()
    expect(screen.queryByText('Вера, vera@example.com')).toBeNull()
    expect(screen.queryByText('Предстоящих записей пока нет.')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Показать все записи' }))

    expect(filter).toHaveProperty('value', 'all')
    expect(screen.queryByText('Предстоящих записей выбранного типа встречи пока нет.')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Показать все записи' })).toBeNull()
    const anna = screen.getByText('Анна, anna@example.com')
    const vera = screen.getByText('Вера, vera@example.com')
    expect(anna.compareDocumentPosition(vera) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('distinguishes an empty booking list from a load error and retries', async () => {
    listBookings.mockResolvedValueOnce({
      data: [],
      status: 200,
      headers: new Headers(),
    })

    const { unmount } = renderOwnerPage()
    expect(await screen.findByText('Предстоящих записей пока нет.')).toBeTruthy()
    unmount()

    listBookings.mockRejectedValueOnce(new Error('Network unavailable')).mockResolvedValueOnce({
      data: [
        {
          id: '650e8400-e29b-41d4-a716-446655440000',
          meetingTypeId: '550e8400-e29b-41d4-a716-446655440000',
          meetingTypeName: 'Знакомство',
          durationMinutes: 30,
          startsAt: '2026-12-12T10:00:00+03:00',
          endsAt: '2026-12-12T10:30:00+03:00',
          guestName: 'Борис',
          guestEmail: 'boris@example.com',
        },
      ],
      status: 200,
      headers: new Headers(),
    })

    renderOwnerPage()
    expect(await screen.findByText('Не удалось загрузить записи')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Повторить загрузку записей' }))
    expect(await screen.findByText('Знакомство')).toBeTruthy()
    expect(screen.getByText('Борис, boris@example.com')).toBeTruthy()
  })
})
