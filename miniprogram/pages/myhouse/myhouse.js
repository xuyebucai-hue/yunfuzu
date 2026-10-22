// pages/myhouse/myhouse.js
const util = require('../../utils/util')
const db = wx.cloud.database()

Page({
  data: {
    statusBarHeight: util.statusBarHeight(),
    list: [],
    loading: true,
    error: false
  },

  onShow() { this.fetchMyHouses() },

  onPullDownRefresh() {
    this.fetchMyHouses().then(() => wx.stopPullDownRefresh())
  },

  retry() { this.fetchMyHouses() },

  fetchMyHouses() {
    const myAccount = wx.getStorageSync('account')
    if (!myAccount) {
      this.setData({ list: [], loading: false })
      util.toast('请先登录')
      setTimeout(() => wx.navigateTo({ url: '/pages/login/login' }), 800)
      return Promise.resolve()
    }
    this.setData({ loading: true, error: false })
    return this.loadMine()
      .then((list) => this.setData({ list: list || [], loading: false, error: false }))
      .catch(() => this.setData({ loading: false, error: true }))
  },

  loadMine() {
    return util.callCloud('houseOps', { action: 'listMine', limit: 100, skip: 0 }, { showError: false })
      .then((res) => {
        if (res && res.code === 0) return res.data
        return this.loadMineLocal()
      })
      .catch(() => this.loadMineLocal())
  },

  loadMineLocal() {
    const myAccount = wx.getStorageSync('account')
    return db.collection('houses').where({ ownerAccount: myAccount }).orderBy('createTime', 'desc').get()
      .then((res) => res.data || [])
  },

  toggleStatus(e) {
    const { id, status } = e.currentTarget.dataset
    const next = !status
    wx.showLoading({ title: '处理中...', mask: true })
    util.callCloud('houseOps', { action: 'toggle', id: id, isShow: next }, { showError: false })
      .then((res) => {
        if (res && res.code === 0) {
          wx.hideLoading()
          util.success(next ? '已上架' : '已下架')
          this.fetchMyHouses()
          return
        }
        if (res && (res.code === 403 || res.code === 404)) {
          wx.hideLoading()
          util.toast(res.msg)
          return
        }
        return this.toggleLocal(id, next)
      })
      .catch(() => this.toggleLocal(id, next))
  },

  toggleLocal(id, next) {
    return db.collection('houses').doc(id).update({ data: { isShow: next } })
      .then(() => { wx.hideLoading(); util.success(next ? '已上架' : '已下架'); this.fetchMyHouses() })
      .catch(() => { wx.hideLoading(); util.toast('操作失败，请重试') })
  },

  deleteHouse(e) {
    const id = e.currentTarget.dataset.id
    const title = e.currentTarget.dataset.title || '这个房源'
    util.confirm('确定要删除【' + title + '】吗？删除后无法恢复', '确认删除', '确定删除').then((ok) => {
      if (!ok) return
      wx.showLoading({ title: '删除中...', mask: true })
      util.callCloud('houseOps', { action: 'remove', id: id }, { showError: false })
        .then((res) => {
          if (res && res.code === 0) {
            wx.hideLoading()
            util.success('删除成功')
            this.fetchMyHouses()
            return
          }
          if (res && (res.code === 403 || res.code === 404)) {
            wx.hideLoading()
            util.toast(res.msg)
            return
          }
          return this.removeLocal(id)
        })
        .catch(() => this.removeLocal(id))
    })
  },

  removeLocal(id) {
    return db.collection('houses').doc(id).remove()
      .then(() => { wx.hideLoading(); util.success('删除成功'); this.fetchMyHouses() })
      .catch(() => { wx.hideLoading(); util.toast('删除失败，请重试') })
  },

  editHouse(e) {
    wx.navigateTo({ url: '/pages/publish/publish?id=' + e.currentTarget.dataset.id })
  },

  viewDetail(e) {
    wx.navigateTo({ url: '/pages/detail/detail?id=' + e.currentTarget.dataset.id })
  },

  goBack() { wx.navigateBack() },

  goPublish() { wx.navigateTo({ url: '/pages/publish/publish' }) }
})
