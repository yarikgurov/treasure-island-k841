# Остров сокровищ: Погоня за золотом

Учебный браузерный 2D-платформер по мотивам советского мультфильма «Остров сокровищ» с клиент-серверной архитектурой.

## План разработки

1. FastAPI: пользователи, JWT, серверные сессии, прогресс, достижения, лидерборд, Swagger.
2. Vue 3 + Phaser: три уровня, аркадная физика, враги, монеты, состояния игры, звук и адаптивный интерфейс.
3. Тестирование: unit/API/security/data-integrity/cross-browser, Postman, Lighthouse и реестр реально исправленных дефектов.
4. Сдача: исходный код, Docker Compose, GitHub Actions, DOCX-отчёт по ГОСТ, Postman-коллекция.

## Структура

```text
.
├── backend/                 # FastAPI, SQLAlchemy, JWT, pytest
│   ├── app/
│   │   ├── routers/         # auth, progress, leaderboard
│   │   ├── config.py        # настройки окружения
│   │   ├── database.py      # подключение и создание схемы
│   │   ├── models.py        # users, sessions, progress
│   │   ├── schemas.py       # Pydantic-контракты
│   │   ├── security.py      # Argon2/bcrypt, JWT, refresh rotation
│   │   └── main.py          # приложение и Swagger
│   └── tests/
├── src/
│   ├── api/                 # REST-клиент и восстановление сессии
│   ├── components/          # игровой canvas и элементы UI
│   ├── game/                # Phaser-сцена и чистая игровая логика
│   └── App.vue              # меню, профиль, лидерборд
├── tests/                   # Vitest и браузерные проверки
├── docs/                    # тестовая документация и протоколы
├── postman/                 # коллекция, окружение и Newman-отчёт
├── .github/workflows/ci.yml # lint, tests, build
├── docker-compose.yml       # frontend + backend + PostgreSQL
└── Dockerfile               # production-сборка
```

## Быстрый локальный запуск для разработки

Требуются Node.js 20+ и Python 3.12+.

```bash
python -m pip install -r backend/requirements-dev.txt
npm ci
npm run dev
```

Откройте `http://localhost:7100`. Команда запускает Vue и FastAPI; без внешних переменных для локального предпросмотра используется SQLite. Production-профиль использует PostgreSQL.

Swagger: `http://localhost:8000/docs`.

## Запуск с PostgreSQL через Docker Compose

```bash
copy .env.example .env
docker compose up --build
```

Откройте `http://localhost:7100`. Этот профиль не проверен в текущей среде, поскольку Docker здесь недоступен.

## Управление

- `A` / `D` или `←` / `→` — движение;
- `W`, `↑` или `Space` — прыжок;
- `P` или `Esc` — пауза;
- `M` — включить/выключить звук;
- на мобильном устройстве — экранные кнопки.

Цель — пройти три уровня, собирать монеты, избегать врагов и добраться до сундука. Прыжок сверху на врага нейтрализует его; столкновение сбоку отнимает жизнь. После трёх потерянных жизней игра заканчивается.

## API

- `POST /api/auth/register`
- `POST /api/auth/login`
- `POST /api/auth/refresh`
- `POST /api/auth/logout`
- `GET /api/me`
- `DELETE /api/me`
- `GET /api/progress`
- `PUT /api/progress`
- `GET /api/progress/{user_id}` — проверка владельца
- `GET /api/leaderboard`

Прогресс синхронизируется после уровня и завершения забега. При конфликте двух вкладок применяется optimistic locking (`version`), а клиент объединяет максимальные значения и достижения. Оффлайн-изменения помещаются в очередь и отправляются после восстановления соединения.

## Проверки

```bash
npm run lint
npm run test:unit
npm run build
python -m ruff check backend
python -m pytest backend/tests -q
```

При запущенных серверах:

```bash
npx playwright install chromium firefox
npm run test:e2e
npm run postman
node scripts/lighthouse.mjs
python scripts/measure_api.py
```

Postman-коллекция: `postman/treasure-island.postman_collection.json`. Результаты: `postman/newman-report.json`, `docs/evidence/`. Полный план тестирования и реестр дефектов: `docs/TESTING.md`, `docs/DEFECTS.md`.

GitHub Actions (`.github/workflows/ci.yml`) запускается на push/PR в `main`: backend с PostgreSQL 16, frontend lint/unit/build, Newman и Chromium E2E. Удалённый прогон не выполнялся при подготовке локального проекта.

## Безопасность и ограничения

Пароли хранятся только в bcrypt-хэше. Refresh-токены хранятся как HMAC-SHA256, ротируются и привязываются к активной серверной сессии. SQL-запросы параметризуются SQLAlchemy, Vue экранирует пользовательский текст по умолчанию. Сервер ограничивает значения и скачки прогресса.

Это учебный MVP, а не защищённая экономика соревновательной игры: клиентская игровая логика принципиально может быть изменённой. Для настоящих соревнований требуется серверная проверка игровых событий или replay-верификация.
