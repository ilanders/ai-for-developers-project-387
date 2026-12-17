import { expect, test } from '@playwright/test'

test('Owner creates a meeting type, Guest books it, and Owner sees the booking', async ({
  page,
}) => {
  const meetingTypeName = `E2E Консультация ${Date.now()}`
  const guestName = 'Анна'.repeat(25)
  const guestEmail = `${'A'.repeat(60)}@${'b'.repeat(63)}.${'c'.repeat(63)}.${'d'.repeat(63)}.x`

  await page.goto('/owner')

  await page.getByRole('textbox', { name: 'Название' }).fill(meetingTypeName)
  await page.getByRole('combobox', { name: 'Длительность, минут' }).selectOption('45')
  await page.getByRole('button', { name: 'Создать Тип встречи' }).click()

  await expect(
    page.getByRole('list', { name: 'Типы встреч' }).getByText(meetingTypeName),
  ).toBeVisible()

  await page.goto('/booking')

  await page.getByRole('button', { name: new RegExp(meetingTypeName) }).click()

  const timeChoices = page.getByRole('button', { name: /^\d{2}:\d{2}$/ })
  await expect(timeChoices.first()).toBeVisible()
  await timeChoices.first().click()

  const nameInput = page.getByRole('textbox', { name: 'Имя' })
  const emailInput = page.getByRole('textbox', { name: 'Email' })
  const submit = page.getByRole('button', { name: 'Подтвердить запись' })

  await nameInput.fill(`${guestName}я`)
  await emailInput.fill(`${guestEmail}x`)
  await submit.click()
  await expect(page.getByText('Имя должно содержать от 1 до 100 символов')).toBeVisible()
  await expect(page.getByText('Email не должен превышать 254 символа')).toBeVisible()

  await nameInput.fill(`  ${guestName}  `)
  await emailInput.fill(`  ${guestEmail}  `)
  await submit.click()

  await expect(page.getByRole('heading', { name: 'Запись подтверждена' })).toBeVisible()
  await expect(page.getByText(meetingTypeName)).toBeVisible()

  await page.goto('/owner')

  await expect(page.getByText(meetingTypeName).last()).toBeVisible()
  await expect(page.getByText(`${guestName}, ${guestEmail}`)).toBeVisible()
})

test('A stale selection cannot overlap a booking of another meeting type', async ({
  page,
  context,
}) => {
  const suffix = Date.now()
  const longType = `Длинная встреча ${suffix}`
  const shortType = `Короткая встреча ${suffix}`

  await page.goto('/owner')
  for (const [name, duration] of [
    [longType, '30'],
    [shortType, '15'],
  ]) {
    await page.getByRole('textbox', { name: 'Название' }).fill(name!)
    await page.getByRole('combobox', { name: 'Длительность, минут' }).selectOption(duration!)
    await page.getByRole('button', { name: 'Создать Тип встречи' }).click()
    await expect(
      page.getByRole('list', { name: 'Типы встреч' }).getByText(name!, { exact: true }),
    ).toBeVisible()
  }

  const otherGuest = await context.newPage()
  let dateLabel = ''
  for (const [guestPage, meetingType] of [
    [page, longType],
    [otherGuest, shortType],
  ] as const) {
    await guestPage.goto('/booking')
    await guestPage.getByRole('button', { name: new RegExp(meetingType) }).click()
    const dates = guestPage.getByRole('region', { name: 'Выберите дату' })
    if (!dateLabel) {
      const date = dates.getByRole('button').nth(1)
      dateLabel = (await date.innerText()).split('\n').at(-1)!.trim()
    }
    await dates.getByRole('button').filter({ hasText: dateLabel }).click()
    await guestPage.getByRole('button', { name: '09:00', exact: true }).click()
    await guestPage.getByRole('textbox', { name: 'Имя' }).fill('Гость')
    await guestPage.getByRole('textbox', { name: 'Email' }).fill('guest@example.com')
  }

  await page.getByRole('button', { name: 'Подтвердить запись' }).click()
  await expect(page.getByRole('heading', { name: 'Запись подтверждена' })).toBeVisible()
  await otherGuest.getByRole('button', { name: 'Подтвердить запись' }).click()
  await expect(otherGuest.getByRole('alert')).toContainText('время')
  await otherGuest
    .getByRole('region', { name: 'Выберите дату' })
    .getByRole('button')
    .filter({ hasText: dateLabel })
    .click()
  await expect(otherGuest.getByRole('button', { name: '09:00', exact: true })).toHaveCount(0)
  await expect(otherGuest.getByRole('button', { name: '09:30', exact: true })).toBeVisible()
  await otherGuest.close()
})
