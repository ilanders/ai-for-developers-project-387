# Календарь звонков

[![hexlet-check](https://github.com/ilanders/ai-for-developers-project-387/actions/workflows/hexlet-check.yml/badge.svg)](https://github.com/ilanders/ai-for-developers-project-387/actions)

Сервис позволяет **Владельцу календаря** предлагать Типы встреч, а **Гостям** — без регистрации выбирать доступное время и создавать Записи.

Учебный проект Хекслета: https://ru.hexlet.io/programs/ai-for-developers
Исходное описание задания: https://files.hexlet.app/a/2ipc5m

Открыть [демо первого проекта на Railway](https://calendar-app-production-a0a0624f.up.railway.app).

## Материалы первого проекта

- [Исходная спецификация и API-контракт](https://github.com/ilanders/ai-for-developers-project-386/issues/3).
- [План и решения по реализации](https://github.com/ilanders/ai-for-developers-project-386/issues/17).
- [Словарь](GLOSSARY.md) и [архитектурные решения](docs/adr/), перенесённые в этот репозиторий.

## Поведение сервиса

- Владелец один, задан заранее. Он создаёт Типы встреч и просматривает все свои предстоящие Записи. Тип встречи содержит название (1–100 символов после удаления внешних пробелов), необязательное описание (до 1000 символов после удаления внешних пробелов) и длительность; названия уникальны без учёта регистра. Длительность — от 15 до 180 минут с шагом 15 минут. Типы встреч нельзя изменять или удалять.
- Гость выбирает Тип встречи и Доступное время в скользящем Окне записи из 14 календарных дат по часовому поясу `Europe/Moscow`: от сегодняшней даты включительно до даты через 13 дней включительно. Рабочие часы — понедельник–пятница, с 09:00 до 18:00 по Москве, без обеденного перерыва.
- Доступные старты идут с шагом, равным длительности выбранного Типа встречи, начиная с 09:00. Прошедшие старты не предлагаются; Запись может закончиться ровно в 18:00, но не позже.
- При создании Записи Гость указывает имя (1–100 символов после удаления внешних пробелов) и email (синтаксически корректный, до 254 символов после удаления внешних пробелов; регистр сохраняется). Время передачи — RFC 3339 со смещением `+03:00`. Аккаунт, вход и телефон не нужны.
- Интервалы Записей не могут пересекаться — в том числе у разных Типов встреч и при одновременных запросах. Если несколько запросов конкурируют за пересекающееся время, успешно создаётся не более одной Записи, остальные получают `409 SLOT_UNAVAILABLE`. Соседние интервалы разрешены.
- Список предстоящих Записей включает все Типы встреч и не ограничен Окном записи; Запись считается предстоящей, если начинается строго позже текущего момента. Списки отсортированы по времени начала, пустой список — `[]`.
- Данные хранятся в памяти процесса и сбрасываются при перезапуске.

Владелец и Гости не проходят аутентификацию. Настройки рабочего времени и часового пояса фиксированы этой спецификацией.

## API-контракт

`main.tsp` — единственный редактируемый источник API-контракта. Сгенерированная OpenAPI-спецификация находится в [`tsp-output/@typespec/openapi3/openapi.yaml`](tsp-output/@typespec/openapi3/openapi.yaml); вручную её не редактировать.

Контракт включает операции:

- `POST /api/admin/meeting-types` — создать Тип встречи.
- `GET /api/public/meeting-types` — получить Типы встреч.
- `GET /api/public/meeting-types/{meetingTypeId}/availability` — получить Доступное время в Окне записи.
- `POST /api/public/bookings` — создать Запись.
- `GET /api/admin/bookings` — получить предстоящие Записи владельца.

Ошибки возвращаются в едином JSON-формате с `code` и русским `message`; ошибки валидации (`422`) дополнительно содержат `details`. Подробные схемы, ограничения, примеры запросов и ответов — в TypeSpec и сгенерированном OpenAPI.

Сервер отклоняет некорректный HTTP-запрос до вызова операции API. Например, синтаксически неверный JSON приводит к ответу `400 INVALID_REQUEST`. Код `422` применяется при ошибке валидации данных в корректно разобранном запросе.

## Стек

- **Язык и среда:** TypeScript, Node.js 26, npm workspaces.
- **API:** Fastify 5; данные Записей и Типов встреч хранятся в памяти процесса.
- **Веб-клиент:** React 19, React Router 7, Mantine 9; Vite 8 для разработки и сборки.
- **Контракт API:** TypeSpec — редактируемый источник; из него генерируется OpenAPI 3.0, а Orval создаёт TypeScript-клиент для веб-приложения.
- **Проверки:** Vitest и Testing Library для тестов веб-клиента, Node.js test runner для API, Playwright для браузерных сценариев; Oxlint и Oxfmt для линтинга и форматирования.

## Запуск в Docker и публикация

Корневой `Dockerfile` собирает веб-клиент и API, затем запускает один Fastify-процесс. Веб-клиент и API доступны с одного origin; контейнер слушает `PORT` и привязывается к `0.0.0.0`.

Собрать и запустить образ локально на порту `8080`:

```bash
docker build -t ai-calendar .
docker run --rm -p 8080:8080 -e PORT=8080 ai-calendar
```

После запуска откройте [http://localhost:8080](http://localhost:8080).

Данные Типов встреч и Записей хранятся только в памяти процесса, без внешней базы данных. Они сбрасываются при перезапуске или повторном деплое сервиса; бесплатный тариф Railway может усыплять сервис после простоя, поэтому данные также могут потеряться при его возобновлении. Не запускайте несколько экземпляров: каждый хранит независимое состояние.

Сервис не использует аутентификацию: страницы и API Владельца доступны всем посетителям публичной ссылки. Используйте только демонстрационные данные и не указывайте личную информацию.

### MCP для OpenCode

В `.opencode/opencode.jsonc` настроен удалённый Railway MCP без секретов. Выполните `opencode mcp list`; если Railway требует авторизацию, откройте `/mcps`, выберите Railway и пройдите OAuth в браузере. OpenCode хранит OAuth-данные вне репозитория.

`.opencode/opencode.jsonc.example` содержит безопасный пример подключения Render MCP. Если он нужен вместо или вместе с Railway, добавьте его запись `render` в `mcp.servers`; не заменяйте существующий конфиг целиком. Если Render уже подключён на пользовательском уровне, повторная настройка не нужна.

## OpenCode в GitHub Actions

Четыре самостоятельных workflow запускают OpenCode CLI 2.5.1 через `opencode run --standalone`. Ручной вызов работает по новой команде владельца, например `/oc explain this issue`. Автотриаж разбирает новые обращения доверенных авторов, независимое ревью проверяет PR в `main`, а еженедельный аудит проверяет production-зависимости.

События, примеры команд, модель, права, фильтры, тайм-ауты, результаты и диагностика описаны в [руководстве по OpenCode](docs/agents/opencode-operations.md). Перед запуском владелец сверяет [список настроек](docs/agents/opencode-operations.md#действия-владельца). Правила согласования и публикации находятся в [документации GitHub Issues](docs/agents/issue-lifecycle.md), порядок учёта запросов — в [описании бюджета](docs/agents/opencode-budget.md).

### Результаты работы с OpenCode

В [задаче #30](https://github.com/ilanders/ai-for-developers-project-387/issues/30) собраны результаты проверки автоматизации. Для демонстрации использованы два обращения. На отмене Записи проверили автотриаж и подготовку спецификации. Для реализации взяли уже согласованные задачи по фильтру Записей.

#### От обращения до спецификации

1. Владелец открыл [обращение об отмене Записи](https://github.com/ilanders/ai-for-developers-project-387/issues/39) без команды `/oc`. [Автотриаж](https://github.com/ilanders/ai-for-developers-project-387/actions/runs/49763664110) запустился при создании обращения. Бот [предложил категорию и статус, задал семь вопросов](https://github.com/ilanders/ai-for-developers-project-387/issues/39#issuecomment-7765651038).
2. В [ответе с командой `/oc to-spec`](https://github.com/ilanders/ai-for-developers-project-387/issues/39#issuecomment-7765669977) владелец уточнил, какие Записи можно отменять, когда освобождается время и как обрабатывать ошибки. [OpenCode](https://github.com/ilanders/ai-for-developers-project-387/actions/runs/49763894574) создал [дочернюю спецификацию #40](https://github.com/ilanders/ai-for-developers-project-387/issues/40). На этом проверка завершилась. Отмена Записей пока не реализована.

#### От согласования до ревью

1. Для [фильтра предстоящих Записей](https://github.com/ilanders/ai-for-developers-project-387/issues/18) уже существовали [спецификация #19](https://github.com/ilanders/ai-for-developers-project-387/issues/19) и два зависимых тикета — [выбор Типа встречи](https://github.com/ilanders/ai-for-developers-project-387/issues/20) и [пустой результат с возвратом ко всем Записям](https://github.com/ilanders/ai-for-developers-project-387/issues/21).
2. Владелец [подтвердил спецификацию и оба тикета в исходном обращении](https://github.com/ilanders/ai-for-developers-project-387/issues/18#issuecomment-7767104172). По команде `/oc implement-spec` [агент](https://github.com/ilanders/ai-for-developers-project-387/actions/runs/49773208925) выполнил задачи по порядку и открыл [PR #41](https://github.com/ilanders/ai-for-developers-project-387/pull/41).
3. Для коммита `b2896f4` прошли [CI](https://github.com/ilanders/ai-for-developers-project-387/actions/runs/49774478440) и [проверка Хекслета](https://github.com/ilanders/ai-for-developers-project-387/actions/runs/49774478464). [Тесты страницы Владельца](https://github.com/ilanders/ai-for-developers-project-387/blob/b2896f4a0b65624fec410f06526b8b684289bf82/apps/web/test/OwnerPage.test.tsx) проверяют фильтрацию и возврат ко всем Записям. [Браузерный прогон Playwright](https://github.com/ilanders/ai-for-developers-project-387/actions/runs/49774508439) проверяет бронирование и конфликт времени. [Независимое ревью OpenCode](https://github.com/ilanders/ai-for-developers-project-387/pull/41#issuecomment-7769219940) не выявило дефектов.
4. Владелец [попросил проверить фильтр в браузере](https://github.com/ilanders/ai-for-developers-project-387/pull/41#issuecomment-7802211029) и [указал на риск ложного успеха теста](https://github.com/ilanders/ai-for-developers-project-387/pull/41#discussion_r4960330446). Поиск текста в сохранённом DOM-узле мог пройти, даже если список уже исчез со страницы. [Одна команда](https://github.com/ilanders/ai-for-developers-project-387/pull/41#issuecomment-7802245255) передала оба замечания [агенту в Actions](https://github.com/ilanders/ai-for-developers-project-387/actions/runs/50026482418).
5. В той же ветке `feat/owner-booking-type-filter` агент [внёс обе правки](https://github.com/ilanders/ai-for-developers-project-387/pull/41#issuecomment-7802346174). В [коммите `1a28cd86c1df24674e48cbc2e599145991200e30`](https://github.com/ilanders/ai-for-developers-project-387/commit/1a28cd86c1df24674e48cbc2e599145991200e30) тест страницы повторно ищет список после ошибки, а [новый сценарий Playwright](https://github.com/ilanders/ai-for-developers-project-387/blob/1a28cd86c1df24674e48cbc2e599145991200e30/apps/web/e2e/owner-booking-filter.spec.ts) проверяет выбор типа и сброс.
6. [Браузерная проверка](https://github.com/ilanders/ai-for-developers-project-387/actions/runs/50027213081) этого SHA прошла. В Chromium для типа «Альфа» видны две записи, для «Бета» одна, для пустого типа ни одной. После нажатия «Показать все записи» снова выбраны «Все типы», состав и порядок совпадают с исходными. [Артефакт с отчётом, трассировками и SHA](https://github.com/ilanders/ai-for-developers-project-387/actions/runs/50027213081/artifacts/17101903106) хранится 14 дней.
7. [Контрольное падение и успешный повтор](https://github.com/ilanders/ai-for-developers-project-387/pull/41#issuecomment-7802384605) показывают, что сценарий ловит поломку сброса. В локальной копии отключили обработчик кнопки. На строке 83 вместо `all` остался ID пустого типа. После восстановления кода того же SHA тест прошёл без изменений.
8. После правок прошли [CI](https://github.com/ilanders/ai-for-developers-project-387/actions/runs/50027204096) и [Hexlet](https://github.com/ilanders/ai-for-developers-project-387/actions/runs/50027204253). [Независимое ревью](https://github.com/ilanders/ai-for-developers-project-387/pull/41#issuecomment-7802428442) подтвердило устранение обоих замечаний.
9. После трёх допущенных запросов ([исправление](https://github.com/ilanders/ai-for-developers-project-387/actions/runs/50026482418), [проверка замечаний](https://github.com/ilanders/ai-for-developers-project-387/actions/runs/50027375188), [сверка SHA](https://github.com/ilanders/ai-for-developers-project-387/actions/runs/50028110231)) [четвёртый запрос](https://github.com/ilanders/ai-for-developers-project-387/pull/41#issuecomment-7802479660) остановлен до запуска модели. [Лог Admit request](https://github.com/ilanders/ai-for-developers-project-387/actions/runs/50028195589/job/154219290129) показывает `3/3`. Бот [сообщил о limit_exhausted](https://github.com/ilanders/ai-for-developers-project-387/pull/41#issuecomment-7802508330) на SHA `1a28cd86c1df24674e48cbc2e599145991200e30`. Поэтому контрольный запуск завершился с ожидаемым статусом `failure`.
10. 17 декабря 2026 года владелец [подтвердил проверку исправлений и результатов CI, Hexlet и Playwright](https://github.com/ilanders/ai-for-developers-project-387/pull/41#issuecomment-7802741163), затем [влил PR #41 в main](https://github.com/ilanders/ai-for-developers-project-387/commit/f56d3b3fb4ca80f9cd2461d5f38b505a5a998d10). Код и тесты в `apps/` совпадают с проверенной версией `1a28cd8`.

#### Что пришлось уточнить

- **Состояние задач.** В [ответе на `/oc explain this issue`](https://github.com/ilanders/ai-for-developers-project-387/issues/18#issuecomment-7765667919) агент предложил создать уже существующие тикеты. Проверка дочерних задач через `gh issue view 19 --json subIssues` показала оба тикета. В команду реализации включили их номера и порядок выполнения, чтобы избежать дублей.
- **Права на публикацию.** Персональный токен был создан в профиле GitHub. Чтобы workflow мог опубликовать ветку и PR, его значение отдельно добавили в секреты Actions репозитория под именем `AGENT_GITHUB_TOKEN`. Поэтому автором PR указан владелец. Для комментариев и задач workflow использует встроенный `GITHUB_TOKEN`, и их публикует `github-actions[bot]`.

#### Аудит зависимостей

[Аудит production-зависимостей](https://github.com/ilanders/ai-for-developers-project-387/actions/workflows/opencode-audit.yml) запускается по понедельникам в 09:17 UTC. Артефакты Actions доступны 14 дней, копии отчётов сохранены в репозитории.

17 декабря 2026 года [ручной запуск из main](https://github.com/ilanders/ai-for-developers-project-387/actions/runs/50019999860) на коммите `e17b16853e6db91c6315b6718c8df86c555617cd` не выявил известных уязвимостей в production-зависимостях API и веб-клиента. Агент записал [результат npm audit](docs/audit/50019999860.json) в [журнал #43](https://github.com/ilanders/ai-for-developers-project-387/issues/43).

Для проверки защиты от дублей на том же коммите дважды запустили аудит с `training=true`. [Первый прогон](https://github.com/ilanders/ai-for-developers-project-387/actions/runs/50020153764) создал [задачу #44](https://github.com/ilanders/ai-for-developers-project-387/issues/44) по вымышленной уязвимости `training-001` в `@example/audit-training`. Это учебный пример. [Повторный прогон](https://github.com/ilanders/ai-for-developers-project-387/actions/runs/50020335181) получил побайтно идентичный [учебный отчёт](docs/audit/50020153764-training.json). Агент обновил [учебный журнал #45](https://github.com/ilanders/ai-for-developers-project-387/issues/45), сохранив ссылки на оба запуска. Среди открытых и закрытых задач по этой находке осталась только #44. В этом сценарии защита от дублей сработала.

## Установка

```bash
git clone https://github.com/ilanders/ai-for-developers-project-387.git
cd ai-for-developers-project-387
mise run install
mise exec -- npm exec --workspace=@ai-calendar/web -- playwright install chromium
```

Требуемые версии Node.js и npm заданы в `mise.toml` и корневом `package.json`. Chromium нужен для браузерных тестов в `mise run check`.

## Использование

После установки запустите приложение через `mise run dev` и откройте [http://localhost:5173](http://localhost:5173). API доступен на [http://127.0.0.1:3000](http://127.0.0.1:3000). Для отдельного запуска используйте `mise run dev:api` или `mise run dev:web`.

Полная проверка выполняется командой `mise run check`. Отдельные задачи доступны через `mise run test`, `mise run lint`, `mise run typecheck` и `mise run build`. После сборки API можно запустить командой `mise run start:api`.

Сгенерировать OpenAPI и SDK после изменения `main.tsp`:

```bash
mise exec -- npm run generate:contract
```

Проверка `mise run check` повторяет генерацию и обнаруживает изменения и новые файлы в каталогах артефактов.

---

<details>
<summary>Автоматические тесты Хекслета</summary>

Тесты запускаются на каждый коммит. За запуск отвечает файл `.github/workflows/hexlet-check.yml` — не удаляйте и не переименовывайте ни его, ни репозиторий.

</details>
