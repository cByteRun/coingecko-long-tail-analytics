# Token Pulse — архитектура

Token Pulse собирает когорту новых токенов Solana, сохраняет срезы пулов, сделок и событий ликвидности в Postgres, прогоняет их через собственные детекторы рыночных событий и отдаёт четыре экрана из одного Node-сервера. Каждый вывод сопровождается доказательствами из данных CoinGecko. Ключ CoinGecko остаётся на сервере. [Продуктовая концепция](CONCEPT.md)

Документ описывает целевую структуру после смены позиционирования 12 декабря 2026 года. Метки в карте файлов показывают, что уже есть в коде и что предстоит сделать:

- `[есть]` — файл работает и остаётся без смысловых изменений;
- `[переделать]` — файл остаётся, содержимое меняется под Token Pulse;
- `[из …]` — новый файл собирается из существующего кода, исходный файл удаляется;
- `[новый]` — файла ещё нет.

Код прежнего терминала Solana Alpha Desk, который не попал в карту, удаляется — список в конце документа.

**MVP Scope.** Lifecycle Screener, Token Autopsy, Zombie Detector, Exit Capacity, Survival Analytics и Daily Research — бизнес-ценность каждого компонента описана в [концепции](CONCEPT.md#mvp-scope). Покрытие всех DEX — целевой scope. Для MVP необходимо честно обозначить фактическое покрытие API и доступную историю данных. Позиционирование: GeckoTerminal tracks prices. Token Pulse tracks the life of markets.

## Стек

Стек выбран под три условия сдачи: живое приложение по ссылке, публичный репозиторий и непрерывный сбор срезов для форвард-теста. Решение пересмотрено 12 декабря 2026 года вместе с переносом экранов на React.

| Слой | Выбор | Почему |
| --- | --- | --- |
| Язык | TypeScript везде, `strict` | Одни типы ответов REST в `shared/types.ts` на сервере и в браузере. Node 24 запускает `.ts` сервера без сборки, поэтому код пишется с `erasableSyntaxOnly` |
| Сервер | Node.js 24, Hono | Один и тот же `app.fetch` работает в долгоживущем процессе через `@hono/node-server` и в функции Vercel |
| Данные CoinGecko | Официальный SDK `@coingecko/coingecko-typescript` | С ключом Analyst — SDK и план Pro. Без ключа тот же модуль читает публичный onchain API GeckoTerminal через очередь и кэш, чтобы демо работало сразу |
| База | Postgres и Drizzle ORM: Neon по `DATABASE_URL`, иначе встроенный PGlite в `data/pglite` | Срезы, состояния и переходы переживают перезапуск. Одна схема и одни SQL-миграции `drizzle/` для обоих вариантов |
| Фронтенд | React 19, Vite, React Router, TanStack Query | Пять экранов с общими компонентами доказательств, живое обновление раз в минуту без своего кода |
| UI | Tailwind CSS 4 и компоненты shadcn/ui на Radix | Тёмная тема терминала через CSS-переменные, таблицы, вкладки, селекты, диалоги и подсказки без чужого визуального стиля |
| Графики | Recharts | Линии, столбцы выживаемости, кольца концентрации кошельков. Cohort Flow — собственный SVG |
| Share-карточки | Satori и `@resvg/resvg-js` на сервере | PNG 1200×675 для X с атрибуцией CoinGecko |
| Валидация | Zod | Проверка mint и id в маршрутах |
| Деплой | Vercel: статика `web/dist` и функция `api/index.ts`, cron раз в час | Фронтенд и API в одном репозитории. Локально срезы собирает планировщик в `server/index.ts` |

**Не используем:** MUI, Next.js, ECharts, Lightweight Charts и Express прежнего терминала.

## Модули и бизнес-ценность

Каждый каталог кода отвечает за одну ценность продукта и один критерий организаторов. Модуль, который не даёт вывода сверх цифр со страницы CoinGecko или DexScreener, в продукт не входит.

| Модуль | Каталог | Бизнес-ценность | Что хочет CoinGecko |
| --- | --- | --- | --- |
| **Universe** | `server/universe/` | Каждый новый токен Solana под наблюдением с первого часа, с разрезом по DEX, launchpad и сектору | Раскрытие CoinGecko API |
| **Detectors** | `server/detectors/` | Собственные детекторы рыночных событий: Market Vitality, Organic Demand (Zombie Detector), Exit Capacity, Revival Radar, вывод ликвидности | Оригинальная аналитика |
| **Lifecycle** | `server/lifecycle/` | Состояние токена, переходы между срезами, выживаемость по DEX, launchpad и сектору | Возвращаемость пользователя |
| **Evidence Engine** | `server/evidence/` | Доказательства каждого вывода и бизнес-инварианты, без которых вывод не публикуется | Достоверность |
| **Media Studio** | `server/media/` | Отчёт дня и share-карточки для X с атрибуцией CoinGecko | Распространение контента |
| **Validation** | `validation/` | Размеченный набор и форвард-тест: доказанная точность состояний | Достоверность |
| **Terminal** | `web/` | Профессиональный аналитический терминал из четырёх экранов | Качественный дизайн |

## Карта файлов

```text
token-pulse/
├── package.json                 [есть]  скрипты dev, build, start, snapshot, typecheck, db:generate
├── tsconfig.json                [есть]  strict, erasableSyntaxOnly, алиасы @ и @shared
├── vite.config.ts               [есть]  сборка web/, прокси /api на Hono
├── drizzle.config.ts            [есть]  Drizzle Kit: схема и миграции
├── drizzle/                     [есть]  SQL-миграции Postgres
├── components.json              [есть]  настройки shadcn/ui
├── vercel.json                  [есть]  сборка, rewrites и cron /api/cron/snapshot
├── .env.example                 [есть]  COINGECKO_API, DATABASE_URL, интервал срезов, CRON_SECRET
├── api/index.ts                 [есть]  функция Vercel, передаёт /api в Hono
├── shared/
│   ├── types.ts                 [есть]  типы ответов REST
│   └── methodology.ts           [есть]  версия методики v0, пороги состояний и признаков
├── server/
│   ├── index.ts                 [есть]  Node-сервер, статика web/dist, планировщик срезов
│   ├── app.ts                   [есть]  маршруты Hono и обработка ошибок
│   ├── coingecko.ts             [есть]  единственная точка вызова CoinGecko, очередь, кэш, режим pro/public
│   ├── snapshot.ts              [есть]  срез: trending, new_pools, Megafilter, pools/multi, info
│   ├── store.ts                 [есть]  чтение срезов, состояний и переходов
│   ├── db/schema.ts, client.ts  [есть]  Drizzle-схема, Neon или PGlite, миграции при старте
│   ├── universe/pools.ts        [есть]  нормализация пулов, launchpad, DEX, сектор
│   ├── detectors/zombie.ts      [есть]  Zombie Detector: пять признаков, концентрация кошельков
│   ├── lifecycle/classify.ts    [есть]  правила состояний v0
│   ├── views/                   [есть]  ответы экранов: pulse, screener, autopsy, survival, common
│   └── media/
│       ├── daily.ts             [есть]  неизменяемый отчёт дня и текст поста
│       └── card.ts              [есть]  PNG-карточка для X
├── web/
│   ├── index.html               [есть]  оболочка приложения
│   ├── public/                  [есть]  знак token-pulse.svg и локальные шрифты
│   └── src/
│       ├── main.tsx             [есть]  QueryClient, Router, маршруты
│       ├── styles/globals.css   [есть]  тема Tailwind, цвета состояний
│       ├── lib/                 [есть]  api.ts, format.ts, utils.ts
│       ├── components/ui/       [есть]  компоненты shadcn/ui
│       ├── components/shell.tsx [есть]  верхняя навигация, сайдбар, поиск ⌘K, алерты
│       ├── components/common.tsx[есть]  StateBadge, TokenAvatar, Sparkline, InfoTip, Attribution
│       └── screens/             [есть]  MarketPulse, Screener, Autopsy, Survival, Research, ShareDialog
├── scripts/
│   ├── snapshot.ts              [есть]  ручной сбор среза
│   ├── usage.ts                 [есть]  квота Analyst через /key
│   └── coingecko-mcp.mjs        [есть]  CoinGecko MCP для разработки
├── validation/
│   ├── labels.csv               [новый] ручная разметка 30–50 токенов
│   └── forward-test.md          [новый] состояния среза и проверка через 7 дней
├── docs/                        [есть]  BRIEF, CONCEPT, ARCHITECTURE
├── AGENTS.md                    [есть]  правила работы с проектом
└── README.md                    [есть]  запуск и где судье проверить каждый критерий
```

## Поток данных

1. **Когорта.** Планировщик раз в час читает `new_pools` и Megafilter с сортировкой по времени создания пула. Каждый новый mint попадает в когорту с датой первого наблюдения, DEX, launchpad и сектором. Для пулов bonding curve сохраняются `launchpad_details`: процент до миграции и адрес пула назначения после неё.
2. **Срез пулов.** Для пулов когорты одним вызовом `pools/multi` сохраняются резерв, оборот `h1/h6/h24`, число покупок, продаж, покупателей и продавцов, цена и DEX.
3. **Trending-проверка.** Пулы `trending_pools` дня проходят те же детекторы. Daily Research показывает, сколько трендовых токенов на самом деле живы, а сколько показывают признаки Zombie.
4. **Сделки и ликвидность.** Для токенов со сделками за последние 24 часа запрашиваются сделки пула за точное окно 48 часов через `trades/range` с `include_anomalous=true`, флаг `is_anomalous` сохраняется отдельно. События `liquidity_events` дают добавление и вывод ликвидности с адресом отправителя.
5. **Детекторы.** `vitality.ts`, `zombie.ts`, `exit.ts`, `revival.ts` и `drain.ts` считают признаки с порогами из `shared/methodology.ts` и доказательствами.
6. **Состояние и события.** `classify.ts` присваивает состояние по приоритету из [концепции](CONCEPT.md#состояния-токена), `transitions.ts` записывает переходы, `survival.ts` и `lifecycle/sectors.ts` агрегируют выживаемость по DEX, launchpad и сектору.
7. **Инварианты.** `invariants.ts` проверяет каждый вывод перед показом и публикацией. Вывод, не прошедший проверку, получает Unknown.
8. **Отчёт дня.** `media/daily.ts` фиксирует агрегаты среза и топ переходов в неизменяемый отчёт с UUID, `card.ts` рендерит PNG-карточку и OG-изображение.
9. **Форвард-тест.** Состояния среза записываются как прогноз, через 7 дней `scripts/validate.ts` сверяет их с фактической активностью.

Бюджет запросов ограничен квотой Analyst: 500 тыс. вызовов и 500 RPM до 31 декабря 2026 года. Детальные эндпоинты (`trades/range`, `liquidity_events`, `top_holders`) вызываются только для токенов, у которых изменился оборот или последняя сделка, и для открытого Autopsy.

## CoinGecko API

Все вызовы CoinGecko идут через один серверный модуль `server/coingecko.ts` на официальном TypeScript SDK и плане Analyst. Браузер не обращается к CoinGecko, ключ не покидает сервер. Пути сверены с SDK `@coingecko/coingecko-typescript` 9.1.0. `{solana}` означает `/onchain/networks/solana`.

| Эндпоинт | Что берём | Какой вывод даёт | Модуль | Кэш |
| --- | --- | --- | --- | --- |
| `{solana}/new_pools` | Новые пулы | Когорта: токен под наблюдением с первого часа | `universe/launches.ts` | 10 мин |
| `/onchain/pools/megafilter` | Пулы Solana по DEX, сортировка по `pool_created_at` | Полная когорта, выживаемость по DEX и launchpad | `universe/launches.ts` | 10 мин |
| `{solana}/trending_pools` | Трендовые пулы дня | Жив ли тренд на самом деле: проверка детекторами для Daily Research | `universe/trending.ts` | 60 мин |
| `{solana}/pools/multi/{pools}` | Резерв, оборот, покупки и продажи, покупатели и продавцы по окнам | Market Vitality и Declining по всей когорте одним вызовом | `universe/pools.ts` | 10 мин |
| `{solana}/pools/{pool}?include_volume_breakdown=true&include_composition=true` | Разбивка объёма, состав пула, `locked_liquidity_percentage`, `launchpad_details` | Доля заблокированной ликвидности для Exit Capacity, стадия bonding curve и миграция | `universe/pools.ts` | 10 мин |
| `{solana}/tokens/{mint}/pools` | Все пулы токена | Основной пул и суммарная глубина для Exit Capacity, пул после миграции | `universe/pools.ts` | 30 мин |
| `{solana}/pools/{pool}/trades/range` | Сделки за точное окно с `tx_from_address`, `kind`, `volume_in_usd`, `is_anomalous`, до 300 на страницу | Zombie Detector и Revival Radar на воспроизводимом окне 48 часов | `universe/trades.ts` | 10 мин |
| `{solana}/pools/{pool}/liquidity_events` | События `add` и `remove` с адресом и суммой в USD | Вывод ликвидности после пополнения, падение резерва с доказательством транзакцией | `universe/liquidity.ts` | 30 мин |
| `{solana}/pools/{pool}/ohlcv/{timeframe}` | Свечи пула | Путь токена во времени в Autopsy | `evidence/evidence.ts` | 10 мин |
| `{solana}/tokens/{mint}/top_holders?include_pnl_details=true` (Beta) | 40 крупнейших держателей, средняя цена покупки, PnL | Exit Capacity: позиция против резерва и держатели в прибыли, готовые продать | `universe/holders.ts` | 60 мин |
| `{solana}/tokens/{mint}/top_traders` (Beta) | Трейдеры за жизнь токена | Концентрация оборота в Autopsy, только по запросу | `evidence/evidence.ts` | 60 мин |
| `{solana}/tokens/{mint}/holders_chart?days=7` | Число держателей во времени | Revival Radar: приток новых участников, только как контекст | `universe/holders.ts` | 6 ч |
| `{solana}/tokens/{mint}/info` | Имя, символ, authorities, `launchpad_details`, `categories`, `gt_score`, `is_honeypot` | Внешний контекст рядом с нашим выводом, сектор токена, отличие от GeckoTerminal | `evidence/context.ts`, `universe/sectors.ts` | 6 ч |
| `/onchain/categories`, `/onchain/categories/{id}/pools` | Категории GeckoTerminal и их пулы | Сектор для всей когорты без вызова `/info` на каждый токен | `universe/sectors.ts` | 6 ч |
| `/key` | Расход месячной квоты | Контроль бюджета запросов | `scripts/usage.ts` | 60 мин |

**Не используем:**

- `/onchain/wallets/{address}/balances` и `{solana}/wallets/{address}/trades` — проверка кошелька вне рамок продукта. Сделки кошелька по всем токенам могли бы доказать бот-ферму в Zombie Detector, но это отдельная методика после MVP.
- `/coins/categories/list`, `/coins/markets`, `/coins/list` — категории листинговых монет почти не покрывают новые токены. Сектор длинного хвоста дают onchain-категории и `/info`.
- `/simple/token_price` — отклонение цены не даёт вывода о жизни рынка.
- `{solana}/pools/{pool}/trades` с `trading_period` — заменён `trades/range`, чтобы окно было точным и воспроизводимым.

Доступность onchain-категорий и Beta-эндпоинтов на хакатонном ключе проверяется до реализации модулей, которые от них зависят. [Pool trades](https://docs.coingecko.com/reference/pool-trades-contract-address) · [Megafilter](https://docs.coingecko.com/reference/pools-megafilter) · [OHLCV](https://docs.coingecko.com/reference/pool-ohlcv-contract-address)

**Solana.** Вселенная ограничена mint и пулами сети Solana. `solana.ts` через Solana Kit сверяет время последней подписи по адресу пула с последней сделкой CoinGecko для Autopsy. Ссылки ведут на Solscan для mint, кошельков и транзакций и на GeckoTerminal для пула.

## REST приложения

| Маршрут | Экран | Ответ |
| --- | --- | --- |
| `GET /api/pulse?compare=1\|7\|30\|90` | Market Pulse | Состояния trending-токенов и изменение долей, вывод дня, поток когорты, выживаемость по возрасту, секторы и launchpad, последние переходы, отчёт дня |
| `GET /api/tokens` | Token Screener | Все токены последнего сохранённого среза и контекст рынка за 48 часов. Если среза ещё нет, ответ содержит пустой список и `meta.asOf: null`. При ошибке чтения сервер отвечает `503`, браузер ограничивает ожидание 15 секундами |
| `GET /api/tokens/{mint}/chart?pool=` | Token Screener | Часовые свечи за 48 часов и резерв по срезам |
| `GET /api/tokens/{mint}` | Token Autopsy | Состояние, признаки по выборке сделок, концентрация кошельков, повторяющиеся сделки, события ликвидности, Exit Capacity, журнал доказательств, вывод |
| `GET /api/survival?launchpad=&dex=&sector=&days=&age=` | Survival Study | Кривые выживаемости, launchpad, Launchpad × Sector, поток когорты, изменения за неделю |
| `GET /api/research`, `GET /api/research/{id}`, `GET /api/research/{id}/card.png?v=3` | Daily Research | Последний отчёт и библиотека, отчёт по id, PNG-карточка. Параметр версии отделяет новый макет от ранее закэшированного PNG. Карточка возвращает `404`, если отчёта нет, и `500` при ошибке рендера |
| `GET /api/tokens/{mint}/share`, `GET /api/survival/share` | Token Autopsy, Token Screener, Survival Study | Один JSON с фрагментами черновика для X (`post: string[]`) и PNG 1200 × 675 в base64 (`png: string`). Текст и изображение используют один расчёт Autopsy или Survival. Survival принимает те же фильтры, что и основной маршрут |
| `POST /api/research` | Daily Research | Новый отчёт по последнему срезу, проверка `Origin` |
| `POST /api/snapshots/refresh`, `GET /api/cron/snapshot` | все | Ручной сбор среза и cron Vercel с `CRON_SECRET` |

## Хранилище

Postgres, схема в `server/db/schema.ts`, миграции в `drizzle/` применяются при старте. Строка подключения Neon — `DATABASE_URL` в `.env`; без неё используется встроенный PGlite в `data/pglite`.

| Таблица | Содержимое |
| --- | --- |
| `tokens(mint, pool, symbol, launchpad, sector, info jsonb, pool_created_at, first_seen_at, sources)` | Токены под наблюдением, основной пул, launchpad, сектор и данные `/info` |
| `snapshots(id, as_of, source, payload jsonb)` | Срез: режим источника, список trending, ошибки источников |
| `token_states(snapshot_id, mint, as_of, state, score, trending_rank, signals jsonb, metrics jsonb, why)` | Состояние токена на срез, Anomaly Score, признаки с порогами, метрики пула и объяснение |
| `transitions(mint, as_of, from_state, to_state)` | Переходы между состояниями |
| `forecasts(mint, as_of, state, check_at, outcome)` | Планируется: состояние как прогноз и фактический исход через 7 дней |
| `reports(id uuid, as_of, payload jsonb)` | Неизменяемый отчёт дня: агрегаты, топ переходов, входные числа, версия методики |

Пример `token_states.signals`, синтетические данные:

```json
{
  "methodology": "v0",
  "window": "48h",
  "trades": 412,
  "uniqueWallets": 9,
  "lastTradeAt": "2026-12-12T09:41:00Z",
  "signals": {
    "repetition":    { "value": 0.62, "threshold": 0.4,  "hit": true },
    "cycling":       { "value": 0.55, "threshold": 0.5,  "hit": true },
    "concentration": { "value": 0.91, "threshold": 0.7,  "hit": true },
    "turnover":      { "value": 75,   "threshold": 10,   "hit": false },
    "noExpansion":   { "value": 0,    "threshold": 0,    "hit": false }
  },
  "exit": { "topHolderUsd": 7800, "reserveUsd": 3200, "ratio": 2.44, "lockedLiquidityPct": 0 },
  "drain": { "addedUsd": 5000, "removedUsd": 4800, "sameSender": true, "minutesBetween": 12 },
  "anomalousShare": 0.18
}
```

## Строгие требования

1. **Состояние — эвристика, а не вердикт.** Интерфейс показывает число сработавших признаков и фразу «манипуляция не доказана». Проценты вероятности запрещены до калибровки.
2. **Вывод, а не сырая цифра.** Каждая цифра на экране объясняет состояние рынка. Цифра, которую можно увидеть на странице CoinGecko или DexScreener без интерпретации, не выводится отдельно.
3. **Бизнес-инварианты Evidence Engine.** У вывода есть время среза, размер когорты, знаменатель, версия методики и хотя бы одно доказательство со ссылкой. Отчёт хранит входные числа. Вывод без доказательства не публикуется.
4. **Пропуск — это Unknown.** Отсутствие сделок или резерва в ответе источника не превращается в Dormant.
5. **Exit Capacity — оценка по резерву.** Показывается отношение позиции крупного держателя к резерву пула и доля заблокированной ликвидности, а не гарантия или симуляция исполнения.
6. **Цифры исследования CoinGecko не смешиваются с нашими.** Market Pulse показывает их рядом, с подписью о разнице методик: bonding curve против всех пулов после миграции.
7. **Атрибуция CoinGecko** на каждом экране, в PNG и OG-изображении отчёта.
8. **Один вход в CoinGecko и ключ только на сервере.** Все вызовы идут через `server/coingecko.ts`, `COINGECKO_API` читается из `.env`, браузер получает нормализованные ответы.

## Удаляется вместе со сменой концепции

Код прежнего терминала Solana Alpha Desk заменён новыми `server/` и `web/` и удаляется целиком:

```text
src/                           Express и модули Alpha Desk, заменены server/
public/                        HTML, CSS и JS терминала и прототип public/pulse, заменены web/
server.js                      заменён server/index.ts
scripts/build.mjs              заменён Vite
scripts/pilot.mjs, usage.mjs   usage.mjs заменён scripts/usage.ts
test/terminal.test.mjs         тесты Alpha Desk
data/                          SQLite версии 1; data/pglite остаётся локальной базой
```
