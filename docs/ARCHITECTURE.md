# 云福租 · 工程结构

## 技术栈
- 原生微信小程序（WXML / WXSS / JS / JSON）
- 微信云开发：云数据库、云函数、云存储
- 高德地图 Web 服务：地理编码、逆地理编码、路线规划、距离测量
- Coze / DeepSeek：智能租房顾问

## 目录
```
miniprogram/            小程序端
  components/           自定义组件（empty-state）
  pages/                18 个页面
  utils/util.js         云调用、校验、格式化、登录守卫
cloudfunctions/         8 个云函数
tests/                  静态检查 + 单元测试（无第三方依赖）
docs/                   架构与发布清单
```

## 页面
| 模块 | 页面 |
|---|---|
| 主流程 | `home` `list` `detail` `orders` `messages` |
| 账号 | `login` `register` `profile` |
| 房源 | `publish` `myhouse` `favorite` `admin` |
| 位置 | `map` `commute` `locationPicker` `route` |
| 其他 | `guide` `chat` |

## 云函数
| 云函数 | 职责 |
|---|---|
| `userAuth` | 注册 / 登录 / 账号查重 / 管理员统计，密码加盐哈希 |
| `houseOps` | 房源创建、修改、删除、上下架、我的房源 |
| `orderOps` | 预约创建、列表、接受/拒绝，并写入双方消息 |
| `msgOps` | 消息列表、未读数、已读 |
| `commuteMatch` | 地址搜索、逆地理编码、通勤匹配、路线 |
| `getNearHouses` | 半径检索（GeoNear + 本地距离兜底） |
| `cozeChat` | 智能助手（Coze 主通道 + DeepSeek 兜底） |
| `exportHouses` | 房源导出（演示/运维） |

## 数据集合
| 集合 | 关键字段 |
|---|---|
| `houses` | `title` `price` `tags` `address_name` `location` `ownerAccount` `ownerOpenid` `isShow` |
| `users` | `account` `password(sha256$salt$hash)` `role` `phone` `openid` |
| `orders` | `tenantAccount` `landlordAccount` `houseId` `bookDate` `bookTime` `status` |
| `favorites` | `houseId` `userAccount` |
| `messages` | `toAccount` `type` `title` `content` `orderId` `read` |

## 关键链路
1. **登录**：账号密码 → `userAuth` 校验 → 本地保存 `account/role/userInfo` → `openid` 绑定。
2. **预约**：详情页 → `orderOps.create` → 写 `orders` → 给房东写 `order_new`、给租客写 `order_submitted`。
3. **处理预约**：房东接受/拒绝 → `orderOps.update` 校验房源归属 → 更新状态 → 给租客写 `order_accepted/order_rejected`。
4. **通勤找房**：选工作地点 → `commuteMatch` 批量算距离/路线 → 按时间排序 → 路线页画 polyline。
5. **半径找房**：定位 → `getNearHouses`（GeoNear，失败本地算距离）→ 列表显示“距你 X km”。

## 工程化
- 组件化：`components/empty-state` 复用于列表、收藏、我的房源、消息、预约、后台共 6 处。
- 静态检查：`npm run check`，校验页面文件、事件绑定、图片、跳转 API、组件路径、BOM、包体。
- 单元测试：`npm test`，覆盖工具函数、`userAuth` 注册/登录/统计、`orderOps` 预约/消息主流程。
- 发布前门禁：`npm run release`（静态检查 + 单元测试）。

## 安全
- 房源写操作、预约、消息均走云函数，校验账号/角色/归属。
- 数据库规则建议见 `SECURITY.md`。
- `cloudfunctions/*/config.js` 存放本地密钥，已在 `.gitignore` 中忽略；部署前从 `config.example.js` 复制填写并轮换密钥。
