// pages/profile/profile.js
const util = require('../../utils/util')

Page({
  data: {
    statusBarHeight: util.statusBarHeight(),
    role: 'tenant',
    roleName: '',
    userInfo: {},
    account: '',
    unread: 0
  },

  onShow() {
    const account = wx.getStorageSync('account') || ''
    const role = wx.getStorageSync('role') || 'tenant'
    const preferredRole = wx.getStorageSync('preferredRole') || 'tenant'
    const userInfo = wx.getStorageSync('userInfo')

    let roleName = '租客'
    if (role === 'landlord') roleName = '房东'
    if (role === 'admin') roleName = '超级管理员'

    this.setData({
      account: account,
      role: account ? role : preferredRole,
      roleName: account ? roleName : '',
      userInfo: userInfo || { nickName: '未登录', avatarUrl: '/images/avatar.png' }
    })

    this.refreshUnread()
  },

  refreshUnread() {
    if (!wx.getStorageSync('account')) {
      this.setData({ unread: 0 })
      this.clearBadge()
      return
    }
    util.callCloud('msgOps', { action: 'unreadCount', account: wx.getStorageSync('account') }, { showError: false })
      .then((res) => {
        const n = (res && res.code === 0) ? (res.count || 0) : 0
        this.setData({ unread: n })
        if (n > 0) {
          try { wx.setTabBarBadge({ index: 2, text: n > 99 ? '99+' : String(n) }) } catch (e) {}
        } else {
          this.clearBadge()
        }
      })
      .catch(() => {})
  },

  clearBadge() {
    try { wx.removeTabBarBadge({ index: 2 }) } catch (e) {}
  },

  navTo(e) {
    const url = e.currentTarget.dataset.url
    if (!url) return
    if (!wx.getStorageSync('account')) return util.requireLogin()
    wx.navigateTo({ url: url })
  },



  gotoLogin() { wx.navigateTo({ url: '/pages/login/login' }) },

  logout() {
    util.confirm('确定要退出当前账号吗？', '退出登录').then((ok) => {
      if (!ok) return
      const app = getApp()
      if (app && app.clearSession) app.clearSession()
      else {
        wx.removeStorageSync('account')
        wx.removeStorageSync('role')
        wx.removeStorageSync('userInfo')
      }
      this.clearBadge()
      this.setData({ account: '', role: 'tenant', roleName: '', userInfo: { nickName: '未登录' }, unread: 0 })
      util.success('已退出登录')
      setTimeout(() => wx.reLaunch({ url: '/pages/login/login' }), 600)
    })
  }
})