# Token Pulse — архитектура

Token Pulse собирает когорту новых токенов Solana, сохраняет срезы пулов и сделок в SQLite, присваивает каждому токену состояние жизненного цикла и отдаёт четыре экрана из одного Express-сервера. Ключ CoinGecko остаётся на сервере. [Продуктовая концепция](CONCEPT.md)

Документ описывает целевую структуру после смены позиционирования 12 декабря 2026 года. Метки в карте файлов показывают, что уже есть в коде и что предстоит сделать:

- `[есть]` — файл работает и остаётся без смысловых изменений;
- `[переделать]` — файл остаётся, содержимое меняется под Token Pulse;
- `[из …]` — новый файл собирается из существующего кода, исходный файл удаляется;
- `[новый]` — файла ещё нет.

Код прежнего терминала Solana Alpha Desk, который не попал в карту, удаляется — список в конце документа.

**MVP Scope.** Lifecycle Screener, Token Autopsy, Zombie Detector, Survival Analytics и Daily Research — бизнес-ценность каждого компонента описана в [концепции](CONCEPT.md#mvp-scope). Покрытие всех DEX — целевой scope. Для MVP необходимо честно обозначить фактическое покрытие API и доступную историю данных. Позиционирование: GeckoTerminal tracks prices. Token Pulse tracks the life of markets.

## Карта файлов

```text
token-pulse/
├── server.js                [есть]                             точка входа, HTTP и планировщик
├── package.json             [переделать]                       команды и зависимости, имя token-pulse
├── pnpm-workspace.yaml      [есть]                             настройки pnpm и сборки esbuild
├── pnpm-lock.yaml           [есть]                             зафиксированные зависимости
├── .nvmrc                   [есть]                             Node.js 24
├── .env.example             [есть]                             шаблон переменных без ключей
├── src/
│   ├── app.js               [переделать]                       Express, статические файлы, /research/{id}
│   ├── routes.js            [переделать]                       маршруты четырёх экранов
│   ├── coingecko.js         [есть]                             CoinGecko SDK и серверная авторизация
│   ├── solana.js            [переделать]                       Solana Kit, сверка последней подписи по RPC
│   ├── cache.js             [есть]                             LRU и TTL для детализации
│   ├── database.js          [переделать]                       SQLite: срезы, состояния, переходы, отчёты
│   ├── scheduler.js         [переделать]                       сбор среза при старте и по интервалу
│   ├── validators.js        [есть]                             Zod, адреса Solana, UUID
│   ├── universe/
│   │   ├── launches.js      [из dex/new-pools.js]              когорта новых токенов и их пулов
│   │   └── pools.js         [из dex/megafilter.js]             резерв, оборот, DEX, миграция
│   ├── signals/
│   │   ├── trades.js        [из intelligence/traders.js]       сделки пула за 48 часов
│   │   ├── activity.js      [новый]                            последняя сделка, окна, кошельки
│   │   ├── liquidity.js     [новый]                            изменение резерва между срезами
│   │   └── zombie.js        [новый]                            пять признаков и Anomaly Score
│   ├── lifecycle/
│   │   ├── classify.js      [новый]                            правила состояний v0
│   │   ├── transitions.js   [новый]                            переходы между срезами
│   │   └── survival.js      [из dex/survival.js]               D0 / D1 / 2–89 / 90+ и D7/D30
│   ├── autopsy/
│   │   └── evidence.js      [из intelligence/*]                доказательства статуса токена
│   └── research/
│       ├── daily.js         [из media/recap.js]                отчёт дня и сохранение
│       └── infographic.js   [из media/infographic.js]          данные карточки для X
├── public/
│   ├── index.html           [переделать]                       оболочка четырёх экранов
│   ├── token-pulse.svg      [новый]                            знак и favicon
│   ├── fonts/               [есть]                             локальные WOFF2 и лицензии
│   ├── css/
│   │   ├── fonts.css        [есть]                             регистрация шрифтов
│   │   ├── tokens.css       [переделать]                       палитра, цвета состояний, плотность
│   │   ├── layout.css       [есть]                             оболочка и навигация
│   │   ├── components.css   [есть]                             кнопки, таблицы, карточки, бейджи
│   │   └── screens.css      [из overview.css + analytics.css]  сетки экранов
│   ├── js/
│   │   ├── app.js           [переделать]                       маршрутизация экранов и обновление
│   │   ├── api.js           [есть]                             клиент REST API
│   │   ├── navigation.js    [есть]                             адреса экранов и меню
│   │   ├── state.js         [есть]                             состояние и форматирование
│   │   ├── charts.js        [есть]                             Lightweight Charts
│   │   ├── market-pulse.js  [из overview.js]                   счётчики, переходы, кривая жизни
│   │   ├── screener.js      [из dex-scanner.js]                TanStack Table, фильтры по состоянию
│   │   ├── autopsy.js       [из holders.js]                    признаки, кошельки, резерв, ссылки
│   │   └── research.js      [из media.js]                      отчёт, PNG и текст для X
│   └── build/               вне Git                            собранный браузерный JS
├── scripts/
│   ├── build.mjs            [есть]                             сборка esbuild
│   ├── coingecko-mcp.mjs    [есть]                             CoinGecko MCP для разработки
│   ├── usage.mjs            [есть]                             проверка квоты
│   └── label.mjs            [из pilot.mjs]                     выгрузка токенов для ручной разметки
├── test/                    [переделать]                       расчёты, состояния, маршруты
├── data/
│   └── token-pulse.sqlite   вне Git                            срезы, состояния и отчёты
├── docs/
│   ├── BRIEF.md             [есть]                             требования организаторов, без правок
│   ├── CONCEPT.md           [есть]                             продукт, пользователь, методика
│   └── ARCHITECTURE.md      [есть]                             этот документ
├── AGENTS.md                [есть]                             правила работы с проектом
└── README.md                [есть]                             запуск и проверка экранов
```

## Поток данных

1. **Когорта.** Планировщик раз в час читает `{solana}/new_pools` и Megafilter с сортировкой по времени создания пула. Каждый новый mint попадает в когорту с датой первого наблюдения. Для токенов Pump.fun фиксируется момент миграции, когда появляется пул на внешнем DEX.
2. **Срез пулов.** Для пулов когорты сохраняются резерв, оборот `h1/h6/h24`, число покупок и продаж, цена и DEX.
3. **Сделки.** Для токенов со сделками за последние 24 часа запрашиваются сделки пула за 48 часов с `tx_from_address`, `kind`, `volume_in_usd` и `block_timestamp`. Запрос идёт с `include_anomalous=true`, флаг `is_anomalous` сохраняется отдельно.
4. **Признаки и состояние.** `signals/*` считает метрики, `zombie.js` — Anomaly Score, `classify.js` присваивает состояние по приоритету из [концепции](CONCEPT.md#состояния-токена), `transitions.js` записывает изменения.
5. **Отчёт дня.** `research/daily.js` фиксирует агрегаты среза и топ переходов в неизменяемый отчёт с UUID.

Бюджет запросов ограничен квотой Analyst: 500 тыс. вызовов и 500 RPM до 31 декабря 2026 года. Сделки запрашиваются только для токенов, у которых изменился оборот или последняя сделка, детализация кэшируется на 2–5 минут.

## CoinGecko API

`{solana}` означает `/onchain/networks/solana`.

| Задача | Эндпоинт CoinGecko |
| --- | --- |
| Новые токены и пулы | `{solana}/new_pools`, `/onchain/pools/megafilter` с сортировкой по `pool_created_at` |
| Резерв и оборот | `{solana}/pools/multi/{addresses}` |
| Сделки за 48 часов | `{solana}/pools/{address}/trades?trading_period=7d&cursor=…` или выборка по диапазону времени, план Analyst |
| Свечи для Autopsy | `{solana}/pools/{address}/ohlcv/{timeframe}` |
| Токен и держатели | `{solana}/tokens/{mint}`, `/info`, `/top_holders`, `/holders_chart`, `/top_traders` |

[Pool trades](https://docs.coingecko.com/reference/pool-trades-contract-address) · [Megafilter](https://docs.coingecko.com/reference/pools-megafilter) · [OHLCV](https://docs.coingecko.com/reference/pool-ohlcv-contract-address)

**Solana.** Вселенная ограничена mint и пулами сети Solana. `solana.js` через Solana Kit сверяет время последней подписи по адресу пула с последней сделкой CoinGecko для Autopsy. Ссылки ведут на Solscan для mint, кошельков и транзакций и на GeckoTerminal для пула.

## REST приложения

| Маршрут | Экран | Ответ |
| --- | --- | --- |
| `GET /api/pulse` | Market Pulse | Число токенов в каждом состоянии, переходы за 24 часа, распределение последней сделки, размер когорты, время среза |
| `GET /api/tokens?state=&minScore=&minReserve=` | Token Screener | Токены когорты с состоянием, Anomaly Score, резервом, оборотом и возрастом |
| `GET /api/tokens/{mint}` | Token Autopsy | Состояние, признаки с доказательствами, история переходов, кошельки, ссылки |
| `GET /api/tokens/{mint}/candles?interval=1h` | Token Autopsy | Свечи основного пула |
| `POST /api/snapshots/refresh` | все | Ручной сбор среза, проверка `Origin` |
| `POST /api/research`, `GET /api/research/{id}`, `GET /research/{id}` | Daily Research | Создать отчёт дня, прочитать JSON, открыть публичную страницу |

Сервер по умолчанию слушает loopback. Для публичного демо доступ к POST-маршрутам определяется отдельно.

## Хранилище

| Таблица | Содержимое |
| --- | --- |
| `snapshots(time, payload)` | Срез когорты: `asOf`, источник, пулы с резервом, оборотом и счётчиками сделок, статусы источников |
| `token_states(mint, asOf, state, score, signals)` | Состояние токена на срез, Anomaly Score и значения пяти признаков с порогами методики |
| `transitions(mint, asOf, from, to)` | Переходы между состояниями |
| `reports(id, payload)` | Неизменяемый отчёт дня: агрегаты, топ переходов, входные числа, версия методики |

Пример записи `token_states.signals`:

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
  "anomalousShare": 0.18
}
```

## Строгие требования

1. **Состояние — эвристика, а не вердикт.** Интерфейс показывает число сработавших признаков и фразу «манипуляция не доказана». Проценты вероятности запрещены до калибровки.
2. **Каждая цифра воспроизводима.** У агрегата есть время среза, размер когорты, знаменатель и версия методики. Отчёт хранит входные числа.
3. **Пропуск — это Unknown.** Отсутствие сделок или резерва в ответе источника не превращается в Dormant.
4. **Цифры исследования CoinGecko не смешиваются с нашими.** Market Pulse показывает их рядом, с подписью о разнице методик: bonding curve против всех пулов после миграции.
5. **Атрибуция CoinGecko** на каждом экране и в PNG отчёта.
6. **Ключ только на сервере.** `COINGECKO_API` читается из `.env`, браузер получает нормализованные ответы.

## Удаляется вместе со сменой концепции

```text
src/market/                    секторы, категории и ротация
src/wallet/                    балансы, сделки и экспозиция кошелька
src/dex/trending.js            трендовые пулы
src/dex/ohlcv.js               переносится в autopsy/evidence.js
src/intelligence/metrics.js    доли секторов и отклонение цены
public/js/narratives.js        Narrative Pulse
public/js/heatmap.js           ECharts treemap
public/js/wallet.js            Phantom и просмотр адреса
public/css/overview.css        заменяется screens.css
public/css/analytics.css       заменяется screens.css
public/alpha-desk.svg, .png    прежний знак
public/desk-flow.svg           иллюстрация Overview
public/illustrations/          фоны пяти модулей Alpha Desk
public/tokens/                 логотипы крупных активов
data/solana-pools.json         снимок версии 1
```

Зависимость `echarts` удаляется вместе с treemap. `lucide-static` остаётся для иконок, `@solana/kit` — для сверки по RPC.
