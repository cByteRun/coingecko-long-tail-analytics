# Token Pulse

**Solana Token Lifecycle Intelligence.** Исследовательская платформа жизнеспособности токенов Solana на данных CoinGecko. Каждый новый токен получает состояние — Alive, Declining, Zombie, Dormant, Reviving или Unknown — с объяснением, почему. Zombie Detector отделяет органическую торговлю от активности, которую поддерживает узкий круг кошельков. [Трек Long Tail на Superteam Earn](https://superteam.fun/earn/listing/long-tail-analytics-data-and-media-with-coingecko-data)

Основа — [исследование CoinGecko](https://www.coingecko.com/research/publications/average-lifespan-of-pumpfun-tokens): у 68,67% из 18,67 млн токенов Pump.fun последняя сделка приходится на день создания. Token Pulse превращает этот ретроспективный срез в ежедневную аналитику и учитывает торговлю после миграции на DEX.

> **Статус на 12 декабря 2026 года.** Пять экранов Token Pulse работают на живых данных CoinGecko: Market Pulse, Token Screener, Token Autopsy, Survival Study и Daily Research. Стек и карта файлов — в [архитектуре](docs/ARCHITECTURE.md#стек).

## Запуск в Ubuntu

Требуются Node.js 24 и pnpm 11.25.0. Скопируйте `.env.example` в `.env`. `COINGECKO_API` включает план Analyst; без ключа сервер читает публичный onchain API GeckoTerminal медленнее, с паузами из-за лимита. `DATABASE_URL` подключает Neon; без него данные хранятся во встроенном Postgres (PGlite) в `data/pglite`.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Откройте [http://localhost:5173](http://localhost:5173). Сервер API слушает `127.0.0.1:8787`, первый срез собирается при запуске и затем каждые `SNAPSHOT_INTERVAL_MINUTES` (по умолчанию 15). Переходы состояний появляются со второго среза. `pnpm snapshot` собирает срез вручную, `pnpm build && pnpm start` запускает собранную версию на порту 8787, `pnpm typecheck` проверяет типы.

**Vercel.** `vercel.json` собирает `web/dist`, отдаёт `/api` функцией `api/index.ts` и раз в час вызывает `/api/cron/snapshot`. Для деплоя нужны `DATABASE_URL` (Neon), `COINGECKO_API` и `CRON_SECRET`.

## Экраны

| Экран | Маршрут | Что показывает |
| --- | --- | --- |
| **Market Pulse** | `/pulse` | Вывод дня «N из M трендовых пулов торгуются как зомби», состояния trending-токенов, поток когорты Launchpad → DEX → состояние, выживаемость по возрасту, секторы и launchpad, последние переходы. `View full analysis` открывает превью PNG и текст для X. Оба используют сохранённый срез CoinGecko: долю токенов с зомби-сигналами, ликвидность, объём за 24 часа и число активных кошельков по пулам за 24 часа. `Post on X` открывает текстовый черновик, `Export PNG` скачивает карточку. |
| **Token Screener** | `/screener` | Готовые запросы, фильтры, Anomaly Score, Exit Capacity, панель токена, экспорт CSV. `Share Token Card` открывает карточку выбранного токена. Экран показывает время загрузки среза и предлагает повторить запрос при ошибке или по истечении 15 секунд |
| **Token Autopsy** | `/autopsy/{mint}` | Причина состояния, торговые признаки, Exit Capacity и журнал доказательств. `Create Token Share Card` готовит текст и PNG с состоянием токена, зомби-сигналами, резервом пула и оценкой выхода. `Market Share Card` открывает общий отчёт |
| **Survival Study** | `/survival` | Кривые выживаемости, сравнение launchpad, Launchpad × Sector, поток когорты. `Share Study` готовит карточку и текст по выбранным фильтрам |
| **Daily Research** | `/research/{id}` | Неизменяемый отчёт дня, PNG-карточка и текст поста для X с атрибуцией CoinGecko |

## How CoinGecko API is used

Onchain API CoinGecko даёт новые пулы Solana, Megafilter, резервы и оборот, сделки с адресами отправителей, OHLCV и держателей. Сервер сохраняет срезы в Postgres и по ним считает состояния токенов, Anomaly Score и переходы. Цифры исследования CoinGecko о сроке жизни токенов Pump.fun служат точкой сравнения. [Эндпоинты и поток данных](docs/ARCHITECTURE.md#coingecko-api)

## How Solana is used

Вселенная продукта — mint и пулы сети Solana, включая токены после миграции с bonding curve Pump.fun на DEX. Token Autopsy ведёт к кошелькам и транзакциям в Solscan и сверяет последнюю активность пула через Solana RPC.

[Концепция](docs/CONCEPT.md) · [Архитектура](docs/ARCHITECTURE.md) · [Требования трека](docs/BRIEF.md)
