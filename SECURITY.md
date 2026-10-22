# 数据安全配置指南（微信云开发）

## 一、目标
- 公开数据（房源）可读不可改；
- 敏感数据（用户 / 预约 / 收藏）仅本人可读写；
- 所有写操作经云函数校验归属与角色，防止前端伪造。

## 二、需要部署的云函数
| 云函数 | 作用 |
|--------|------|
| `userAuth` | 账号注册 / 登录（密码加盐哈希、绑定 openid） |
| `houseOps` | 房源创建 / 修改 / 删除 / 上下架（校验归属与管理员） |
| `orderOps` | 预约创建 / 查询 / 接受拒绝（校验租客与房东归属），并写入双方消息 |
| `cozeChat` | 智能助手 |

> 部署方式：开发者工具中右键对应云函数 → **上传并部署：云端安装依赖**。

## 三、数据库权限（控制台 → 数据库 → 权限设置 → 自定义安全规则）

### houses（房源）：所有人可读，客户端不可写（写操作走 houseOps）
```json
{ "read": true, "write": false }
```

### users（用户）：客户端不可读写，仅云函数访问
```json
{ "read": false, "write": false }
```

### favorites（收藏）：仅本人可读写
```json
{ "read": "doc._openid == auth.openid", "write": "doc._openid == auth.openid" }
```

### orders（预约）：发起人可创建 / 查看
```json
{ "read": "doc._openid == auth.openid", "write": "doc._openid == auth.openid" }
```

> `orders` 的读写已统一走 `orderOps` 云函数（租客、房东都能按账号查看自己的预约），因此客户端规则可以收紧为 `{ "read": false, "write": false }`。

## 四、当前已完成的收口
- 房源 **创建 / 修改 / 删除 / 上下架** 已统一走 `houseOps`：
  - 归属校验：`doc.ownerOpenid == 调用者 openid`（兼容历史 `_openid`）；
  - 管理员校验：`users` 中 `openid + role == 'admin'`。
- 发布 / 我的房源 / 管理端均**优先调用云函数**，未部署时自动回退到客户端直连（保证可用）。

## 五、后续建议（按顺序）
1. 预约 / 发布**接口防刷**（频次限制、幂等）。
2. 登录**频率限制**与异常告警。
3. 图片上传大小 / 类型校验。
4. `cloudfunctions/cozeChat/config.js` 中的 Coze / DeepSeek Key 仅用于本地演示，公开仓库或上线前务必轮换并改为环境变量。
5. 登录已禁止“账号不存在也放行”的本地兜底；`userAuth` 未部署时会明确提示，而不是生成假会话。

## 六、灰度上线步骤（避免一次性锁死）
1. 先部署 `userAuth`、`houseOps`；
2. 小程序端验证发布 / 编辑 / 上下架 / 删除均正常；
3. 再在控制台设置 `houses`、`users` 的安全规则；
4. 最后处理 `orders`（改造为云函数后再收紧）。
