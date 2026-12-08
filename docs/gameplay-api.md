# 2.5.0 玩法接口

客户端通过既有 `BackendAdapter` 与服务端通信。`VITE_BREACH_API_URL` 继续控制联机地址。游戏正常运行时使用本地卡池与存档。

## 对局

`POST /scores` 延用原来的请求结构。新局的 `run.gameplay` 字段由真实引擎生成。

| 字段 | 类型 | 含义 |
| --- | --- | --- |
| `ruleset` | `2.5.0-mechanics.1` | 塔层、道具与计分的规则标识 |
| `intensity` | `standard` 或 `genius` | 开局时确定的玩法强度 |
| `durationSeconds` | 非负数字 | 已开始且处于对局状态的有效秒数 |
| `revived` | 布尔值 | 对局是否使用过复活 |

普通难度取 0–100。天才难度取 40–140，其中 101、121 分别进入 Lv.6、Lv.7。练习与调试不会提交对局。旧客户端可省略 `gameplay`，接入排行时由服务端将其归入旧规则集。

## 卡池

`EquipmentBackend.openEquipmentPack` 预留 `POST /equipment/packs/open`。请求体见 `EquipmentOpenRequest`，同时使用 `Idempotency-Key` 请求头发送同一 `requestId`。返回类型为 `EquipmentOpenReceipt`。

服务端接入时应在单次事务内校验账号归属、未拥有目录和余额，并保存请求 ID、扣费与奖品。以同一 ID 重试应返回第一笔已确认的回执。扣费和奖品都以服务端状态为准。启用联机经济前，应为浏览器存档设置独立的迁移与同步入口。

## 调试

游戏内从设置打开调试工作台，也可使用 `?debug=1`。浏览器自动化用 `BREACH_URL` 指定开发服务器，可用 `BREACH_CHROME` 指定 Chrome，`BREACH_PLAYWRIGHT` 指定本机 Playwright Core 安装位置。普通单元测试可直接运行 `npm test`。
