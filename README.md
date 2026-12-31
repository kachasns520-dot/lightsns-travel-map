# LightSNS 旅行地图模块（lightsns-pc-page-travel-map）

一个给 [LightSNS](https://lightsns.com/docs)（Rust 版，01972）用的「旅行地图」页面模块，玩法参考 [TravelMap](https://clem.travelmap.net/)：每个人一张自己的旅行地图，登录后在前台建行程、在地图上加点位、传照片、写记录，别人打开链接就能看。

## 功能

- **个人旅行地图**：`/travel/u/{uid}` —— 全屏矢量地球 + 左上个人信息卡 + 右侧行程/分组列表，悬停行程可预览路线；手机端地图全屏、底部抽屉从下往上滑出（可拖动/点击把手展开收起）。
- **旅行广场**：`/travel` —— 所有公开行程的最新动态卡片（封面照片、作者、日期、天数、里程、交通方式、点标签），以及旅行者地图目录。
- **行程页**：`/travel/trip/{id}` —— 显示日期、天数、总里程（按经纬度计算），点位按国家分组（国旗 + 国名），每个点位显示距上一站的公里数、交通方式、备注、照片（最多 2 张缩略图 + “+N”）、挂的文章/视频、评论。
- **点位页**：`/travel/spot/{id}` —— 宽详情面板：第几天 / 日期 / 距离 / 交通方式、照片与大图翻页、记录文字、附件、评论、上一个/下一个点位。
- **行程分组**：`/travel/group/{id}` —— 分组页，地图画该组所有行程的路线。
- **关于页**：`/travel/u/{uid}/about` —— 完整简介、图例、统计。
- **前台管理页**：`/travel/manage` —— 新建行程、选分组、地图点选/搜索地点加点位（自动识别地名和国家）、交通方式、日期、备注、上传/删除照片、编辑照片说明、挂文章/视频/链接、设置访问密码。
- **访问密码**：地图主人可给整张地图设访问密码（SHA-256 加盐哈希 + 随机解锁 token，7 天有效），游客需先输入密码；主人自己始终可见。
- **全部页面支持电脑端与手机端**，电脑端为单页应用（点链接不刷新整页、地图保持、浏览器前进/后退可用）。
- **地图**：MapLibre GL JS 5（WebGL 矢量地球，`projection: globe`），底图用免费的 OpenFreeMap 矢量瓦片 + 暖色纸感配色样式（米白陆地、淡蓝海水、绿地/沙滩/公园分层）；若 OpenFreeMap 不可达，8 秒内自动切到 Esri Light Gray 栅格底图兜底。浏览器不支持 WebGL 时会给出提示。

## 路由

模块 `page-route.path` 默认 `/travel`，可在后台修改；以下为默认值：

| 路由 | 页面 |
| --- | --- |
| `/travel` | 旅行广场：最新行程 feed（封面/作者/里程/点位）+ 旅行者地图列表 |
| `/travel/u/{uid}` | 某个用户的旅行地图 |
| `/travel/u/{uid}/about` | 关于页 |
| `/travel/trip/{id}` | 单个行程 |
| `/travel/spot/{id}` | 单个点位 |
| `/travel/group/{id}` | 行程分组 |
| `/travel/manage` | 前台管理页（需登录） |

## 数据表（前缀 `ls_`）

- `ls_travel_trip` — 行程：`user_id, group_id, title, summary, start_date, end_date`
- `ls_travel_spot` — 点位：`trip_id, user_id, name, lat, lng, visited_on, mode, note, country, country_code, sort_order`
- `ls_travel_photo` — 照片：`trip_id, spot_id, user_id, upload_id, url, thumb_url, caption, sort_order`
- `ls_travel_comment` — 评论：`trip_id, spot_id, user_id, body, created_at`
- `ls_travel_link` — 挂在点位上的文章/视频/链接：`trip_id, spot_id, user_id, kind, title, url`
- `ls_travel_group` — 行程分组：`user_id, name, sort_order`
- `ls_travel_setting` — 访问密码哈希：`user_id, password_hash, updated_at`
- `ls_travel_unlock` — 解锁 token：`token, user_id, expires_at`

表由模块 `install` / `update` 生命周期自动创建/迁移。

## 构建

需要 Rust（>= 1.85）与 `wasm32-wasip2` 目标：

```bash
rustup target add wasm32-wasip2
bash assemble.sh
```

`assemble.sh` 会把 WASM 与前端资源组装到 `dist/lightsns-pc-page-travel-map/`（`manifest.json`、`backend/module.wasm`、`frontend/`、`catalog/`）。

## 安装到 LightSNS

1. 把 `dist/lightsns-pc-page-travel-map/` 复制到站点的 `module/pc/page/lightsns-pc-page-travel-map/`；
2. 重启 `lightsns-supervisor`（让新 WASM 与路由生效）；
3. 后台「模块管理」里启用「旅行地图」；
4. 打开 `/travel`。

## 目录结构

```
build/              Rust WASM 后端（Cargo.toml、wit/、src/lib.rs）
src/
  app.js            前端实现（地图、页面渲染、单页路由、管理页）
  module.js         电脑端主页面入口
  controller.js     手机端主页面入口
  pages/            各子路由入口（manage/u/trip/spot/group/about）
  module.css        样式
  manifest.json     模块清单
  catalog/          图标与封面
  vendor/           maplibre-gl 5.24.2、travel-style.json、Plus Jakarta Sans 字体
assemble.sh         组装脚本
```

## 第三方资源

- [MapLibre GL JS](https://maplibre.org/) 5.24.2（BSD-3-Clause）
- 矢量瓦片与字体：[OpenFreeMap](https://openfreemap.org/)（OpenMapTiles / OpenStreetMap 数据）
- 兜底栅格底图：Esri World Light Gray Canvas（Tiles © Esri）
- 字体：[Plus Jakarta Sans](https://fonts.google.com/specimen/Plus+Jakarta+Sans)（SIL OFL 1.1）
- 地名搜索/反查：OpenStreetMap Nominatim

## 已知待补

- 移动端管理页目前是简单堆叠布局
- LightSNS 站点动态暂未自动同步行程（站点媒体 worker 未运行时带图动态会卡在处理中）
