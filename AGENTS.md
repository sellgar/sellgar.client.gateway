# @gateway/client

`sellgar.client.gateway` - клиентский gateway для web-приложения интернет-магазина
`frontend/sellgar.ui.desktop`.

## Что здесь находится

- `code/src/main.ts` - HTTP bootstrap, CORS из `ORIGINS`, global validation pipe,
  exception filter и RMQ event microservice.
- Dev ORIGINS разрешает dev.sellgar.ru и точный localhost:3100 для локальной витрины через обычный Kubernetes port-forward. Отдельный HTTP-only bootstrap шлюза для обхода CORS не нужен; SessionGuard и secure cookies сохраняются.
- `code/src/app.module.ts` - минимальная композиция client gateway.
- `code/src/api/health` - базовый health endpoint для проверки запуска.
- `code/src/common` - общая инфраструктура gateway, сейчас exception filter.
- `code/src/config` - валидация обязательных env keys.

## Правила изменений

- Не копируйте admin-only auth/session/CRUD endpoints в client gateway без
  отдельного публичного client contract.
- Client gateway должен быть edge/BFF слоем для публичного storefront API и не
  владеть доменной логикой product/store/shop services.
- При добавлении storefront endpoints сначала сверяйте сервис-владелец и DTO в
  соответствующем backend service.
- Не меняйте RMQ queues/exchange без проверки `.env` контракта и потребителей
  событий.

## Проверка

Основная проверка: `yarn build`.

## Учетные записи Store

Store API возвращает offers[].records[]: uuid, article, clarifications[]
(position/value) и inventory (recordUuid, quantity, reserved, available, version).
Артикул и остаток принадлежат учетной записи. У товара/связи варианта их нет.
Каталог — product_srv; нельзя обращаться к прежнему product API или
возвращать старый offer_inventory контракт.

Storefront /v1/products и /v1/offers/:uuid передают records[] для выбора
конкретной учетной записи клиентом. Cart находится в ветке cart_srv/v1, Order — в order_srv/v1.

## Фильтры витрины

ProductsService берет обязательный shopUuid из STOREFRONT_SHOP_UUID и формирует
плоский query с пользовательскими фильтрами списка. StoreProductGateway валидирует
его и передаёт в Store. Флаги показа, статусов и остатков в этот DTO не входят. Карточка /v1/offers/:uuid и RMQ
store.offer.getByUuid принимают только UUID, без query. Store сам применяет
постоянные условия активности, видимости и наличия в SQL для списка и карточки. Gateway сохраняет проверку
принадлежности предложения настроенному магазину по offer.shopUuid. Входящий search передается в списочный
query и использует FTS Store, включая артикулы. Публичный HTTP не разрешает
переопределить обязательные условия показа. Gateway не добавляет фильтры активности
и не отбрасывает элементы ответа по статусам Product/Variant: за исключение архивных
сущностей из обычных API отвечает сервис-владелец. Отсутствующая обязательная ссылка
на Product/Variant является ошибкой контракта, а не основанием сократить страницу.
STOREFRONT_SHOP_UUID обязателен и проверяется как UUID при запуске gateway.

`GET /v1/products?categoryUuid=<UUID>&search=<text>` принимает необязательную категорию.
Для нескольких категорий параметр повторяется: `?categoryUuid=<UUID1>&categoryUuid=<UUID2>`.
Оба DTO и StoreQueryInput передают UUID или массив UUID без вычисления дерева в BFF.
Store выбирает всю ветку; shopUuid и условия витрины остаются обязательными.
Невалидный categoryUuid (включая элемент массива) даёт 400 до RMQ; отсутствие сохраняет
прежнюю выдачу, неизвестная/пустая/чужая категория — пустой список.

`brandCode` — строка или массив кодов через повторение HTTP-параметра. Query
передаётся в Store вместе с categoryUuid, search и магазином витрины. SQL-фильтром
владеет Store через проекцию Product.brandCode; BFF не запрашивает предварительно
список UUID товаров и не фильтрует готовую выдачу по бренду.

Список `/v1/products` и карточка `/v1/offers/:uuid` читают только Store.
Product/Brand не запрашиваются при пользовательском чтении; ProductGateway и
PRODUCT_COMMAND_SERVICE в ProductsModule отсутствуют. Store возвращает достаточно
данных отображения в productSnapshot/variantSnapshot. BFF только адаптирует их в
прежний публичный контракт и не сортирует/обрезает изображения повторно.
Список получает до 8 изображений по правилу SQL-запроса Store, карточка — все.
Отсутствующий снимок — ошибка контракта; fallback в Product запрещён.

## Публичное дерево категорий

`GET /v1/categories` читает существующую команду `store.category.getTree` через
StoreCategoryGateway. Магазин определяется только `STOREFRONT_SHOP_UUID`;
входящий query не меняет scope. Ответ — `{ nodes: [{ uuid, code, name, children }] }`
любой глубины в порядке Store; пустые категории не скрываются.
Версии, shopUuid, parentUuid и остальные внутренние поля в HTTP не публикуются.
Gateway проверяет вложенную форму и shopUuid upstream; чужое дерево или
невалидный ответ дают 502. Каждый узел обязан содержать code (1–256 символов,
`^[a-z0-9]+(-[a-z0-9]+)*$`), включая потомков. Сначала обновляется Store. Ответ имеет Cache-Control: no-store.
Это только чтение дерева: admin CRUD, разрешение ЧПУ и изменение выдачи товаров
сюда не добавляются. Тест: `categories.http.spec.ts`.

## Категории карточки товара

`GET /v1/offers/:uuid` передаёт `categories` из Store рядом с `offer` и `siblingOffers`.
Каждый элемент — `{ categoryUuid, items: { uuid, code, name }[] }` с путём от корня до листа.
Store владеет деревом и собирает актуальные пути. Gateway не загружает дерево админки.
Без назначенных категорий контракт возвращает пустой массив.

`siblingOffers` содержит только другие доступные предложения: публичный BFF исключает текущий offer UUID и сохраняет порядок Store. Store и admin-контракты остаются полными. Фронтенд не фильтрует и не сортирует список повторно; пустой список скрывает блок.

## Cart и сессии покупателей

- `code/src/api/identity_srv/v1`: login/session/logout и Cart socket-ticket; `code/src/api/cart_srv/v1`: собственная корзина и нормализация событий.
- Поддерживаются только покупательские аккаунты; без сессии initialize возвращает 401 и ничего не создаёт. Не принимать ownerUuid из HTTP. POST /v1/auth/session проверяет текущую сессию независимо от Cart; GET /session и socket-ticket пассивны.
- Identity возвращает проверенные ownerUuid, userId, sessionId и expiresAt. Gateway не вычисляет ownerUuid из userId/sessionId.
- `/v1/cart` использует SessionGuard; shopUuid берется из STOREFRONT_SHOP_UUID. Контекст запроса: HttpOnly client cookie, User-Agent и стабильный x-device-id.
- Renewal сохраняет owner/session; outage не очищает cookie и не превращается в гостевой вход. Logout отзывает только текущую client_gw-сессию и не закрывает корзины аккаунта.
- `/v1/auth/socket-ticket` выдает ticket только для carts: sub=userUuid (обязательный UUID покупателя), sid=sessionUuid, oid=ownerUuid, scope=carts. TTL до 60 секунд и не дольше сессии Identity.
- Domain Cart events приходят в отдельную durable AMQP_CLIENT_GATEWAY_CART_EVENT_QUEUE с DLQ. В Socket публикуется только realtime.delivery.requested.v1, один адресат на запрос.
- Projection targets не попадают в payload клиента. Для fanout UUID v5(eventUuid, cartUuid) дает стабильные разные delivery IDs; schemaVersion=2 содержит полный публичный CartEntity из существующего cart.admin.getByUuid; owner/shop/uuid сверяются с target. Provider применяет Entity напрямую, без HTTP revalidation. owner, sourceVersions и checkoutUuid в публичный payload не попадают.
- Tests: yarn build; yarn test --runInBand. Вход покупателя проверяет актуальный HTTP/RMQ helper code/scripts/smoke-customer-auth.cjs через integration-набор Identity с CLIENT_IDENTITY_SMOKE=true. Старый workspace smoke-client-cart-socket.cjs содержит прежние гостевые сценарии и не подтверждает новый auth contract.

## Порядок учётных записей

- `AccountingRecord.order` — неотрицательное целое, уникальное внутри оффера. Store возвращает records по order; дата и UUID не задают отображение.
- Metadata-команда принимает order у записи; отсутствие сохраняет текущий порядок, новая запись без order добавляется в конец. Перестановка сохраняется атомарно с версией Store Product и событием; идентичность и остатки не меняются.

## Цена учётки

Цена и история находятся в records[].currentPrice / records[].prices, запись идентифицируется recordUuid.
Общей редактируемой цены оффера нет. priceRange (min/max/currency) приходит из Store;
BFF не рассчитывает собственный диапазон. Store Product schemaVersion=3, Inventory v2.

## Контракт CI/CD

- Отдельный Docker target `tests` и job `unit` обязательны; сборка и деплой зависят от успешных юнит-тестов.
- Миграционного образа и job нет.
- CI/CD и конфигурация описаны в разделе «CI и доставка» README. Python/smoke wrappers удалены; команды Helm/kubectl видны в общих workflows.

## Order / checkout

- Подтверждение требует phone и email. Телефон приводится к международной записи
  без пробелов, скобок и дефисов и проверяется до RMQ; Order повторяет проверку.
  В публичном ответе phone/email отсутствуют; контакты сохраняет Order для сотрудников.
- Ответ `order.confirm` со ссылкой означает завершённое оформление с полным
  резервом Store. Для этой команды BFF ждёт до 30 секунд вместо обычных 5;
  timeout не означает отмену заказа. Клиент сохраняет commandId для повтора.
- `src/api/order_srv/v1` предоставляет `/v1/orders/drafts`, `/v1/orders/:externalUuid`,
  `/:externalUuid/confirm`, `/:externalUuid/pay`. Scope определяется SessionGuard и STOREFRONT_SHOP_UUID,
  owner/shop и деньги из HTTP input не передаются в Order.
- `commandId` приходит от клиента и сохраняется при повторе одной операции. Это ключ
  идемпотентности, а не источник полномочий. Cart продолжает использовать свой контракт.
- Персональная ссылка всех покупателей содержит capability в query `access`. Gateway получает
  её только в POST body `/v1/order-links/resolve`, `/v1/order-links/pay` или `/v1/order-links/cancel`.
  Все три метода требуют SessionGuard: Gateway проверяет внешний код заказа, магазин и совпадение
  владельца с текущим покупателем. Чужой заказ возвращает 404 даже при действующем токене.
  Scope команд берётся из проверенной сессии; токен не заменяет авторизацию.
- Публичный снимок исключает ownerUuid, cartUuid и expectedItemVersion. Ответы Order
  проверяются и получают Cache-Control: no-store. Capability не выводить в логи.
- `payment.test.result` остаётся внутренней интеграцией, HTTP endpoint для неё запрещён.
- Нужен AMQP_ORDER_SRV_COMMAND_QUEUE. Проверки: `yarn build`, `yarn test --runInBand`,
  workspace `node agent/scripts/smoke-order-checkout.cjs` после сборки четырёх сервисов и gateway.

### Корректировки заказа

- Публичная OrderEntity содержит обязательную `management`: текущие количества,
  суммы, оплаченная/возвращённая/ожидающая возврата сумма и признак обработки.
  Исходный snapshot остаётся соглашением на момент оформления.
- Gateway валидирует management, но не рассчитывает цены или возвраты.
  Сотрудники и их причины/история операций в публичный ответ не попадают.
  Управляющие команды доступны только через Admin gateway, не через buyer link.

- Публичный `OrderEntity` исключает phone/email во всех ответах (`get`, draft,
  confirm, pay, link resolve/pay), включая вложенный результат подтверждения.
  Это серверная allowlist, а не скрытие полей в UI. Admin-контракт не меняется.

- Публичный OrderEntity содержит `externalUuid` вида `7K3M-9R2D`, внутренний
  `uuid` исключён во всех ответах. Публичные URL и body `order-links` используют
  `externalUuid`; принимаются нижний регистр и код без дефиса. Старые UUID-адреса
  тестового контура не поддерживаются. Код не заменяет session/capability-проверку.
- Для own confirm/pay gateway получает scoped Order по внешнему коду и передаёт
  внутренний UUID в существующую команду сервиса. Это один HTTP-запрос клиента;
  подготовка и резерв остаются внутри подтверждения, повторной проверки остатков при pay нет.

- Отмена покупателем: `POST /v1/orders/:externalUuid/cancel` для текущей сессии
  и `POST /v1/order-links/cancel` для персональной ссылки. Обязательны commandId
  и expectedVersion. Linked body также содержит externalUuid и accessToken.
  Scope и автор определяются из проверенной сессии/заказа, а не body клиента.
  Разрешённые состояния и снятие резерва принадлежат Order.

- Начало оплаты own/linked требует `expectedVersion` показанного счёта вместе с
  commandId. Gateway передаёт версию покупателя в Order; не подменяет её версией
  предварительного scoped-read и не принимает сумму оплаты от клиента.

- Order принимает `partially_returned` и `returned` как серверные статусы
  оформленного частичного/полного возврата. Они не вычисляются по сумме,
  refundedAmount или наличию товара на складе. Финансовый исход не подменяет их.

## Вход покупателя

- POST /v1/auth/login передаёт login/password в identity.customer.auth.signIn. Staff-only identity.auth.signIn здесь не используется. Gateway не выбирает аккаунт или алгоритм проверки пароля.
- Контекст gateway=client_gw, fingerprint и device задаёт SessionContextService; HTTP body не переопределяет их и не задаёт ownerUuid. Сессионный секрет остаётся только в HttpOnly cookie.
- Проверка/продление/выход используют прежние identity.session.verify/renew/revoke и общий SessionService. Ошибочный вход не сбрасывает действующую сессию; сбой Identity не выдаётся за неверный пароль.
- Интеграционный helper scripts/smoke-customer-auth.cjs поднимает настоящий HTTP-модуль и отправляет запросы в тестовую очередь Identity. Запускается из integration-набора сервиса, с разными паролями staff/customer при одинаковом login.

## Customer OTP flow

`POST /v1/auth/code`, `/code/verify` и `/password` адаптируют одноимённые customer-команды Identity. Gateway добавляет доверенный session context и устанавливает прежнюю HttpOnly cookie только после результата Identity. Бизнес-FSM и вызов OTP принадлежат Identity; `/login` остаётся альтернативным входом по паролю. Новый HTTP не публикует произвольные команды OTP.

## Профиль текущего покупателя

- `GET /v1/auth/profile` защищён SessionGuard с обычным renewal. UUID берётся только из проверенного principal; query/body не выбирают пользователя.
- `identity.customer.profile.get { accountUuid }` читает профиль в Identity. Ответ HTTP: `{ user: { uuid }, person }`, где person — минимальный профиль либо null. Login, credentials, ownerUuid и session secret не публикуются.
- Проверка: profile controller/service specs, общий test/build и storefront smoke через настоящий HTTP/RMQ/PostgreSQL.
- `PATCH /v1/auth/profile` сохраняет ФИО, дату рождения и пол через `identity.customer.profile.update`. accountUuid берётся из проверенного principal, идентификаторы из body не используются. Ответ имеет ту же форму, что GET; private/no-store сохраняется. Пустое ФИО нормализуется в null, birthday принимает только календарную дату YYYY-MM-DD.

## Варианты получения на витрине

- GET `/v1/fulfillment/receiving-methods` и `/v1/fulfillment/pickup-points` защищены SessionGuard, принимают стандартный cursor query и возвращают no-store страницы. shopUuid берётся только из STOREFRONT_SHOP_UUID.
- Fulfillment возвращает включённые магазином системные pickup/courier; ПВЗ доступны только при включённом pickup и активных записи/связи. Gateway публикует только methodCode/name либо uuid/name/address/instructions; внутренние связи и версии исключены.
- Нужен AMQP_FULFILLMENT_SRV_COMMAND_QUEUE. Это чтение вариантов; подтверждение и сохранение получения в Order пока не реализованы.

- Узлы /v1/categories также передают images[{imageUuid,source,path,fileName,sortOrder}] в порядке
  Store. Метаданные вложенных изображений валидируются, внутренние ссылки/версии
  проекций не публикуются. Отсутствующее поле во время rollout нормализуется в [].

## Единый File

API_FILE_SRV указывает на File: загрузка, обработка image/raw, metadata и S3 принадлежат ему.
API_MEDIA_SRV и AMQP_MEDIA_SRV_COMMAND_QUEUE не нужны. /images/:uuid обслуживает File;
CDN остаётся публичным путём изображений. Admin ImageUploadService переиспользует FileGateway:
один POST /internal/files вместо Media upload + file.create; rollback — только file.delete.
File-события/проекции удалены. Сохраняются доменные source/path/fileName, новый imageUuid не равен File uuid. URL строится через CDN /files/<path> или берётся напрямую для external.
