// pages/favorite/favorite.js
const util = require('../../utils/util')
const db = wx.cloud.database()

Page({
  data: {
    statusBarHeight: util.statusBarHeight(),
    list: [],
    loading: true
  },

  onShow() { this.fetchFavorites() },

  fetchFavorites() {
    const account = wx.getStorageSync('account')
    if (!account) {
      this.setData({ loading: false, list: [] })
      return
    }
    this.setData({ loading: true })
    db.collection('favorites').where({ userAccount: account }).orderBy('createTime', 'desc').limit(100).get()
      .then((res) => this.setData({ list: res.data || [], loading: false }))
      .catch((err) => {
        console.error('[favorite] 拉取失败', err)
        this.setData({ loading: false })
        util.toast('加载失败，请稍后重试')
      })
  },

  cancelFavorite(e) {
    const id = e.currentTarget.dataset.id
    util.confirm('确定要把这套房源移出心愿单吗？', '取消收藏').then((ok) => {
      if (!ok) return
      wx.showLoading({ title: '处理中...', mask: true })
      db.collection('favorites').doc(id).remove()
        .then(() => {
          wx.hideLoading()
          util.success('已取消')
          this.fetchFavorites()
        })
        .catch(() => { wx.hideLoading(); util.toast('操作失败，请重试') })
    })
  },

  goToDetail(e) {
    const id = e.currentTarget.dataset.id
    if (!id) return
    wx.navigateTo({ url: '/pages/detail/detail?id=' + id })
  },

  goFindHouse() { wx.switchTab({ url: '/pages/list/list' }) },

  goBack() { wx.navigateBack() }
})
