# Техническая концепция

Solana Long Tail Analytics состоит из локального дашборда, REST-клиента CoinGecko и JSON-снимка. Документ описывает текущую сборку. Следующий пользовательский сценарий описан в [продуктовой концепции](CONCEPT.md).

## Компоненты

```mermaid
flowchart LR
    Browser["HTML / CSS / JavaScript"] -->|"Просмотр · GET /api/pools"| Server["Node.js · dev.mjs"]
    Browser -->|"Refresh snapshot · POST /api/pools/refresh"| Server
    Server --> Store["Нормализация и запись · snapshot.mjs"]
    Store <-->|"Чтение / замена"| Data["data/solana-pools.json"]
    Store --> Client["REST-клиент · client.mjs"]
    Client -->|"Megafilter · networks=solana"| Gecko["CoinGecko API"]
    CLI["pnpm usage / pnpm pilot"] --> Client
```

## Карта файлов

```text
package.json                          команды dev, pilot, usage и версия pnpm
pnpm-workspace.yaml                   расположение пакетов в apps/ и packages/
pnpm-lock.yaml                        единый lockfile монорепозитория
.nvmrc                                версия Node.js для nvm
.env.example                          имена переменных для локальной настройки
.gitignore                            правила исключения ключей и локальных данных

apps/dashboard/package.json           точка запуска дашборда и workspace-зависимость
apps/dashboard/src/dev.mjs            HTTP-сервер, статика, REST, обработка ошибок
apps/dashboard/src/snapshot.mjs       нормализация, JSON, атомарная замена снимка
apps/dashboard/public/index.html      разметка экрана, действия и атрибуция
apps/dashboard/public/app.js          чтение и обновление снимка, вывод таблицы
apps/dashboard/public/styles.css      оформление экрана и таблицы

packages/coingecko/package.json       публичный импорт клиента и команды пакета
packages/coingecko/client.mjs         REST-запросы, тайм-аут и фильтры Solana-пулов
packages/coingecko/pilot.mjs          проверка полноты двух окон OHLCV
packages/coingecko/usage.mjs          проверка минутного лимита и кредитов
scripts/coingecko-mcp.mjs             запуск локального CoinGecko MCP из Codex

README.md                             обзор, запуск и проверка глазами пользователя
AGENTS.md                             правила ведения и обновления документации
docs/BRIEF.md                         требования конкурса и комплект подачи
docs/CONCEPT.md                       продуктовый сценарий и границы MVP
docs/ARCHITECTURE.md                  устройство приложения и контракт данных
docs/PRODUCT.md                       варианты продукта и результаты проверки данных
docs/ROADMAP.md                       этапы реализации и подготовки демо

.env                                  локальный ключ CoinGecko
.codex/config.toml                    локальные настройки MCP для этого компьютера
data/solana-pools.json                последний успешный снимок, создаётся при обновлении
```

## Выбор технологий

| Решение | Для чего |
| --- | --- |
| Node.js 24 и `node:http` | Локальная раздача статики и серверные REST-запросы к CoinGecko |
| HTML, CSS и JavaScript | Таблица и действия в браузере без шага сборки |
| pnpm Workspace | Дашборд подключает общий клиент `@long-tail/coingecko` через `workspace:*` |
| JSON на диске | Повторяемый срез для просмотра, скачивания и расчёта метрик |

[Документация pnpm Workspace](https://pnpm.io/workspaces/)

## Модель данных

| Поле | Значение |
| --- | --- |
| `schemaVersion` | Версия структуры снимка, сейчас `1` |
| `asOf` | Время получения среза в UTC. Отображаемая дата в браузере зависит от его часового пояса. |
| `source` | Провайдер и путь CoinGecko API |
| `selection` | Сеть, границы возраста, сортировка и страница |
| `pools[]` | Адрес, название, ID DEX и токенов пары, время создания, резерв и цена в USD |
| `pools[].volumeUsd`, `pools[].priceChangePct` | Оборот в USD и изменение цены в процентах, окна `h1`, `h6`, `h24` |
| `pools[].trades24h` | Число покупок и продаж за сутки |

Текущий фильтр берёт первую страницу Megafilter (`networks=solana`, `pool_created_hour_min=12`, `pool_created_hour_max=72`, `sort=pool_created_at_desc`). В ней до 20 пулов. Пропущенные числовые поля сохраняются как `null`. [Контракт Megafilter](https://docs.coingecko.com/reference/pools-megafilter)

## HTTP API и жизненный цикл снимка

| Метод | Успешный ответ | При ошибке |
| --- | --- | --- |
| `GET /` | HTML дашборда | `500`, если файл интерфейса нечитаем |
| `GET /api/pools` | `200` и JSON снимка, либо `null` до первой записи | `500`, если файл нечитаем или JSON повреждён |
| `POST /api/pools/refresh` | `200` и новый снимок | `403` для запроса со сторонним `Origin`, `429` при ограничении частоты, `502` при остальных ошибках обновления |

У JSON-маршрутов ответы `403`, `429`, `500` и `502` содержат поле `error`. Для неверного метода сервер отвечает `405` с пустым телом. Одновременные обновления в одном процессе делят один запрос. Сервер записывает результат во временный файл рядом со снимком и заменяет основной файл после успешной записи. Если CoinGecko недоступен, прежний снимок можно прочитать и скачать.

## Интеграции и доступ

- Локальный сервер слушает `127.0.0.1`. Браузер работает с ним по HTTP, а сервер обращается к CoinGecko с `COINGECKO_API` из `.env`. Статика отдаётся по трём явным маршрутам. Ссылки на пулы и атрибуция лежат в интерфейсе. [Атрибуция](https://brand.coingecko.com/resources/attribution-guide)
- Данные Solana приходят через CoinGecko Onchain API. Прямой RPC и транзакции относятся к будущим интеграциям. Для них можно рассмотреть `@solana/kit`. [Solana JavaScript SDK](https://solana.com/developers/docs/clients/official/javascript)
- MCP используется в Codex отдельно от дашборда. Локальный `.codex/config.toml` подключает удалённый Docs MCP и официальный пакет CoinGecko MCP через `scripts/coingecko-mcp.mjs`. На Windows для локального MCP проверена версия `1.11.3`. [CoinGecko MCP](https://docs.coingecko.com/ai-integration/mcp-server)

## Лимиты и частота

На замере 8 декабря 2026 года ключу было доступно **500 запросов в минуту**, **500 000 кредитов в месяц**, остаток составлял **499 901**. Текущее значение показывает `pnpm usage`. Минутный лимит учитывает в том числе ошибки API. [API Usage](https://docs.coingecko.com/reference/api-usage) · [Правила учёта запросов](https://docs.coingecko.com/docs/errors-and-rate-limits)

| Сценарий | Запросы к CoinGecko |
| --- | --- |
| Открыть страницу или скачать JSON | 0 |
| Нажать **Refresh snapshot** | 1 |
| Запустить пилот OHLCV на 40 пулах | До 42 |
| Обновление раз в минуту, оценка | 44 640 за 31 день, около 9% квоты |

Снимок обновляется вручную. Для текущей частоты достаточно одного сохранённого файла. В интерфейсе указывается время получения данных.

## Проверка и развитие

| Что проверить | Как |
| --- | --- |
| Запуск монорепозитория | `pnpm install --frozen-lockfile`, затем `pnpm dev` |
| Снимок и скачивание | Обновить данные с ключом, сверить время с `asOf`, перезагрузить страницу и скачать JSON |
| Поведение без ключа | Открыть сохранённый снимок без ключа и убедиться, что неудачное обновление оставляет прежние данные |
| Покрытие OHLCV | Выполнить `pnpm pilot` и `pnpm pilot --active`, сверить счётчики полных окон |

Текущий файл хранит последний срез. Для постоянных ссылок на выпуски потребуется сохранять каждый опубликованный выпуск под собственным идентификатором вместе с параметрами выборки. [План до подачи](ROADMAP.md)
