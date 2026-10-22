// pages/commute/commute.js
const util = require('../../utils/util')

Page({
  data: {
    statusBarHeight: util.statusBarHeight(),
    workName: '',
    workLat: null,
    workLng: null,
    mode: 'transit',
    maxMinutes: 30,
    isCustom: false,
    sortBy: 'commute',
    results: [],
    loading: false,
    usingAmap: false,
    matched: false
  },

  goBack() { wx.navigateBack() },

  chooseWork() {
    const page = this
    wx.navigateTo({
      url: '/pages/locationPicker/locationPicker',
      events: {
        onPicked(data) {
          page.setData({ workName: data.name, workLat: data.latitude, workLng: data.longitude })
        }
      }
    })
  },

  setMode(e) { this.setData({ mode: e.currentTarget.dataset.mode }) },
  setMinutes(e) { this.setData({ maxMinutes: Number(e.currentTarget.dataset.min), isCustom: false }) },

  setCustomMinutes() {
    const page = this
    wx.showModal({
      title: '自定义通勤时间',
      editable: true,
      placeholderText: '输入分钟数，如 25',
      success: (r) => {
        if (!r.confirm) return
        const n = parseInt(r.content, 10)
        if (!n || n <= 0) return util.toast('请输入有效分钟数')
        page.setData({ maxMinutes: n, isCustom: true })
      }
    })
  },
  setSort(e) { this.setData({ sortBy: e.currentTarget.dataset.sort }) },

  doMatch() {
    if (!this.data.workLat) return util.toast('请先选择工作地点')
    this.setData({ loading: true, matched: false })
    util.callCloud('commuteMatch', {
      workLat: this.data.workLat,
      workLng: this.data.workLng,
      mode: this.data.mode,
      maxMinutes: this.data.maxMinutes,
      sortBy: this.data.sortBy,
      maxResults: 20
    }, { showError: false })
      .then((res) => {
        if (res && res.code === 0) {
          this.setData({ results: res.data || [], usingAmap: !!res.usingAmap, loading: false, matched: true })
        } else {
          throw new Error((res && res.error) || '匹配失败')
        }
      })
      .catch((e) => {
        this.setData({ loading: false })
        util.toast((e && e.message) || '匹配失败，请重试')
      })
  },

  goRoute(e) {
    const i = e.currentTarget.dataset.index
    const h = this.data.results[i]
    if (!h) return
    const qs = [
      'houseId=' + encodeURIComponent(h.id || ''),
      'houseTitle=' + encodeURIComponent(h.title || ''),
      'houseLat=' + h.latitude,
      'houseLng=' + h.longitude,
      'workLat=' + this.data.workLat,
      'workLng=' + this.data.workLng,
      'workName=' + encodeURIComponent(this.data.workName || '工作地点'),
      'mode=' + this.data.mode
    ].join('&')
    wx.navigateTo({ url: '/pages/route/route?' + qs })
  },

  goDetail(e) {
    wx.navigateTo({ url: '/pages/detail/detail?id=' + e.currentTarget.dataset.id })
  }
})