# Архитектура окружения

## Структура

| Путь | Назначение |
| --- | --- |
| `apps/dashboard/public/` | Интерфейс на HTML, CSS и JavaScript |
| `apps/dashboard/src/` | Локальный HTTP-сервер и запись JSON-снимка |
| `packages/coingecko/` | Общий REST-клиент, пилот OHLCV и проверка квоты |
| `data/solana-pools.json` | Последний успешный снимок, создаётся локально |
| `scripts/coingecko-mcp.mjs` | Локальный запуск официального MCP с Analyst-ключом |

В корне один `pnpm-lock.yaml`. Дашборд подключает клиент как `@long-tail/coingecko` через `workspace:*`. [Документация pnpm Workspace](https://pnpm.io/workspaces/)

## Поток данных

```mermaid
flowchart LR
    UI["Дашборд"] -->|"Открытие страницы · GET /api/pools"| Server["Локальный сервер Node"]
    UI -->|"Refresh snapshot · POST /api/pools/refresh"| Server
    Server -->|"Один запрос на обновление"| CG["CoinGecko Megafilter"]
    CG --> Server
    Server <-->|"Чтение и атомарная замена"| Snapshot["data/solana-pools.json"]
```

Снимок содержит версию схемы, время получения в UTC, источник, параметры отбора и до 20 пулов, созданных 12–72 часа назад. Для каждого пула сохраняем адрес, DEX, пару, время создания, цену, резерв в USD, оборот и изменение цены за 1, 6 и 24 часа, покупки и продажи за сутки. Пропущенные значения остаются `null`.

Первый `GET /api/pools` возвращает `null`, пока файла нет. После обновления страница читает файл без сети. Успешное обновление атомарно заменяет файл. При ошибке прежний снимок доступен для просмотра и скачивания. Одновременные нажатия делят один запрос. Источник указан рядом с данными. [Megafilter](https://docs.coingecko.com/reference/pools-megafilter) · [Атрибуция](https://brand.coingecko.com/resources/attribution-guide)

## Лимиты и частота

При проверке 8 декабря 2026 года `/key` показал **500 запросов в минуту** и **499 901 из 500 000 месячных кредитов** в остатке. Получить текущий остаток можно через `pnpm usage`. Минутный лимит общий для ключа и учитывает ошибки API. [CoinGecko API Usage](https://docs.coingecko.com/reference/api-usage) · [Правила учёта частоты](https://docs.coingecko.com/docs/errors-and-rate-limits)

| Сценарий | Расход |
| --- | --- |
| Открытие страницы, GET или скачивание | 0 запросов к CoinGecko |
| Одно ручное обновление | 1 запрос Megafilter |
| Гипотетическое обновление раз в минуту | 44 640 запросов за 31 день, около 9% месячной квоты |
| Отдельный пилот OHLCV на 40 пулах | До 42 запросов за запуск |

Отдельный TTL-кэш для ручного обновления не требуется. Снимок нужен для разработки и воспроизводимости. Фонового обновления нет. Megafilter не указывает в документации фиксированную частоту пересчёта, поэтому на странице показано время получения снимка. [Megafilter](https://docs.coingecko.com/reference/pools-megafilter)

## Solana

Источник уже отдаёт ончейн-данные Solana. Кошелёк, RPC-клиент и отправка транзакций не входят в текущую архитектуру. При появлении прямых RPC-вызовов или транзакций можно добавить `@solana/kit` как отдельную workspace-зависимость. [Solana JavaScript SDK](https://solana.com/developers/docs/clients/official/javascript)
