const fs = require('fs')
const path = require('path')

const projectRoot = path.join(__dirname, '..')
const miniRoot = path.join(projectRoot, 'miniprogram')
const cloudRoot = path.join(projectRoot, 'cloudfunctions')
const app = JSON.parse(fs.readFileSync(path.join(miniRoot, 'app.json'), 'utf8'))
const tabPages = app.tabBar.list.map((t) => '/' + t.pagePath)
const pages = app.pages
const issues = []

function exists(rel) {
  return fs.existsSync(path.join(miniRoot, rel.replace(/^\//, '')))
}

function walk(dir, out) {
  for (const name of fs.readdirSync(dir)) {
    if (name === 'node_modules') continue
    const full = path.join(dir, name)
    const stat = fs.statSync(full)
    if (stat.isDirectory()) walk(full, out)
    else out.push(full)
  }
  return out
}

function checkHandlers(wxmlPath, jsPath, label) {
  const wxml = fs.readFileSync(wxmlPath, 'utf8')
  const js = fs.readFileSync(jsPath, 'utf8')
  const handlers = [...wxml.matchAll(/(?:bind|catch)[a-zA-Z]*\s*=\s*"([^"{}]+)"/g)].map((m) => m[1])
  for (const h of new Set(handlers)) {
    const re = new RegExp('(^|[\\s,{])' + h.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*[:(]', 'm')
    if (!re.test(js)) issues.push(`${label}: 事件 ${h} 没有对应实现`)
  }
}

for (const page of pages) {
  for (const ext of ['.js', '.wxml', '.json']) {
    if (!fs.existsSync(path.join(miniRoot, page + ext))) {
      issues.push(`${page}: 缺少 ${ext}`)
    }
  }
  const wxmlPath = path.join(miniRoot, page + '.wxml')
  if (!fs.existsSync(wxmlPath)) continue
  const wxml = fs.readFileSync(wxmlPath, 'utf8')
  const open = (wxml.match(/<view[\s>]/g) || []).length
  const close = (wxml.match(/<\/view>/g) || []).length
  if (open !== close) issues.push(`${page}: <view> 未闭合 (${open}/${close})`)

  const jsPath = path.join(miniRoot, page + '.js')
  if (fs.existsSync(jsPath)) {
    checkHandlers(wxmlPath, jsPath, page)
    const js = fs.readFileSync(jsPath, 'utf8')
    for (const m of js.matchAll(/(navigateTo|switchTab|reLaunch|redirectTo)\s*\(\s*\{\s*url:\s*'(\/pages\/[^'?]+)(\?[^']*)?'/g)) {
      const api = m[1]
      const target = m[2]
      const isTab = tabPages.indexOf(target) > -1
      if (api === 'navigateTo' && isTab) issues.push(`${page}: navigateTo 不能跳 tabBar 页 ${target}`)
      if (api === 'switchTab' && !isTab) issues.push(`${page}: switchTab 不能跳非 tabBar 页 ${target}`)
      if (pages.indexOf(target.replace(/^\//, '')) === -1) issues.push(`${page}: 目标页面不存在 ${target}`)
    }
  }

  for (const m of wxml.matchAll(/src\s*=\s*"(\/images\/[^"{}]+)"/g)) {
    if (!exists(m[1])) issues.push(`${page}: 图片缺失 ${m[1]}`)
  }

  const jsonPath = path.join(miniRoot, page + '.json')
  if (fs.existsSync(jsonPath)) {
    const conf = JSON.parse(fs.readFileSync(jsonPath, 'utf8'))
    for (const name of Object.keys(conf.usingComponents || {})) {
      const p = conf.usingComponents[name]
      const rel = p.indexOf('/') === 0 ? p : path.join(path.dirname('/' + page), p)
      if (!exists(rel + '.json') || !exists(rel + '.wxml') || !exists(rel + '.js')) {
        issues.push(`${page}: 组件 ${name} 路径无效 (${p})`)
      }
    }
  }
}

// 自定义组件内部的事件绑定
const componentDir = path.join(miniRoot, 'components')
if (fs.existsSync(componentDir)) {
  for (const entry of fs.readdirSync(componentDir)) {
    const dir = path.join(componentDir, entry)
    if (!fs.statSync(dir).isDirectory()) continue
    const wxmlPath = path.join(dir, 'index.wxml')
    const jsPath = path.join(dir, 'index.js')
    if (fs.existsSync(wxmlPath) && fs.existsSync(jsPath)) {
      checkHandlers(wxmlPath, jsPath, 'components/' + entry)
    }
  }
}

for (const item of app.tabBar.list) {
  if (!exists(item.iconPath)) issues.push('tabBar 图标缺失 ' + item.iconPath)
  if (!exists(item.selectedIconPath)) issues.push('tabBar 图标缺失 ' + item.selectedIconPath)
}

// BOM 检查（微信编译器不接受 BOM）
const files = walk(miniRoot, []).concat(walk(cloudRoot, []))
let totalBytes = 0
for (const file of files) {
  const stat = fs.statSync(file)
  if (file.indexOf(miniRoot) === 0) totalBytes += stat.size
  if (!/\.(js|json|wxml|wxss)$/.test(file)) continue
  const buf = fs.readFileSync(file)
  if (buf.length >= 3 && buf[0] === 0xEF && buf[1] === 0xBB && buf[2] === 0xBF) {
    issues.push('存在 BOM: ' + path.relative(projectRoot, file))
  }
}

const sizeKB = Math.round(totalBytes / 1024)
if (totalBytes > 2 * 1024 * 1024) issues.push(`小程序包体 ${sizeKB}KB 超过 2MB`)

if (issues.length) {
  console.error('✗ static-check 发现 ' + issues.length + ' 个问题：')
  issues.forEach((i) => console.error('  - ' + i))
  process.exit(1)
}

console.log(`✓ static-check 通过：${pages.length} 个页面，${sizeKB}KB，无 BOM，事件/图片/跳转/组件路径正常`)
