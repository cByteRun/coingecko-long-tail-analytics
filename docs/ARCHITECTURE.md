# Архитектура окружения

## Что работает локально

Интерфейс использует HTML, CSS и JavaScript. Node.js 24 обслуживает статические файлы и выполняет запрос к CoinGecko на серверной стороне. Прототип работает без сборщика и npm-зависимостей.

```mermaid
flowchart LR
    UI["HTML / CSS / JavaScript"] --> API["Локальный Node · GET /api/pools"]
    API --> CG["CoinGecko Pro · Megafilter Solana"]
    CG --> API
    API --> UI
    Pilot["Node · пилот OHLCV"] --> CG2["CoinGecko Pro · Pool OHLCV"]
```

| Файл | Назначение |
| --- | --- |
| `public/index.html`, `public/styles.css`, `public/app.js` | Просмотр выборки пулов и переход на GeckoTerminal |
| `scripts/dev.mjs` | Локальный сервер, 60-секундный кэш выборки, явные маршруты для публичных ресурсов |
| `scripts/coingecko.mjs` | REST-клиент с тайм-аутом и заголовком `x-cg-pro-api-key` |
| `scripts/pilot.mjs` | Проверка покрытия истории на двух страницах пулов |
| `scripts/coingecko-mcp.mjs` | Локальный запуск официального MCP с Analyst-ключом |
| `.codex/config.toml` | Локальная конфигурация MCP с путями этого компьютера и адресом Docs MCP |

## Данные и ключ

REST использует `COINGECKO_API` из локального `.env`. Браузер запрашивает `/api/pools` и получает только название, адрес, резерв, оборот и время получения выборки. Локальный сервер слушает `127.0.0.1:4173`. В интерфейсе отображается атрибуция CoinGecko и GeckoTerminal. [Megafilter](https://docs.coingecko.com/reference/pools-megafilter) · [Атрибуция](https://brand.coingecko.com/resources/attribution-guide)

Пилот использует `/onchain/networks/solana/pools/{address}/ohlcv/minute` с `aggregate=15`. Он проверяет все 24 отметки времени в каждом шестичасовом окне. Запросы ограничены четырьмя одновременными на пачку. [Pool OHLCV](https://docs.coingecko.com/reference/pool-ohlcv-contract-address)

## Путь до публичного демо

Если выбираем ежедневный обзор, ближайший срез можно считать отдельным Node-скриптом с серверным ключом и отдавать статическому интерфейсу как JSON с уже подготовленным результатом. В каждом выпуске сохраняем время среза, фильтры, число пулов, суммы и ссылки на источники. Частоту обновления и размещение определяем после первого работающего выпуска.
