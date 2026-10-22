/**
 * 云福租 - 通用工具库
 * 统一系统信息、云调用、校验、提示等，提升稳定性与复用性
 */

/* 安全获取系统信息（兼容新旧基础库，永不抛错） */
function getSysInfo() {
  try {
    if (typeof wx.getWindowInfo === 'function') {
      const w = wx.getWindowInfo() || {}
      return {
        statusBarHeight: w.statusBarHeight || 20,
        screenWidth: w.screenWidth || 375,
        screenHeight: w.screenHeight || 667
      }
    }
    const s = wx.getSystemInfoSync() || {}
    return {
      statusBarHeight: s.statusBarHeight || 20,
      screenWidth: s.screenWidth || 375,
      screenHeight: s.screenHeight || 667
    }
  } catch (e) {
    return { statusBarHeight: 20, screenWidth: 375, screenHeight: 667 }
  }
}

function statusBarHeight() {
  return getSysInfo().statusBarHeight
}

/* 封装云函数调用：自动 loading / 统一错误处理 */
function callCloud(name, data, options) {
  data = data || {}
  options = options || {}
  const loadingText = options.loadingText || ''
  const showError = options.showError !== false
  if (loadingText) wx.showLoading({ title: loadingText, mask: true })
  return wx.cloud
    .callFunction({ name: name, data: data })
    .then(function (res) {
      return res && res.result
    })
    .catch(function (err) {
      console.error('[callCloud:' + name + ']', err)
      if (showError) wx.showToast({ title: '网络异常，请稍后重试', icon: 'none' })
      throw err
    })
    .then(
      function (v) { if (loadingText) wx.hideLoading(); return v },
      function (e) { if (loadingText) wx.hideLoading(); throw e }
    )
}

/* 轻提示 */
function toast(title, icon) {
  wx.showToast({ title: title, icon: icon || 'none', duration: 1800 })
}
function success(title) {
  wx.showToast({ title: title || '操作成功', icon: 'success', duration: 1500 })
}

/* 确认弹窗（Promise 化） */
function confirm(content, title, confirmText) {
  return new Promise(function (resolve) {
    wx.showModal({
      title: title || '提示',
      content: content,
      confirmText: confirmText || '确定',
      confirmColor: '#6b6dfa',
      success: function (r) { resolve(!!r.confirm) },
      fail: function () { resolve(false) }
    })
  })
}

/* 表单校验：返回错误文案，空串表示通过 */
const validate = {
  required: function (v, msg) {
    return (v === undefined || v === null || String(v).trim() === '') ? (msg || '此项必填') : ''
  },
  phone: function (v) { return /^1[3-9]\d{9}$/.test(v) ? '' : '手机号格式不正确' },
  idcard: function (v) {
    if (!v) return ''
    if (!/^\d{17}[\dXx]$/.test(v)) return '身份证格式不正确'
    const weight = [7, 9, 10, 5, 8, 4, 2, 1, 6, 3, 7, 9, 10, 5, 8, 4, 2]
    const codes = '10X98765432'
    let sum = 0
    for (let i = 0; i < 17; i++) sum += Number(v[i]) * weight[i]
    if (codes[sum % 11] !== v[17].toUpperCase()) return '身份证号校验失败，请检查'
    const y = Number(v.slice(6, 10))
    const m = Number(v.slice(10, 12))
    const d = Number(v.slice(12, 14))
    const dt = new Date(y, m - 1, d)
    if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) {
      return '身份证出生日期不正确'
    }
    return ''
  },
  password: function (v) { return (v && v.length >= 6) ? '' : '密码至少 6 位' },
  price: function (v) { const n = Number(v); return (n > 0 && n < 1000000) ? '' : '租金金额不合理' }
}

/* 防抖 */
function debounce(fn, delay) {
  let timer = null
  return function () {
    const ctx = this, args = arguments
    clearTimeout(timer)
    timer = setTimeout(function () { fn.apply(ctx, args) }, delay || 300)
  }
}

/* 格式化时间 yyyy-MM-dd HH:mm */
function formatTime(input) {
  const d = input instanceof Date ? input : new Date(input)
  if (isNaN(d.getTime())) return ''
  const p = function (n) { return n < 10 ? '0' + n : '' + n }
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) +
    ' ' + p(d.getHours()) + ':' + p(d.getMinutes())
}

/* 登录守卫：未登录则跳转登录页 */
function requireLogin(redirect) {
  const account = wx.getStorageSync('account')
  if (account) return true
  wx.showToast({ title: '请先登录', icon: 'none' })
  let url = '/pages/login/login'
  if (redirect) url += '?redirect=' + encodeURIComponent(redirect)
  setTimeout(function () { wx.navigateTo({ url: url }) }, 700)
  return false
}

/* 取当前登录态 */
function getUser() {
  return {
    account: wx.getStorageSync('account') || '',
    role: wx.getStorageSync('role') || '',
    userInfo: wx.getStorageSync('userInfo') || {}
  }
}

module.exports = {
  getSysInfo: getSysInfo,
  statusBarHeight: statusBarHeight,
  callCloud: callCloud,
  toast: toast,
  success: success,
  confirm: confirm,
  validate: validate,
  debounce: debounce,
  formatTime: formatTime,
  requireLogin: requireLogin,
  getUser: getUser
}
