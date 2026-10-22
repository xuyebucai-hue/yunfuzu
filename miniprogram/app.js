const util = require('./utils/util')

App({
  globalData: {
    statusBarHeight: 20,
    systemInfo: null,
    role: '',
    userInfo: null,
    cloudEnv: 'cloud1-d4gxou8zw7952824b'
  },

  onLaunch() {
    // 1. 云能力初始化（带异常兜底）
    if (!wx.cloud) {
      console.error('当前基础库过低，请升级到 2.2.3 以上以使用云能力')
    } else {
      try {
        wx.cloud.init({ env: this.globalData.cloudEnv, traceUser: true })
      } catch (e) {
        console.error('[云初始化失败]', e)
      }
    }

    // 2. 缓存系统信息，避免各页面重复同步调用
    const sys = util.getSysInfo()
    this.globalData.statusBarHeight = sys.statusBarHeight
    this.globalData.systemInfo = sys

    // 3. 恢复本地登录态
    this.globalData.role = wx.getStorageSync('role') || ''
    this.globalData.userInfo = wx.getStorageSync('userInfo') || null

    // 4. 注册全局异常监听，便于线上排查
    this.watchErrors()

    // 5. 首次进入引导页（选择身份）
    try {
      if (!wx.getStorageSync('guideDone')) {
        wx.reLaunch({ url: '/pages/guide/guide' })
      }
    } catch (e) {}
  },

  onShow() {
    this.refreshBadge()
  },

  // 全局错误兜底：避免未捕获异常导致白屏
  watchErrors() {
    if (typeof wx.onError === 'function') {
      wx.onError((err) => console.error('[全局异常]', err))
    }
    if (typeof wx.onUnhandledRejection === 'function') {
      wx.onUnhandledRejection((res) => console.error('[未处理的 Promise]', res && res.reason))
    }
  },

  // 供各页面同步登录态
  syncSession() {
    this.globalData.role = wx.getStorageSync('role') || ''
    this.globalData.userInfo = wx.getStorageSync('userInfo') || null
    this.refreshBadge()
  },

  // 全局未读消息角标（tabBar 第 3 项：我的）
  refreshBadge() {
    const account = wx.getStorageSync('account')
    if (!account || !wx.cloud) {
      try { wx.removeTabBarBadge({ index: 2 }) } catch (e) {}
      return
    }
    wx.cloud.callFunction({ name: 'msgOps', data: { action: 'unreadCount', account: account } })
      .then((res) => {
        const n = (res && res.result && res.result.code === 0) ? (res.result.count || 0) : 0
        try {
          if (n > 0) wx.setTabBarBadge({ index: 2, text: n > 99 ? '99+' : String(n) })
          else wx.removeTabBarBadge({ index: 2 })
        } catch (e) {}
      })
      .catch(() => {})
  },

  // 清空登录态
  clearSession() {
    wx.removeStorageSync('account')
    wx.removeStorageSync('role')
    wx.removeStorageSync('userInfo')
    this.globalData.role = ''
    this.globalData.userInfo = null
    try { wx.removeTabBarBadge({ index: 2 }) } catch (e) {}
  }
})
