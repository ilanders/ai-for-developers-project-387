import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import App from '../src/App'

const renderApp = (path = '/') => {
  window.history.replaceState({}, '', path)

  return render(<App />)
}

describe('App', () => {
  it('introduces the service and links to reservation creation', () => {
    renderApp()

    const hero = screen.getByRole('region', { name: 'Найдите время для разговора' })

    expect(
      screen.getByRole('heading', { name: 'Найдите время для разговора', level: 1 }),
    ).toBeTruthy()
    expect(
      screen.getByText('Выберите тип встречи и удобное свободное время. Регистрация не нужна'),
    ).toBeTruthy()
    expect(within(hero).getByRole('link', { name: 'Выбрать время' })).toHaveProperty(
      'pathname',
      '/booking',
    )
  })

  it('explains the reservation steps and repeats the call to action', () => {
    renderApp()

    expect(screen.getByRole('heading', { name: 'Как записаться', level: 2 })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Выберите тип встречи', level: 3 })).toBeTruthy()
    expect(screen.getByText('Подберите подходящий тип и длительность разговора')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Найдите свободное время', level: 3 })).toBeTruthy()
    expect(
      screen.getByText('Откройте календарь на ближайшие 14 дней и выберите удобное время'),
    ).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Подтвердите запись', level: 3 })).toBeTruthy()
    expect(screen.getByText('Проверьте детали встречи и подтвердите запись')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Готовы выбрать время?', level: 2 })).toBeTruthy()
    expect(screen.getAllByRole('link', { name: 'Выбрать время' })).toHaveLength(2)
  })

  it('opens the reservation page from a call to action and on direct navigation', () => {
    const { unmount } = renderApp()

    fireEvent.click(screen.getAllByRole('link', { name: 'Выбрать время' })[0])
    expect(screen.getByRole('heading', { name: 'Запись на встречу', level: 1 })).toBeTruthy()

    unmount()
    renderApp('/booking')
    expect(screen.getByRole('heading', { name: 'Запись на встречу', level: 1 })).toBeTruthy()
  })
})
