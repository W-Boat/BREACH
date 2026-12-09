# 3.0.0 Beta 玩法接口

客户端通过既有 `BackendAdapter` 与服务端通信。设置 `VITE_BREACH_API_URL=/api` 可连接同源服务。存档、离线卡池、闯关奖励和复活继续在浏览器本地结算。联机卡池有单独的服务器碎晶余额，得到的主题与外观会加入游戏内收藏。

## 玩家身份

`POST /profile/sync` 接收 `{ playerId, nickname }`。浏览器为每个玩家 ID 保存一个随机令牌，通过 `Authorization: Bearer <token>` 注册并访问自己的联机数据。服务器只保存令牌摘要。该令牌保存在当前浏览器，清除站点数据会失去该浏览器的账号身份。公开榜单与公告可以匿名读取。成绩依据客户端提交的对局摘要，服务器做字段、规则和去重校验。

## 对局

`POST /scores` 接收 `{ run }`。新局的 `run.gameplay` 字段由真实引擎生成。每位玩家的同一个 `run.id` 只记一次。

| 字段 | 类型 | 含义 |
| --- | --- | --- |
| `ruleset` | `2.5.0-mechanics.1` | 塔层、道具与计分的规则标识 |
| `intensity` | `standard` 或 `genius` | 开局时确定的玩法强度 |
| `durationSeconds` | 非负数字 | 已开始且处于对局状态的有效秒数 |
| `revived` | 布尔值 | 对局是否使用过复活 |

普通难度取 0–100。天才难度取 0–140，从 101 进入 Lv.6 裂序，从 121 进入 Lv.7 瞬域。练习与调试不会提交对局，旧存档保留各自的本地成绩。线上榜单分玩法、可选同难度，以分数、层数、连击依次排序，每个玩家取一条最好成绩。今日同图按 UTC+8 日期筛选。通关率依据当天有记录的独立玩家计算。

## 卡池

`GET /equipment/wallet` 返回联机余额、库存和开放卡片。`POST /equipment/packs/open` 收到 `EquipmentOpenRequest`，同时用 `Idempotency-Key` 请求头发送同一 `requestId`。两个接口都可传入逗号分隔的本地 `collection`，用于排除已拥有外观，服务器的库存仍以服务器记录为准。

服务端在单次事务内校验账号、卡池、余额并保存扣费和奖品。同一账号使用同一个请求 ID 与数量重试会返回原回执。运营可发放联机碎晶和上下架卡片，联机余额与离线余额各自独立。浏览器会保留未确认请求 ID 供重试。

## 运营后台

要求 Node.js 22.13+。先执行 `npm ci`，复制 `.env.example` 为 `.env`，设置 `VITE_BREACH_API_URL=/api` 和独立的 `BREACH_ADMIN_PASSWORD`（至少 16 个字符）。执行 `npm run build`、`npm start`，前往 [本地运营后台](http://127.0.0.1:3423/admin/)，使用账号 `admin`。游戏与后台共享同一服务，SQLite 文件保存在 `BREACH_DATA_DIR` 下。

开发时可运行 `npm run dev:api` 和 `npm run dev`，从 Vite 的 `/admin/` 打开管理端。可运行 `npm run lint`、`npm test` 和 `npm run test:api` 验证。配置 `BREACH_CHROME` 指向本机 Chromium 或 Chrome，构建联机版本后运行 `npm run test:admin-browser` 可回归运营操作与实际对局。

后台采用 React-admin 开源版的登录、列表、表单与控件。当前账号模型为单运营账户。部署时通过 HTTPS 提供游戏与管理端，并设置实际受信的反向代理地址。

## 调试

游戏内从设置打开调试工作台，也可使用 `?debug=1`。浏览器自动化用 `BREACH_URL` 指定开发服务器，可用 `BREACH_CHROME` 指定 Chrome，`BREACH_PLAYWRIGHT` 指定本机 Playwright Core 安装位置。普通单元测试可直接运行 `npm test`。
