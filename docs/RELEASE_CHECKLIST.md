# 云福租 · 真机与发布清单

## 一、代码门禁
```bash
npm run release
```
通过标准：18 个页面结构正常、事件/图片/跳转/组件路径正常、无 BOM、包体 < 2MB、单元测试全绿。

## 二、云函数部署
在微信开发者工具中，右键 `cloudfunctions` 下每个函数 → **上传并部署：云端安装依赖**：

- 必需：`userAuth` `houseOps` `orderOps` `msgOps` `commuteMatch` `getNearHouses` `cozeChat`
- 可选：`exportHouses`

首次部署前：
1. 复制 `cloudfunctions/cozeChat/config.example.js` → `config.js`，填写 Coze / DeepSeek Key。
2. 复制 `cloudfunctions/commuteMatch/config.example.js` → `config.js`，填写高德 Web 服务 Key。
3. 确认云环境 `cloud1-d4gxou8zw7952824b` 与 `app.js` 一致。

## 三、数据库
集合：`houses` `users` `orders` `favorites` `messages`

- 新环境可在控制台手动创建；`orderOps` / `msgOps` 会尝试自动创建 `orders` / `messages`。
- 建议按 `SECURITY.md` 收紧权限：`users` 客户端不可读写，`orders` 客户端不可读写。
- `houses.location` 建议建地理索引；没有索引时 `getNearHouses` 会自动按经纬度本地计算。

## 四、真机矩阵
至少覆盖：
- iPhone SE（小屏）/ iPhone 13 或 15（刘海屏）
- 一台 Android 小屏、一台 Android 大屏
- iOS 微信、Android 微信各一次

### 必测路径
1. 首次进入 → 引导页 → 注册（租客 / 房东）→ 自动登录
2. 首页城市定位、Banner、金刚区、房源卡片
3. 找房：关键词、区域、租金、距离（1/3/5/10km）、空结果“查看全部”
4. 详情：图片预览、收藏、电话咨询、预约看房
5. 房东：消息中心收到预约 → 接受/拒绝 → 租客收到结果
6. 发布房源：选图、地图选点、标签、提交 → 我的房源 → 上下架/编辑/删除
7. 通勤找房：选工作地点、三种出行方式、自定义时长、路线页
8. 地图找房：标记点、附近房源、回到我的位置
9. 智能助手：连续两轮对话、新建对话、断网提示
10. 管理后台（管理员账号）：统计、房源删除

### 权限与异常
- 允许定位 / 拒绝定位：首页、找房、选点、附近房源都不能白屏
- 拒绝相册 / 取消选图：发布页保持原状态
- 断网 / 云函数超时：出现明确提示与重试入口
- 小屏 + 大字体：底部按钮、胶囊区域不重叠
- Android 键盘弹起：聊天输入框、登录/注册表单不被遮挡

## 五、上线前
- [ ] 配置小程序隐私保护指引（位置、相册、头像）
- [ ] 准备隐私政策 / 用户协议页面
- [ ] 轮换 Coze / DeepSeek / 高德 Key，使用环境变量或云函数配置
- [ ] 收紧数据库安全规则
- [ ] 关闭调试日志或接入错误监控
- [ ] 体验版 → 提审 → 发布

## 六、面试演示前 5 分钟
- [ ] `npm run release` 通过
- [ ] 云函数全部部署成功
- [ ] 租客、房东各一个可登录账号
- [ ] 至少 2 套高碑店附近房源
- [ ] 预约 → 接受 → 双方消息链路走通
- [ ] 智能助手能正常回复
