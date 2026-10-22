// pages/orders/orders.js
const util = require('../../utils/util')
const db = wx.cloud.database()

Page({
  data: {
    statusBarHeight: util.statusBarHeight(),
    role: '',
    orders: [],
    loading: true,
    error: false,
    refreshing: false
  },

  onLoad() {
    const role = wx.getStorageSync('role') || 'tenant'
    this.setData({ role })
  },

  onShow() { this.fetchOrders() },

  onPullDownRefresh() {
    this.fetchOrders().then(() => wx.stopPullDownRefresh())
  },

  onRefresh() {
    this.setData({ refreshing: true })
    this.fetchOrders().then(() => this.setData({ refreshing: false }))
  },

  retry() { this.fetchOrders() },

  fetchOrders() {
    const account = wx.getStorageSync('account')
    const role = this.data.role
    this.setData({ loading: true, error: false })

    if (!account) {
      this.setData({ orders: [], loading: false, error: false })
      return Promise.resolve()
    }

    return util.callCloud('orderOps', {
      action: 'list', account: account, role: role, limit: 100
    }, { showError: false })
      .then((res) => {
        if (!res || res.code !== 0) throw new Error((res && res.msg) || '加载失败')
        this.setData({ orders: res.data || [], loading: false, error: false })
      })
      .catch((err) => {
        console.warn('[orders] 云函数不可用，使用本地查询兜底', err)
        return this.fetchOrdersLocally(account, role)
      })
  },

  fetchOrdersLocally(account, role) {
    const query = role === 'tenant' ? { tenantAccount: account } : { landlordAccount: account }
    return db.collection('orders').where(query).orderBy('createTime', 'desc').get()
      .then((res) => this.setData({ orders: res.data || [], loading: false, error: false }))
      .catch((err) => {
        console.error('[orders] 加载失败', err)
        this.setData({ loading: false, error: true })
      })
  },

  handleOrder(e) {
    const { id, type } = e.currentTarget.dataset
    const statusText = type === 'accepted' ? '已接受预约' : '已拒绝预约'
    wx.showLoading({ title: '处理中...', mask: true })

    util.callCloud('orderOps', {
      action: 'update',
      account: wx.getStorageSync('account'),
      id: id,
      status: type
    }, { showError: false })
      .then((res) => {
        if (res && res.code === 0) return res
        if (res && (res.code === 409 || res.code === 403 || res.code === 404)) {
          const e2 = new Error(res.msg || '该预约已处理')
          e2.__biz = true
          throw e2
        }
        return this.handleOrderLocally(id, type)
      })
      .catch((err) => {
        if (err && err.__biz) throw err
        console.warn('[orders] orderOps 不可用，本地兜底', err)
        return this.handleOrderLocally(id, type)
      })
      .then(() => {
        wx.hideLoading()
        util.success(statusText)
        this.fetchOrders()
      })
      .catch((err) => {
        wx.hideLoading()
        const msg = this.explainError(err)
        if (msg.length > 18) {
          wx.showModal({ title: '无法处理预约', content: msg, showCancel: false, confirmText: '知道了' })
        } else {
          util.toast(msg)
        }
        this.fetchOrders()
      })
  },

  explainError(err) {
    const s = String((err && (err.errMsg || err.message)) || '')
    if (err && (err.errCode === -501000 || s.indexOf('-501000') > -1 || /function not found/i.test(s))) {
      return '预约服务未部署。请在开发者工具中右键 cloudfunctions/orderOps，选择「上传并部署：云端安装依赖」后重试。'
    }
    if (/permission|permission denied|无权/i.test(s)) {
      return '没有权限处理该预约。请确认当前登录的是发布该房源的房东账号，并已部署 orderOps 云函数（房东处理预约必须走云函数）。'
    }
    return (err && err.message) || s || '操作失败，请重试'
  },

  handleOrderLocally(id, type) {
    const order = (this.data.orders || []).filter(function (o) { return o._id === id })[0] || {}
    return db.collection('orders').doc(id).update({ data: { status: type } })
      .then(() => {
        if (!order.tenantAccount) return
        return util.callCloud('msgOps', {
          action: 'send',
          account: wx.getStorageSync('account'),
          toAccount: order.tenantAccount,
          type: type === 'accepted' ? 'order_accepted' : 'order_rejected',
          title: type === 'accepted' ? '预约已接受' : '预约未通过',
          content: (order.houseTitle || '房源') + ' · ' + (order.bookDate || '') + ' ' + (order.bookTime || ''),
          orderId: id
        }, { showError: false }).catch(function () {})
      })
  },

  copyOrderId(e) {
    wx.setClipboardData({ data: e.currentTarget.dataset.id, success: () => util.toast('已复制订单号') })
  },

  goFind() { wx.switchTab({ url: '/pages/list/list' }) },

  goBack() { wx.navigateBack() }
})
