// pages/home/home.js
const util = require('../../utils/util')
const db = wx.cloud.database()

Page({
  data: {
    statusBarHeight: util.statusBarHeight(),
    currentCity: '定位中…',
    recommendList: [],
    loading: true,
    error: false,
    scrolled: false,
    searchKeyword: ''
  },

  onLoad() {
    this.loadAll()
    this.initCity()
    this.syncNavColor(false)
  },

  onShow() {
    if (this.__loaded) this.loadAll(false)
    const app = getApp()
    if (app && app.refreshBadge) app.refreshBadge()
    this.syncNavColor(this.data.scrolled)
  },

  onHide() { this.resetNavColor() },
  onUnload() { this.resetNavColor() },

  onPageScroll(e) {
    const scrolled = e.scrollTop > 60
    if (scrolled === this.data.scrolled) return
    this.setData({ scrolled })
    this.syncNavColor(scrolled)
  },

  syncNavColor(scrolled) {
    if (!wx.setNavigationBarColor) return
    try {
      wx.setNavigationBarColor({
        frontColor: scrolled ? '#000000' : '#ffffff',
        backgroundColor: scrolled ? '#F7F4EE' : '#0E1A17',
        animation: { duration: 200, timingFunc: 'easeIn' }
      })
    } catch (e) {}
  },

  resetNavColor() {
    if (!wx.setNavigationBarColor) return
    try {
      wx.setNavigationBarColor({ frontColor: '#000000', backgroundColor: '#F7F4EE' })
    } catch (e) {}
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

  chooseCity() { this.initCity(true) },

  onSearchInput(e) {
    this.setData({ searchKeyword: e.detail.value })
  },

  doSearch() {
    const keyword = String(this.data.searchKeyword || '').trim()
    if (!keyword) return this.goAllHouses()
    wx.setStorageSync('passKeyword', keyword)
    wx.removeStorageSync('resetSearch')
    wx.switchTab({ url: '/pages/list/list' })
  },

  goAllHouses() {
    this.setData({ searchKeyword: '' })
    wx.removeStorageSync('passKeyword')
    wx.setStorageSync('resetSearch', true)
    wx.switchTab({ url: '/pages/list/list' })
  },

  retry() { this.loadAll() },

  loadAll(withSkeleton) {
    if (withSkeleton !== false) this.setData({ loading: true, error: false })
    return this.fetchRecommend()
      .then(() => {
        this.__loaded = true
        this.setData({ loading: false, error: false })
      })
      .catch(() => this.setData({ loading: false, error: true }))
  },

  fetchRecommend() {
    return db.collection('houses')
      .where({ isShow: true })
      .orderBy('createTime', 'desc')
      .limit(4)
      .get()
      .then((res) => this.setData({ recommendList: res.data || [] }))
  },

  goToDetail(e) {
    const houseId = e.currentTarget.dataset.id
    if (!houseId) return
    wx.navigateTo({ url: '/pages/detail/detail?id=' + houseId })
  },

  goToMap() { wx.navigateTo({ url: '/pages/map/map' }) },
  goToCommute() { wx.navigateTo({ url: '/pages/commute/commute' }) },

  goPublish() {
    if (!util.requireLogin('/pages/publish/publish')) return
    wx.navigateTo({ url: '/pages/publish/publish' })
  },

  onShareAppMessage() {
    return { title: '云福租 · 让租房更简单', path: '/pages/home/home' }
  },

  onShareTimeline() {
    return { title: '云福租 · 让租房更简单' }
  }
})
