# Проверка Solana DEX Overview

**final result: passed**

Эталон для этой итерации — задачи аналитика из продуктовой концепции и палитра Solana. Новый экран сверён с рабочим срезом CoinGecko на локальном терминале. [Концепция](docs/CONCEPT.md) · [Solana Brand Guidelines](https://solana.com/branding)

| Проверка | Результат |
| --- | --- |
| Настольный вид при 1440 × 1000 CSS px | Первый экран показывает охват выборки, концентрацию оборота, свечи выбранной пары, секторный сигнал и D7/D30. Панель выживаемости перенесена рядом с секторным сигналом после первой проверки. Одноимённые пары различаются по DEX. |
| Текущий локальный срез | Загружены свечи для пары Solana. Фильтр Solana сократил список до пяти пулов. Выбор другого DEX обновил заголовок и свечи, переключение на 4h отработало. При отсутствии сопоставимого среза доступен Share. |
| Ротация | На отдельном стенде SQLite в памяти смоделирован сопоставимый предыдущий срез. Проверены подписанные положительные и отрицательные изменения, вклад конкретных пулов, переключение Share и переход в Narrative Pulse. |
| Запуски и выпуск | New launches открывает соответствующий режим DEX Radar. Create recap переносит выбранный сектор в Media Studio. D7/D30 отображают отсутствие измерений на рабочем срезе. |
| Мобильный вид при 390 × 844 CSS px | Страница осталась шириной 375 px, широкая таблица прокручивается внутри панели. |
| Сборка | Установка по lockfile, сборка и три теста прошли. При проверенных сценариях ошибок в консоли браузера нет. |

Настольный снимок `alpha-desk-dex-overview.jpg` и мобильный `alpha-desk-dex-mobile.jpg` находятся в папке визуализаций чата.

## Фоновые иллюстрации модулей

Проверены пять модульных заголовков, существующий фон Overview и иллюстрация опубликованного выпуска. При 1440 px WebP размещены справа в заголовках. При 390 px они опущены к нижнему краю и приглушены. После корректировки рисунок кошелька различим, а его форма остаётся доступной. Все пять файлов размером 960 × 320 загружаются локально и суммарно занимают около 165 КиБ. [Референс shadcnstudio](https://shadcnstudio.com/illustrations)

Пять прозрачных исходников созданы встроенным ImageGen. Итоговые WebP сохранены в `public/illustrations/`. Общая инструкция и дополнения для каждого мотива:

```text
Create one isolated original decorative illustration for the right side of a dark B2B Solana on-chain research terminal header. Match the spirit of shadcnstudio Beam, Orbit and Card Stack compositions: clean engineering line art, open and carefully composed, thin luminous traced strokes sharply rendered at small size, a few connection dots, very restrained gradient accents. Use a genuinely alpha-transparent background. Wide 3:1 aspect, main art in centered safe area 80% width and 68% height with generous empty margins, extremely minimal. Palette only #9945FF and #B998FF with a few #14F195 and #74F8CB highlights, sparse dots. Intended to be displayed on #151520. No text, numbers, logos, icons from an existing product, background fill, big shadows, realistic objects, decals, thick boxes, or 3D glowing blobs.

narratives.webp — A directional flow map where three sparse purple routes representing sectors split, and one bright mint route receives more flow and ends at a highlighted node. A little dotted distribution and curved branching paths.
dex.webp — A precision orbital radar with an arc sweep highlighting a row of two tiny pool nodes and one prominent mint node, thin open concentric rings, and stippled grid. No literal data chart.
intelligence.webp — Three aligned translucent inspection slices separated in perspective with a simple central prism and a mint-illuminated concentration cluster; quiet dotted scanning guides. No shield or lock.
wallet.webp — Two overlapping, airy orbital loops, one violet sector circuit and one mint portfolio circuit; a central cluster of three nodes makes the overlap legible. No storefront or bankcard.
media.webp — Three slim offset editorial sheets assembling into one finished card. The back sheet contains a connected dot trace, front sheet contains a restrained little evidence grid and one mint focus point. No typography.
```
