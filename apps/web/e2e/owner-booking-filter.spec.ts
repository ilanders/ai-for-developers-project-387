import { expect, test } from '@playwright/test'

test('Owner filters upcoming bookings by meeting type and resets to the full list', async ({
  page,
}) => {
  const suffix = String(Date.now())
  const firstType = `Фильтр Альфа ${suffix}`
  const secondType = `Фильтр Бета ${suffix}`
  const emptyType = `Фильтр Пустой ${suffix}`
  const firstGuest = `Гость Альфа Один ${suffix}`
  const secondGuest = `Гость Бета ${suffix}`
  const thirdGuest = `Гость Альфа Два ${suffix}`
  const firstEmail = `filter-a1-${suffix}@example.com`
  const secondEmail = `filter-b-${suffix}@example.com`
  const thirdEmail = `filter-a2-${suffix}@example.com`
  const firstLine = `${firstGuest}, ${firstEmail}`
  const secondLine = `${secondGuest}, ${secondEmail}`
  const thirdLine = `${thirdGuest}, ${thirdEmail}`

  await page.goto('/owner')
  for (const [name, duration] of [
    [firstType, '30'],
    [secondType, '45'],
    [emptyType, '60'],
  ] as const) {
    await page.getByRole('textbox', { name: 'Название' }).fill(name)
    await page.getByRole('combobox', { name: 'Длительность, минут' }).selectOption(duration)
    await page.getByRole('button', { name: 'Создать Тип встречи' }).click()
    await expect(
      page.getByRole('list', { name: 'Типы встреч' }).getByText(name, { exact: true }),
    ).toBeVisible()
  }

  for (const [meetingType, time, guestName, guestEmail] of [
    [firstType, '12:00', firstGuest, firstEmail],
    [secondType, '12:45', secondGuest, secondEmail],
    [firstType, '13:30', thirdGuest, thirdEmail],
  ] as const) {
    await page.goto('/booking')
    await page.getByRole('button', { name: new RegExp(meetingType) }).click()
    const dates = page.getByRole('region', { name: 'Выберите дату' })
    await dates.getByRole('button').last().click()
    await page.getByRole('button', { name: time, exact: true }).click()
    await page.getByRole('textbox', { name: 'Имя' }).fill(guestName)
    await page.getByRole('textbox', { name: 'Email' }).fill(guestEmail)
    await page.getByRole('button', { name: 'Подтвердить запись' }).click()
    await expect(page.getByRole('heading', { name: 'Запись подтверждена' })).toBeVisible()
  }

  await page.goto('/owner')
  const bookingLines = page.locator('p').filter({ hasText: /@/ })
  const filter = page.getByRole('combobox', { name: 'Тип встречи' })

  await expect(filter).toHaveValue('all')
  await expect(filter.locator('option:checked')).toHaveText('Все типы')
  await expect(page.getByText(thirdLine)).toBeVisible()

  const initialBookings = await bookingLines.allTextContents()
  expect(initialBookings.filter((line) => line.includes(suffix))).toEqual([
    firstLine,
    secondLine,
    thirdLine,
  ])

  await filter.selectOption({ label: firstType })
  await expect(filter.locator('option:checked')).toHaveText(firstType)
  await expect(bookingLines).toHaveCount(2)
  expect(await bookingLines.allTextContents()).toEqual([firstLine, thirdLine])

  await filter.selectOption({ label: secondType })
  await expect(filter.locator('option:checked')).toHaveText(secondType)
  await expect(bookingLines).toHaveCount(1)
  expect(await bookingLines.allTextContents()).toEqual([secondLine])

  await filter.selectOption({ label: emptyType })
  await expect(filter.locator('option:checked')).toHaveText(emptyType)
  await expect(
    page.getByText('Предстоящих записей выбранного типа встречи пока нет.'),
  ).toBeVisible()
  await expect(bookingLines).toHaveCount(0)

  await page.getByRole('button', { name: 'Показать все записи' }).click()
  await expect(filter).toHaveValue('all')
  await expect(filter.locator('option:checked')).toHaveText('Все типы')
  await expect(page.getByText('Предстоящих записей выбранного типа встречи пока нет.')).toHaveCount(
    0,
  )
  await expect(bookingLines).toHaveCount(initialBookings.length)
  expect(await bookingLines.allTextContents()).toEqual(initialBookings)
})
