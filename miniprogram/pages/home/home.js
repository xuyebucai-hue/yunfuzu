// pages/home/home.js
const util = require('../../utils/util')
const db = wx.cloud.database()

Page({
  data: {
    statusBarHeight: util.statusBarHeight(),
    currentCity: '定位中…',
    bannerList: [
      { id: 1, image: '/images/banner1.jpg' },
      { id: 2, image: '/images/banner2.jpg' }
    ],
    recommendList: [],
    cheapList: [],
    tabIndex: 0,
    loading: true,
    error: false,
    guestTip: false
  },

  onLoad() {
    this.loadAll()
    this.initCity()
  },

  initCity(notify) {
    wx.getLocation({
      type: 'gcj02',
      success: (r) => {
        util.callCloud('commuteMatch', { action: 'regeo', lng: r.longitude, lat: r.latitude }, { showError: false })
          .then((res) => {
            const city = (res && res.code === 0 && res.data && res.data.city) ? res.data.city : '北京'
            this.setData({ currentCity: city })
            if (notify) util.toast('当前城市：' + city)
          })
          .catch(() => {
            this.setData({ currentCity: '北京' })
            if (notify) util.toast('定位失败，已切换到北京')
          })
      },
      fail: () => {
        this.setData({ currentCity: '北京' })
        if (notify) util.toast('定位失败，已切换到北京')
      }
    })
  },

  onShow() {
    if (this.__loaded) this.loadAll(false)
    this.refreshGuestTip()
    const app = getApp()
    if (app && app.refreshBadge) app.refreshBadge()
  },

  refreshGuestTip() {
    const logged = !!wx.getStorageSync('account')
    this.setData({ guestTip: !logged && !this.__tipClosed })
  },

  closeTip() {
    this.__tipClosed = true
    this.setData({ guestTip: false })
  },

  goLogin() { wx.navigateTo({ url: '/pages/login/login' }) },

  onPullDownRefresh() {
    this.loadAll(false).then(() => wx.stopPullDownRefresh())
  },

  retry() { this.loadAll() },

  loadAll(withSkeleton) {
    if (withSkeleton !== false) this.setData({ loading: true, error: false })
    return Promise.all([this.fetchRecommend(), this.fetchCheap()])
      .then(() => {
        this.__loaded = true
        this.setData({ loading: false, error: false })
      })
      .catch(() => this.setData({ loading: false, error: true }))
  },

  fetchRecommend() {
    return db.collection('houses').where({ isShow: true }).orderBy('createTime', 'desc').limit(4).get()
      .then((res) => this.setData({ recommendList: res.data || [] }))
  },

  fetchCheap() {
    return db.collection('houses').where({ isShow: true }).orderBy('price', 'asc').limit(4).get()
      .then((res) => this.setData({ cheapList: res.data || [] }))
  },

  switchTab(e) { this.setData({ tabIndex: parseInt(e.currentTarget.dataset.index, 10) }) },

  goToDetail(e) {
    const houseId = e.currentTarget.dataset.id
    if (!houseId) return
    wx.navigateTo({ url: '/pages/detail/detail?id=' + houseId })
  },

  goToMap() { wx.navigateTo({ url: '/pages/map/map' }) },
  goToCommute() { wx.navigateTo({ url: '/pages/commute/commute' }) },
  goToSearch() { wx.switchTab({ url: '/pages/list/list' }) },
  chooseCity() { this.initCity(true) },

  goToList(e) {
    let type = e.currentTarget.dataset.type || ''
    // 「优质 / 特价」不是可检索字段，直接进全部房源，避免出现空列表
    if (type === '优质' || type === '特价') type = ''
    if (type) wx.setStorageSync('searchType', type)
    else wx.removeStorageSync('searchType')
    wx.switchTab({ url: '/pages/list/list' })
  },

  viewMore() { wx.switchTab({ url: '/pages/list/list' }) },

  onShareAppMessage() {
    return { title: '云福租 · 找房更省心', path: '/pages/home/home' }
  },

  onShareTimeline() {
    return { title: '云福租 · 找房更省心' }
  }
})
