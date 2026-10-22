# 云福租 · uni-app（Vue3）示例

用于展示 **uni-app + Vue3** 技术栈的最小可运行示例（对应岗位 JD 中的「熟练使用 uni-app/Vue 框架」要求）。

> 这是一个**独立示例项目**，与 `../miniprogram`（微信原生小程序）互不影响。

## 功能
- **找房**：搜索 + 房源卡片列表（Vue3 数据绑定）
- **通勤**：选工作地点 → 步行/公交地铁/驾车 → 通勤时长 → 排序 → 匹配结果
- **详情**：路由参数、生命周期、详情展示

内置 **mock 数据**，无需后端即可运行；接真实后端只需改 `utils/request.js` 里的 `API_BASE`。

## 怎么运行
### 方式一：HBuilderX（推荐，最省事）
1. 下载 [HBuilderX](https://www.dcloud.io/hbuilderx.html)。
2. **文件 → 导入 → 从本地目录导入**，选择本目录 `uni-app-demo`。
3. 顶部菜单 **运行 → 运行到小程序模拟器 → 微信开发者工具**（需先在 HBuilderX 设置里配置微信开发者工具路径），或 **运行到浏览器** 看 H5 效果。

### 方式二：CLI（Vue3 + Vite）
如需命令行构建，可在本目录补一个 CLI 工程结构（`package.json` + `vite.config.js`），依赖：
`@dcloudio/uni-app`、`@dcloudio/vite-plugin-uni`、`vue@3`、`vite@5`。
（HBuilderX 方式不需要这些，开箱即用。）

## 目录结构
```
uni-app-demo/
├─ pages.json          页面与 tabBar 配置
├─ manifest.json       应用配置（appid 留空，HBuilderX 会提示用测试号）
├─ main.js / App.vue   Vue3 入口
├─ uni.scss            全局样式变量
├─ utils/
│  ├─ mock.js          示例房源数据
│  └─ request.js       请求封装（含本地 mock 兜底）
└─ pages/
   ├─ index/index.vue  找房首页
   ├─ commute/commute.vue 通勤找房
   └─ detail/detail.vue   房源详情
```

## 接真实后端
打开 `utils/request.js`，把 `API_BASE` 改成你的接口地址，例如：
```js
const API_BASE = 'https://your-api.example.com'
```
对应接口约定：
- `GET {API_BASE}/houses?keyword=&maxPrice=`
- `GET {API_BASE}/commute?workLat=&workLng=&mode=&maxMinutes=&sortBy=`

（可以把现有微信云函数 `commuteMatch` 用云开发 HTTP 访问服务暴露出来，或改成自建服务。）