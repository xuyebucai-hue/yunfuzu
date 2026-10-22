// pages/guide/guide.js
const util = require('../../utils/util')

Page({
  data: {
    statusBarHeight: util.statusBarHeight(),
    role: 'tenant'
  },

  onLoad() {
    if (wx.getStorageSync('guideDone')) {
      wx.switchTab({ url: '/pages/home/home' })
      return
    }
    const pref = wx.getStorageSync('preferredRole')
    if (pref) this.setData({ role: pref })
  },

  onShow() {
    try {
      wx.setNavigationBarColor({ frontColor: '#ffffff', backgroundColor: '#0E3B2E' })
    } catch (e) {}
  },

  onHide() { this.resetNavColor() },
  onUnload() { this.resetNavColor() },

  resetNavColor() {
    try {
      wx.setNavigationBarColor({ frontColor: '#000000', backgroundColor: '#F7F4EE' })
    } catch (e) {}
  },

  chooseRole(e) {
    this.setData({ role: e.currentTarget.dataset.role })
  },

  start() { this.finish(this.data.role) },

  skip() { this.finish('tenant') },

  finish(role) {
    wx.setStorageSync('preferredRole', role)
    wx.setStorageSync('guideDone', true)
    wx.switchTab({ url: '/pages/home/home' })
  },

  goLogin() { wx.navigateTo({ url: '/pages/login/login' }) }
})
