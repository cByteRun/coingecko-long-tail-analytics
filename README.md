# Solana Long Tail Analytics

Проект для хакатона CoinGecko × Superteam. Сейчас проверяем данные и выбираем сценарий аналитики Solana. Первый кандидат — короткий ежедневный обзор DEX-пулов с проверяемыми выводами. [Карточка трека](https://superteam.fun/earn/listing/long-tail-analytics-data-and-media-with-coingecko-data)

## Локальный запуск

1. Используйте Node.js 24. Для нового клона скопируйте `.env.example` в `.env` и задайте в нём `COINGECKO_API`.
2. Из корня проекта запустите `node --use-system-ca --env-file=.env scripts/dev.mjs`.
3. Откройте [локальную страницу](http://127.0.0.1:4173/) и нажмите **Load pool sample**, чтобы получить выборку реальных DEX-пулов Solana.

Установить npm-зависимости для прототипа не требуется. Узнать, у скольких пулов доступны полные окна OHLCV, можно командой `node --use-system-ca --env-file=.env scripts/pilot.mjs`. Флаг `--active` ограничивает выборку пулами с оборотом от $500 за 24 часа.

## CoinGecko в Codex

В локальном `.codex/config.toml` зарегистрированы `coingecko-docs` для поиска по документации и `coingecko` для доступа к данным. На этом Windows-хосте `coingecko` запускает официальный пакет `@coingecko/coingecko-mcp@1.11.3` из `%LOCALAPPDATA%/CodexCoinGeckoMcp`. Локальный процесс читает `COINGECKO_API` из `.env` и передаёт ключ клиенту CoinGecko. Обе записи видны через `codex mcp get <name>`. Чтобы загрузить конфигурацию и установленный навык, откройте новый чат Codex в этом проекте. [Инструкция CoinGecko MCP](https://docs.coingecko.com/ai-integration/mcp-server) · [Инструкция Codex MCP](https://learn.chatgpt.com/docs/extend/mcp?surface=cli)

## Документы

- [Обновлённый бриф](docs/BRIEF.md)
- [Сравнение идей и результаты пилота](docs/PRODUCT.md)
- [Архитектура окружения](docs/ARCHITECTURE.md)
- [План до подачи](docs/ROADMAP.md)

**Подача закрывается 15 декабря в 23:59 UTC, 16 декабря в 04:59 по Кызылорде.** [Подтверждение срока подачи](https://tally.so/r/4arjxO)
