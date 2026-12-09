# 破层 3.0.0 Beta 前后端部署

游戏在 `/`，运营后台在 `/admin/`，接口在 `/api/`。推荐让 Node.js 提供静态文件和接口，由同一个 HTTPS 域名暴露给浏览器。

## 本地联调

使用 Node.js 22.13 或更新的版本。安装依赖后，将 `.env.example` 复制为 `.env`。配置至少 16 个字符的后台密码，游戏通过 Vite 代理访问同源 `/api`。

```dotenv
VITE_BREACH_API_URL=/api
BREACH_ADMIN_PASSWORD=替换为独立随机密码
BREACH_API_HOST=127.0.0.1
BREACH_API_PORT=3423
BREACH_DATA_DIR=.breach
```

分别在两个终端运行以下命令。

```sh
npm ci
npm run dev:api
```

```sh
npm run dev -- --port 3422 --strictPort
```

打开 [游戏](http://127.0.0.1:3422/) 或 [运营后台](http://127.0.0.1:3422/admin/)。后台账号是 `admin`，初始密码取自 `BREACH_ADMIN_PASSWORD`。首次登录必须更换密码，之后使用保存在数据库中的新密码。已部署的数据库升级后也会要求完成一次更换。

## 生产部署

1. 在部署目录执行 `npm ci`，用上面的格式创建 `.env`。把 `BREACH_DATA_DIR` 指到应用用户可写的持久化目录，例如 `/var/lib/breach`。更新版本时复用它。
2. 执行 `npm run build` 和 `npm run start`。前端构建产物在 `dist/`，Node.js 从工作目录读取它。长期运行时，用进程管理器从项目根目录运行 `npm run start` 并配置异常重启。
3. 将站点通过 HTTPS 反代到 `127.0.0.1:3423`，避免直接对公网暴露 Node.js 端口。如果只有同机反代，在 `.env` 中设置 `BREACH_TRUST_PROXY=loopback`。其他拓扑需要填写实际可信代理地址。

同机 Nginx 反代的 `location` 示例，放入已配置证书的 HTTPS 虚拟主机中。

```nginx
location / {
    proxy_pass http://127.0.0.1:3423;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-For $remote_addr;
}
```

如果静态文件由 Nginx 或 CDN 提供，发布完整的 `dist/`，保留 `/admin/`、`/assets/` 和 `/src/assets/` 路径，并在同一域名下把 `/api/` 转发给 Node.js。构建时仍设置 `VITE_BREACH_API_URL=/api`。修改 `VITE_*` 值之后需要重建前端。

## 上线验证

1. `/api/health` 返回 HTTP 200，`/api/gameplay/settings` 返回卡池演出开关及暂停刷新的机关。
2. 打开游戏菜单的碎晶卡池，切到联机来源，确认余额能读取。使用测试账号抽一张，检查后台「开包流水」和「道具库存」。
3. 后台「服务设置」可以关闭联机卡包、关闭卡池开包与翻牌演出，以及分别暂停回声落点、弹射板和定时门刷新。客户端打开页面、窗口重新获得焦点或前台每分钟同步一次。演出设置从下次开包生效，机关设置从下一局正式对局生效。调试和教学仍可体验各机关。
4. 后台「运营概览」显示玩家总数、24 小时新增、滚动 24 小时和 7 天活跃玩家及独立 IP。玩家统计来自联机注册与成功写入对局等活动。IP 统计根据成功的游戏接口请求去重，使用可信代理提供的来源地址。数据从部署后开始累计。

验证命令如下。浏览器测试通过 `BREACH_CHROME` 指定本机 Chrome 或 Chromium，开发服务默认使用上面配置的 3422 端口。

```sh
npm run lint
npm test
npm run test:api
npm run test:browser
npm run test:admin-browser
```

## 数据和回滚

`BREACH_DATA_DIR` 下的 `game.sqlite` 保存联机账号、成绩、卡池记录、云控设置和统计数据。使用 SQLite 在线备份功能，或停服务后再备份数据库目录。更新前备份，回滚时用与旧版本匹配的构建和数据库备份。浏览器内的离线存档随站点域名保存。

活跃 IP 表只保存带密钥的摘要及最后活跃时间，按 7 天窗口在启动和有流量时清理。代理访问日志由部署环境单独配置。
