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

Стек выбран под три условия сдачи: живое приложение по ссылке, публичный репозиторий и непрерывный сбор срезов для форвард-теста. Решение зафиксировано 12 декабря 2026 года.

| Слой | Выбор | Почему |
| --- | --- | --- |
| Язык | TypeScript везде, `strict` | Одни типы ответов REST на сервере и в браузере. Ошибка в поле методики видна до запуска |
| Сервер | Node.js 24, Express 5 | Express уже работает в проекте. Node 24 запускает `.ts` без сборки через удаление типов, поэтому код пишется с `erasableSyntaxOnly` |
| Данные CoinGecko | Официальный SDK `@coingecko/coingecko-typescript` | Уже используется, покрывает все эндпоинты из таблицы ниже, включая `trades/range` и `liquidity_events` |
| Solana | `@solana/kit` | Сверка последней подписи пула по RPC |
| База | Neon Postgres, Drizzle ORM, драйвер `pg` | Форвард-тест требует срезов за 7 дней и больше, которые переживают перезапуск и деплой. SQLite на диске сервера этого не гарантирует. Drizzle даёт типизированную схему и SQL-миграции |
| Валидация | Zod | Схемы ответов в `shared/` проверяют и сервер, и клиент |
| Фронтенд | React 19, TypeScript, Vite | Четыре экрана с фильтрами, таблицей и общими компонентами доказательств. Все экраны всё равно переписываются, а компоненты и общие типы окупаются уже на втором экране |
| Маршруты и данные в браузере | React Router, TanStack Query | Постоянные адреса экранов и отчётов, кэш и повторный запрос без своего кода |
| Таблица | TanStack Table | Уже используется в Screener: сортировка и фильтры без готового визуального стиля |
| Графики | Lightweight Charts | Уже используется для свечей и резерва |
| Стили | Свои CSS-токены, без UI-фреймворка | Дизайн-токены и шрифты терминала уже есть. Собственный вид отличает продукт от шаблонной админки |
| Share-карточки | Satori и `@resvg/resvg-js` на сервере | PNG и OG-изображение отчёта: ссылка в X разворачивается карточкой с доказательством |
| Тесты | Vitest | Один раннер для `shared/`, сервера и компонентов, работает с конфигурацией Vite |
| Деплой | Долгоживущий Node-процесс без засыпания и Neon | Планировщик должен собирать срез каждый час. Serverless-функции и бесплатные тарифы со сном его останавливают |

**Не используем:**

- **MUI.** Даёт узнаваемый вид Material, тяжёлый бандл и тратит время на перекраску под уже готовые токены терминала. Для четырёх экранов хватает своих компонентов и TanStack Table.
- **Обычные HTML, CSS и JS.** Подходят для статичной страницы, но у нас общие с сервером типы методики, один и тот же блок доказательств на трёх экранах и состояние фильтров. Без компонентов и типов эта логика дублируется.
- **Next.js.** Серверный рендеринг не нужен для дашборда за ключом API, а планировщику всё равно нужен отдельный процесс.
- **ECharts.** Treemap секторов заменяется таблицей, свечи остаются в Lightweight Charts.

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
├── package.json                 [переделать]                       скрипты dev, build, test, db; имя token-pulse
├── pnpm-workspace.yaml          [есть]                             настройки pnpm
├── pnpm-lock.yaml               [есть]                             зафиксированные зависимости
├── .nvmrc                       [есть]                             Node.js 24
├── .env.example                 [переделать]                       COINGECKO_API и DATABASE_URL без значений
├── tsconfig.json                [новый]                            strict, erasableSyntaxOnly для запуска .ts в Node
├── vite.config.ts               [новый]                            сборка web/, прокси /api на Express
├── drizzle.config.ts            [новый]                            Drizzle Kit: схема и миграции
├── drizzle/                     [новый]                            SQL-миграции Postgres
├── shared/                                                         общий код сервера и браузера
│   ├── schemas.ts               [новый]                            Zod-схемы ответов REST и выведенные типы
│   └── methodology.ts           [новый]                            версия методики, пороги состояний и признаков
├── server/                                                         Node.js и Express на TypeScript
│   ├── index.ts                 [из server.js]                     точка входа, HTTP и планировщик
│   ├── app.ts                   [из src/app.js]                    Express, статика web/dist, /research/{id}
│   ├── routes.ts                [из src/routes.js]                 маршруты четырёх экранов и валидации
│   ├── coingecko.ts             [из src/coingecko.js]              единственная точка вызова CoinGecko SDK
│   ├── solana.ts                [из src/solana.js]                 Solana Kit, сверка последней подписи по RPC
│   ├── cache.ts                 [из src/cache.js]                  LRU и TTL по эндпоинтам
│   ├── scheduler.ts             [из src/scheduler.js]              сбор среза при старте и раз в час
│   ├── math.ts                  [из src/intelligence/metrics.js]   суммы и доли с проверкой пропусков
│   ├── db/
│   │   ├── schema.ts            [новый]                            Drizzle-схема таблиц
│   │   └── client.ts            [из src/database.js]               пул pg к Neon и экземпляр Drizzle
│   ├── universe/                                                   кого наблюдаем
│   │   ├── launches.ts          [из src/dex/new-pools.js]          когорта: new_pools и Megafilter
│   │   ├── trending.ts          [из src/dex/trending.js]           trending-пулы дня для проверки жизни
│   │   ├── pools.ts             [из src/dex/megafilter.js]         резерв, оборот, покупатели, launchpad
│   │   ├── trades.ts            [из src/intelligence/traders.js]   сделки пула за 48 часов через trades/range
│   │   ├── liquidity.ts         [новый]                            события add и remove ликвидности пула
│   │   ├── holders.ts           [из src/intelligence/holders.js]   крупнейшие держатели и их динамика
│   │   └── sectors.ts           [из src/market/categories.js]      сектор токена по onchain-категориям
│   ├── detectors/                                                  собственные детекторы рыночных событий
│   │   ├── vitality.ts          [новый]                            Market Vitality: последняя сделка, окна, кошельки
│   │   ├── zombie.ts            [новый]                            Organic Demand: пять признаков и Anomaly Score
│   │   ├── exit.ts              [новый]                            Exit Capacity: позиция держателя против резерва
│   │   ├── revival.ts           [новый]                            Revival Radar: возврат оборота и новых кошельков
│   │   └── drain.ts             [новый]                            вывод ликвидности после пополнения
│   ├── lifecycle/                                                  как развиваются события
│   │   ├── classify.ts          [новый]                            правила состояний v0
│   │   ├── transitions.ts       [новый]                            переходы между срезами и путь токена
│   │   ├── survival.ts          [из src/dex/survival.js]           D0 / D1 / 2–89 / 90+ и D7/D30 по DEX
│   │   └── sectors.ts           [из src/market/history.js]         состояния и выживаемость по секторам
│   ├── evidence/                                                   Evidence Engine
│   │   ├── evidence.ts          [из src/intelligence/*]            доказательства: сделки, кошельки, резерв
│   │   ├── context.ts           [из src/intelligence/security.js]  GT Score, authorities, is_anomalous
│   │   └── invariants.ts        [новый]                            бизнес-инварианты перед публикацией
│   └── media/                                                      Media Studio
│       ├── daily.ts             [из src/media/recap.js]            отчёт дня и сохранение
│       └── card.ts              [из src/media/infographic.js]      PNG-карточка и OG-изображение
├── web/                                                            React и TypeScript, сборка Vite
│   ├── index.html               [из public/index.html]             оболочка приложения
│   ├── public/
│   │   ├── token-pulse.svg      [новый]                            знак и favicon
│   │   └── fonts/               [из public/fonts/]                 локальные WOFF2 и лицензии
│   └── src/
│       ├── main.tsx             [новый]                            монтирование, QueryClient, Router
│       ├── App.tsx              [из public/js/app.js]              оболочка, навигация, маршруты
│       ├── api.ts               [из public/js/api.js]              клиент REST на типах shared/
│       ├── format.ts            [из public/js/state.js]            форматирование чисел и времени
│       ├── styles/
│       │   ├── tokens.css       [из public/css/tokens.css]         палитра, цвета состояний, плотность
│       │   └── base.css         [из public/css/*]                  шрифты, оболочка, таблицы, карточки
│       ├── components/
│       │   ├── StateBadge.tsx   [новый]                            бейдж состояния
│       │   ├── Evidence.tsx     [новый]                            признак с порогом и ссылкой
│       │   ├── DataTable.tsx    [новый]                            TanStack Table для Screener
│       │   └── Chart.tsx        [из public/js/charts.js]           Lightweight Charts
│       └── screens/
│           ├── MarketPulse.tsx  [из public/js/overview.js]         состояния, переходы, секторы
│           ├── Screener.tsx     [из public/js/dex-scanner.js]      фильтры по состоянию и сектору
│           ├── Autopsy.tsx      [из public/js/holders.js]          признаки, Exit Capacity, ссылки
│           └── Research.tsx     [из public/js/media.js]            отчёт, карточка и текст для X
├── validation/
│   ├── labels.csv               [новый]                            ручная разметка 30–50 токенов
│   └── forward-test.md          [новый]                            состояния среза и проверка через 7 дней
├── scripts/
│   ├── coingecko-mcp.mjs        [есть]                             CoinGecko MCP для разработки
│   ├── usage.ts                 [из scripts/usage.mjs]             проверка квоты через /key
│   ├── label.ts                 [из scripts/pilot.mjs]             выгрузка токенов для разметки
│   └── validate.ts              [новый]                            точность на разметке и итог форвард-теста
├── test/                        [переделать]                       Vitest: детекторы, инварианты, маршруты
├── docs/
│   ├── BRIEF.md                 [есть]                             требования организаторов, без правок
│   ├── CONCEPT.md               [есть]                             продукт, пользователь, методика
│   └── ARCHITECTURE.md          [есть]                             этот документ
├── AGENTS.md                    [есть]                             правила работы с проектом
└── README.md                    [переделать]                       запуск и где судье проверить каждый критерий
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
| `GET /api/pulse` | Market Pulse | Число токенов в каждом состоянии, переходы за 24 часа, распределение последней сделки, разрез по DEX, launchpad и сектору, проверка trending-пулов, размер когорты, время среза |
| `GET /api/tokens?state=&sector=&minScore=&minReserve=` | Token Screener | Токены когорты с состоянием, сектором, Anomaly Score, резервом, оборотом и возрастом |
| `GET /api/tokens/{mint}` | Token Autopsy | Состояние, признаки с доказательствами, Exit Capacity, события ликвидности, история переходов, кошельки, внешний контекст, ссылки |
| `GET /api/tokens/{mint}/candles?interval=1h` | Token Autopsy | Свечи основного пула |
| `GET /api/validation` | Daily Research | Точность на размеченном наборе и итог последнего форвард-теста |
| `POST /api/snapshots/refresh` | все | Ручной сбор среза, проверка `Origin` |
| `POST /api/research`, `GET /api/research/{id}`, `GET /research/{id}`, `GET /research/{id}.png` | Daily Research | Создать отчёт дня, прочитать JSON, открыть публичную страницу с OG-тегами, получить карточку |

Схемы ответов описаны в `shared/schemas.ts`. Сервер по умолчанию слушает loopback. Для публичного демо доступ к POST-маршрутам определяется отдельно.

## Хранилище

Neon Postgres, схема в `server/db/schema.ts`, миграции в `drizzle/`. Строка подключения — `DATABASE_URL` в `.env`.

| Таблица | Содержимое |
| --- | --- |
| `snapshots(id, as_of, payload jsonb)` | Срез когорты: источник, пулы с резервом, оборотом, счётчиками сделок, DEX, launchpad и сектором, статусы источников |
| `token_states(mint, as_of, state, score, signals jsonb)` | Состояние токена на срез, Anomaly Score, значения признаков детекторов с порогами методики |
| `transitions(mint, as_of, from_state, to_state)` | Переходы между состояниями |
| `liquidity_events(tx_hash, pool, kind, volume_usd, sender, at)` | События ликвидности для доказательств вывода средств |
| `forecasts(mint, as_of, state, check_at, outcome)` | Состояние как прогноз и фактический исход через 7 дней |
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

```text
src/                           переносится в server/ на TypeScript
public/                        переносится в web/ на React
server.js                      заменяется server/index.ts
src/wallet/                    балансы, сделки и экспозиция кошелька
src/market/sectors.js          входит в server/universe/sectors.ts
src/dex/ohlcv.js               входит в server/evidence/evidence.ts
public/js/narratives.js        Narrative Pulse
public/js/heatmap.js           ECharts treemap, секторы показываются таблицей
public/js/wallet.js            Phantom и просмотр адреса
public/js/navigation.js        входит в web/src/App.tsx
public/alpha-desk.svg, .png    прежний знак
public/desk-flow.svg           иллюстрация Overview
public/illustrations/          фоны пяти модулей Alpha Desk
public/tokens/                 логотипы крупных активов
scripts/build.mjs              заменяется Vite
data/                          SQLite и снимок версии 1, заменяются Neon
```

Зависимости `echarts`, `esbuild`, `lucide-static` и `@tanstack/table-core` удаляются. Добавляются `react`, `react-dom`, `react-router`, `@tanstack/react-query`, `@tanstack/react-table`, `lucide-react`, `drizzle-orm`, `pg`, `satori`, `@resvg/resvg-js`, а для разработки — `typescript`, `vite`, `@vitejs/plugin-react`, `drizzle-kit`, `vitest`. Остаются `express`, `zod`, `lru-cache`, `lightweight-charts`, `@solana/kit` и `@coingecko/coingecko-typescript`.
