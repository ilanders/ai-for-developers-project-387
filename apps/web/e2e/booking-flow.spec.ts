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

  await expect(page.getByText(meetingTypeName)).toBeVisible()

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
