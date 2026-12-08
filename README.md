# Solana Long Tail Analytics

Проект для хакатона CoinGecko × Superteam. Первый кандидат — ежедневный обзор DEX-пулов Solana с проверяемыми выводами. [Карточка трека](https://superteam.fun/earn/listing/long-tail-analytics-data-and-media-with-coingecko-data)

## Локальный запуск

Используйте Node.js 24 и pnpm 11.25.0. Для репозитория в WSL запускайте команды из Ubuntu. Если используете nvm, `nvm use` выберет версию из `.nvmrc`.

```sh
pnpm install
pnpm dev
```

Откройте [локальный дашборд](http://127.0.0.1:4173/). Для первого обновления скопируйте `.env.example` в `.env` и укажите `COINGECKO_API`. Кнопка **Refresh snapshot** обновляет [локальный JSON](data/solana-pools.json), **Download JSON** скачивает его. При открытии страница читает сохранённые данные. Можно работать с готовым снимком без ключа и сети.

- `pnpm usage` проверяет остаток кредитов и минутный лимит ключа.
- `pnpm pilot` проверяет полноту OHLCV. Флаг `--active` оставляет пулы с оборотом от $500 за 24 часа.
- `apps/dashboard` содержит интерфейс на HTML, CSS и JavaScript и локальный сервер. `packages/coingecko` содержит REST-клиент и аналитические команды.

## How CoinGecko API is used

Дашборд получает одну страницу Megafilter с новыми DEX-пулами Solana при каждом ручном обновлении. Снимок включает метаданные пула, резерв, объём за 1, 6 и 24 часа, динамику цены и число сделок. Сбор работает на сервере с ключом из `.env`. Повторное открытие страницы расходует 0 запросов. [Megafilter](https://docs.coingecko.com/reference/pools-megafilter) · [Проверка лимитов](https://docs.coingecko.com/reference/api-usage)

## How Solana is used

Все пулы в выборке находятся на Solana. Ссылки из таблицы открывают конкретные пулы в GeckoTerminal. Ончейн-данные предоставляет CoinGecko, поэтому `@solana/web3.js` для текущего дашборда не требуется. Для прямой интеграции с Solana через RPC или транзакции рассмотрим `@solana/kit`. [Условия трека](docs/BRIEF.md#eligibility) · [SDK Solana](https://solana.com/developers/docs/clients/official/javascript)

## CoinGecko в Codex

В локальном `.codex/config.toml` зарегистрированы `coingecko-docs` для поиска по документации и `coingecko` для доступа к данным. На этом Windows-хосте `coingecko` запускает официальный пакет `@coingecko/coingecko-mcp@1.11.3` из `%LOCALAPPDATA%/CodexCoinGeckoMcp`. Локальный процесс читает `COINGECKO_API` из `.env` и передаёт ключ клиенту CoinGecko. Обе записи видны через `codex mcp get <name>`. Чтобы загрузить конфигурацию и установленный навык, откройте новый чат Codex в этом проекте. [Инструкция CoinGecko MCP](https://docs.coingecko.com/ai-integration/mcp-server) · [Инструкция Codex MCP](https://learn.chatgpt.com/docs/extend/mcp?surface=cli)

## Документы

- [Обновлённый бриф](docs/BRIEF.md)
- [Сравнение идей и результаты пилота](docs/PRODUCT.md)
- [Архитектура и бюджет запросов](docs/ARCHITECTURE.md)
- [План до подачи](docs/ROADMAP.md)

**Подача закрывается 15 декабря в 23:59 UTC, 16 декабря в 04:59 по Кызылорде.** [Подтверждение срока подачи](https://tally.so/r/4arjxO)
