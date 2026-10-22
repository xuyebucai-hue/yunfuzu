// pages/messages/messages.js
const util = require('../../utils/util')

Page({
  data: {
    statusBarHeight: util.statusBarHeight(),
    list: [],
    loading: true,
    unread: 0,
    refreshing: false
  },

  onShow() { this.fetchMessages() },

  onRefresh() {
    this.setData({ refreshing: true })
    this.fetchMessages()
    setTimeout(() => this.setData({ refreshing: false }), 600)
  },

  fetchMessages() {
    const account = wx.getStorageSync('account')
    if (!account) {
      this.setData({ list: [], loading: false })
      return
    }
    this.setData({ loading: true })
    util.callCloud('msgOps', { action: 'list', account: account, limit: 50, skip: 0 }, { showError: false })
      .then((res) => {
        const raw = (res && res.code === 0) ? (res.data || []) : []
        const list = raw.map((m) => Object.assign({}, m, {
          timeText: util.formatTime(m.createTime),
          iconText: this.iconOf(m.type),
          typeText: this.typeOf(m.type)
        }))
        const unread = list.filter((m) => !m.read).length
        this.setData({ list: list, loading: false, unread: unread })
        this.markRead()
      })
      .catch(() => this.setData({ list: [], loading: false }))
  },

  iconOf(type) {
    if (type === 'order_new') return '📩'
    if (type === 'order_submitted') return '📨'
    if (type === 'order_accepted') return '🎉'
    if (type === 'order_rejected') return '📅'
    return '🔔'
  },

  typeOf(type) {
    if (type && type.indexOf('order_') === 0) return '看房预约'
    return '系统通知'
  },

  markRead() {
    util.callCloud('msgOps', { action: 'markRead', account: wx.getStorageSync('account') }, { showError: false })
      .then(() => {
        this.setData({
          unread: 0,
          list: (this.data.list || []).map((m) => Object.assign({}, m, { read: true }))
        })
        try { wx.removeTabBarBadge({ index: 2 }) } catch (e) {}
      })
      .catch(() => {})
  },

  openMessage(e) {
    const item = this.data.list[e.currentTarget.dataset.index]
    if (item && item.orderId) {
      wx.navigateTo({ url: '/pages/orders/orders' })
    } else {
      wx.showModal({
        title: item ? item.title : '通知',
        content: (item && item.content) || '',
        showCancel: false,
        confirmText: '知道了'
      })
    }
  },

  goBack() { wx.navigateBack() }
})
