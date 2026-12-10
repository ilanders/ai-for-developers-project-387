import { Anchor, Button, Container, Paper, SimpleGrid, Stack, Text, Title } from '@mantine/core'
import { Link } from 'react-router-dom'
import classes from './HomePage.module.css'

const steps = [
  {
    title: 'Выберите тип встречи',
    description: 'Подберите подходящий тип и длительность разговора',
  },
  {
    title: 'Найдите свободное время',
    description: 'Откройте календарь на ближайшие 14 дней и выберите удобное время',
  },
  {
    title: 'Подтвердите запись',
    description: 'Проверьте детали встречи и подтвердите запись',
  },
]

function HomePage() {
  return (
    <div className={classes.page}>
      <Container size="lg" px="md">
        <header className={classes.header}>
          <Text className={classes.brand} size="xl" fw={700}>
            Календарь звонков
          </Text>
          <Anchor component={Link} to="/owner">
            Интерфейс владельца календаря
          </Anchor>
        </header>
        <main>
          <section className={classes.hero} aria-labelledby="home-title">
            <Stack align="center" gap="xl">
              <Title id="home-title" order={1} className={classes.heroTitle} ta="center">
                Найдите время для разговора
              </Title>
              <Text className={classes.heroDescription} size="xl" ta="center">
                Выберите тип встречи и удобное свободное время. Регистрация не&nbsp;нужна
              </Text>
              <Button component={Link} to="/booking" size="lg">
                Выбрать время
              </Button>
            </Stack>
          </section>

          <section className={classes.steps} aria-labelledby="steps-title">
            <Stack gap="xl">
              <Title id="steps-title" order={2} className={classes.sectionTitle} ta="center">
                Как записаться
              </Title>
              <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="lg">
                {steps.map((step, index) => (
                  <Paper
                    key={step.title}
                    component="article"
                    className={classes.stepCard}
                    withBorder
                    p="xl"
                    radius="lg"
                  >
                    <Stack gap="md">
                      <Text className={classes.stepNumber} size="sm" fw={700} aria-hidden>
                        {String(index + 1).padStart(2, '0')}
                      </Text>
                      <Title order={3} size="h4">
                        {step.title}
                      </Title>
                      <Text className={classes.stepText}>{step.description}</Text>
                    </Stack>
                  </Paper>
                ))}
              </SimpleGrid>
            </Stack>
          </section>

          <section className={classes.finalSection} aria-labelledby="final-cta-title">
            <Paper className={classes.finalCta} p="xl" radius="lg">
              <Stack align="center" gap="lg">
                <Title id="final-cta-title" order={2} className={classes.sectionTitle}>
                  Готовы выбрать время?
                </Title>
                <Button component={Link} to="/booking" size="lg">
                  Выбрать время
                </Button>
              </Stack>
            </Paper>
          </section>
        </main>
      </Container>
    </div>
  )
}

export default HomePage
