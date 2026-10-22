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
    guestTip: false,
    scrolled: false,
    showStory: false,
    story: {},
    stories: [
      {
        index: '01',
        title: '独居的尺度',
        desc: '一个人住，也要有完整的客厅、一张好椅子，和下午四点的光。',
        body: '独居不是把生活缩小，而是把注意力还给自己。选一套采光完整、动线清楚的房子，留一张能坐很久的椅子，给下班后的两小时一个落点。房子不必大，但要有属于你的角落。'
      },
      {
        index: '02',
        title: '两个人的合租',
        desc: '好的合租不是分摊房租，是各自有门，也共享一盏灯。',
        body: '合租的舒适度，往往决定于公共区域和作息边界。优先看通勤是否顺路、卫生间是否独立、公共空间是否够用。先把规则说清楚，再把日子过松弛。'
      }
    ]
  },

  onLoad() {
    this.loadAll()
    this.initCity()
    this.syncNavColor(false)
  },

  onShow() {
    if (this.__loaded) this.loadAll(false)
    this.refreshGuestTip()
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

  refreshGuestTip() {
    const logged = !!wx.getStorageSync('account')
    this.setData({ guestTip: !logged && !this.__tipClosed })
  },

  closeTip() {
    this.__tipClosed = true
    this.setData({ guestTip: false })
  },

  goLogin() { wx.navigateTo({ url: '/pages/login/login' }) },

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
      .limit(6)
      .get()
      .then((res) => this.setData({ recommendList: res.data || [] }))
  },

  goToDetail(e) {
    const houseId = e.currentTarget.dataset.id
    if (!houseId) return
    wx.navigateTo({ url: '/pages/detail/detail?id=' + houseId })
  },

  goSearch() { wx.switchTab({ url: '/pages/list/list' }) },
  viewMore() { wx.switchTab({ url: '/pages/list/list' }) },
  goToMap() { wx.navigateTo({ url: '/pages/map/map' }) },
  goToCommute() { wx.navigateTo({ url: '/pages/commute/commute' }) },

  goPublish() {
    if (!util.requireLogin('/pages/publish/publish')) return
    wx.navigateTo({ url: '/pages/publish/publish' })
  },

  openStory(e) {
    const index = Number(e.currentTarget.dataset.index)
    const story = this.data.stories[index]
    if (!story) return
    this.setData({ showStory: true, story: story })
  },

  closeStory() { this.setData({ showStory: false }) },

  noop() {},

  onShareAppMessage() {
    return { title: '云福租 · 把日子住成想要的样子', path: '/pages/home/home' }
  },

  onShareTimeline() {
    return { title: '云福租 · 把日子住成想要的样子' }
  }
})
