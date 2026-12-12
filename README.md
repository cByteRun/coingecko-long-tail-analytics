# Token Pulse

**Solana Token Lifecycle Intelligence.** Исследовательская платформа жизнеспособности токенов Solana на данных CoinGecko. Каждый новый токен получает состояние — Alive, Declining, Zombie, Dormant, Reviving или Unknown — с объяснением, почему. Zombie Detector отделяет органическую торговлю от активности, которую поддерживает узкий круг кошельков. [Трек Long Tail на Superteam Earn](https://superteam.fun/earn/listing/long-tail-analytics-data-and-media-with-coingecko-data)

Основа — [исследование CoinGecko](https://www.coingecko.com/research/publications/average-lifespan-of-pumpfun-tokens): у 68,67% из 18,67 млн токенов Pump.fun последняя сделка приходится на день создания. Token Pulse превращает этот ретроспективный срез в ежедневную аналитику и учитывает торговлю после миграции на DEX.

> **Статус на 12 декабря 2026 года.** Проект переходит с концепции Solana Alpha Desk на Token Pulse. Интерфейс пока показывает модули прежнего терминала. Экраны Token Pulse и их статус описаны в [концепции](docs/CONCEPT.md#четыре-экрана-mvp), план переноса файлов — в [архитектуре](docs/ARCHITECTURE.md#карта-файлов).

## Запуск в Ubuntu

Требуются Node.js 24 и pnpm 11.25.0. При использовании nvm выполните `nvm use`. Скопируйте `.env.example` в `.env` и задайте `COINGECKO_API` для запросов CoinGecko Analyst.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Откройте [локальный сервер](http://127.0.0.1:4173/) и нажмите **Refresh data**. Для другого порта запустите, например, `PORT=4174 pnpm dev`. При `SNAPSHOT_INTERVAL_MINUTES=60` планировщик делает первый сбор при запуске и затем собирает срезы раз в час. `pnpm test` проверяет расчёты и маршруты, `pnpm usage` показывает квоту.

## Экраны

| Экран | Что показывает |
| --- | --- |
| **Market Pulse** | Сколько новых токенов Solana сейчас в каждом состоянии, переходы за сутки и распределение последней сделки рядом с цифрами CoinGecko |
| **Token Screener** | Фильтр токенов по состоянию, Anomaly Score, резерву, обороту и возрасту |
| **Token Autopsy** | Почему токен получил статус: сработавшие признаки, кошельки, сделки, резерв, ссылки на Solscan и GeckoTerminal |
| **Daily Research** | Отчёт дня и инфографика для X с постоянной ссылкой |

## How CoinGecko API is used

Onchain API CoinGecko даёт новые пулы Solana, Megafilter, резервы и оборот, сделки с адресами отправителей, OHLCV и держателей. Сервер сохраняет срезы в SQLite и по ним считает состояния токенов, Anomaly Score и переходы. Цифры исследования CoinGecko о сроке жизни токенов Pump.fun служат точкой сравнения. [Эндпоинты и поток данных](docs/ARCHITECTURE.md#coingecko-api)

## How Solana is used

Вселенная продукта — mint и пулы сети Solana, включая токены после миграции с bonding curve Pump.fun на DEX. Token Autopsy ведёт к кошелькам и транзакциям в Solscan и сверяет последнюю активность пула через Solana RPC.

[Концепция](docs/CONCEPT.md) · [Архитектура](docs/ARCHITECTURE.md) · [Требования трека](docs/BRIEF.md)
