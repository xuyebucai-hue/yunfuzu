# 云福租 · 微信小程序

面向城市租房场景的微信小程序，基于 **微信云开发** 构建，支持租客找房、房东发布房源、预约看房与平台管理。

## 核心功能
- 浏览找房：首页推荐、列表筛选（区域 / 租金 / 1-10km 半径）、地图找房 + 1/3/5/10km 范围圈选（免登录可浏览）
- 房源详情：实拍图、位置导航、收藏、在线预约看房（需登录）
- 房东端：发布房源、房源上下架、处理预约
- 管理后台：房源管控与平台数据统计
- 账号体系：注册 / 登录（服务端加盐哈希校验）、微信快捷登录
- 智能助手：Coze 为主、DeepSeek 自动兜底的租房问答助手
- 在线咨询：详情页 / 个人中心接入微信客服

## 技术栈
- 前端：微信小程序原生框架（WXML / WXSS / JS）
- 后端：微信云开发（云数据库 · 云函数 · 云存储）
- 云函数：`userAuth`（账号鉴权）、`houseOps`（房源写操作）、`orderOps`（预约 + 双向消息）、`msgOps`（站内消息）、`commuteMatch`（通勤/地址）、`getNearHouses`（附近房源）、`cozeChat`（智能助手）

## 目录结构
```
miniprogram/
  ├─ components/       自定义组件（empty-state 空状态）
  ├─ pages/            18 个页面（首页 / 找房 / 详情 / 我的 / 登录注册 …）
  ├─ utils/util.js     通用工具（系统信息 / 云调用 / 校验 / 提示）
  ├─ images/           图片与图标
  ├─ app.js / app.json / app.wxss
cloudfunctions/
  ├─ userAuth/         账号注册与登录（密码加盐哈希）
  ├─ cozeChat/         Coze 智能助手代理
  ├─ getNearHouses/    附近房源
  └─ exportHouses/     房源导出
tests/                 静态检查 + 云函数单元测试（零依赖）
docs/                  架构说明 / 真机与发布清单
```

## 部署
1. 使用微信开发者工具导入本项目（AppID 见 `project.config.json`）。
2. 复制 `cloudfunctions/cozeChat/config.example.js` → `config.js`，填写 Coze / DeepSeek Key。
3. 复制 `cloudfunctions/commuteMatch/config.example.js` → `config.js`，填写高德 Web 服务 Key。
4. 右键 `cloudfunctions` 下的各云函数 → **上传并部署：云端安装依赖**（至少 `userAuth`、`houseOps`、`orderOps`、`msgOps`、`commuteMatch`、`getNearHouses`、`cozeChat`）。
5. 点击编译，即可在小程序中预览。

> `cloudfunctions/*/config.js` 已在 `.gitignore` 中忽略，密钥不会进入新提交。

## 工程化
```bash
npm run check     # 页面/事件/图片/跳转/组件/BOM/包体静态检查
npm test          # 工具函数 + 账号鉴权 + 预约消息链路单元测试
npm run release   # 发布前门禁（静态检查 + 单元测试）
```

更多见 `docs/ARCHITECTURE.md` 与 `docs/RELEASE_CHECKLIST.md`。

## 说明
- 未登录可自由浏览首页、列表与地图；查看房源详情、进入“我的”功能页需登录。
- 密码经 SHA-256 加盐哈希后存储；历史明文密码会在登录时自动升级。
- 智能助手优先 Coze，Token 失效或超时自动切 DeepSeek。
