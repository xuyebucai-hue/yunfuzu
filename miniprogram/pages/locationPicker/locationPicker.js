// pages/locationPicker/locationPicker.js
const util = require('../../utils/util')

Page({
  data: {
    statusBarHeight: util.statusBarHeight(),
    longitude: 116.53,
    latitude: 39.90,
    addressName: '',
    keyword: '',
    resolving: false
  },

  onLoad() {
    this.mapCtx = wx.createMapContext('pickerMap')
    this._center = { lng: this.data.longitude, lat: this.data.latitude }
    this._lastKey = ''
    wx.getLocation({
      type: 'gcj02',
      success: (r) => this.recenter(r.longitude, r.latitude),
      fail: () => this.resolveAddress(this.data.longitude, this.data.latitude)
    })
  },

  // 只有主动改中心点（定位/搜索）才更新地图坐标，拖动时不重设，避免地图重绘卡顿
  recenter(lng, lat) {
    this._center = { lng: lng, lat: lat }
    this.setData({ longitude: lng, latitude: lat })
    this.resolveAddress(lng, lat)
  },

  onRegionChange(e) {
    if (e.type === 'begin') { this._dragging = true; return }
    if (e.type !== 'end') return
    this._dragging = false
    this.mapCtx.getCenterLocation({
      success: (r) => {
        this._center = { lng: r.longitude, lat: r.latitude }
        if (this._addrTimer) clearTimeout(this._addrTimer)
        this._addrTimer = setTimeout(() => {
          this.resolveAddress(r.longitude, r.latitude)
        }, 700)
      }
    })
  },

  resolveAddress(lng, lat) {
    const key = Number(lng).toFixed(4) + ',' + Number(lat).toFixed(4)
    if (this._lastKey === key) return
    this._lastKey = key
    this.setData({ resolving: true })
    util.callCloud('commuteMatch', { action: 'regeo', lng: lng, lat: lat }, { showError: false })
      .then((res) => {
        if (res && res.code === 0 && res.data && res.data.name) {
          this.setData({ addressName: res.data.name })
        }
      })
      .catch(() => {})
      .then(() => this.setData({ resolving: false }))
  },

  onKeyword(e) { this.setData({ keyword: e.detail.value.trim() }) },

  search() {
    const kw = this.data.keyword
    if (!kw) return
    util.callCloud('commuteMatch', { action: 'geo', address: kw }, { showError: false })
      .then((res) => {
        if (res && res.code === 0) {
          this.setData({ addressName: res.data.name })
          this._lastKey = Number(res.data.lng).toFixed(4) + ',' + Number(res.data.lat).toFixed(4)
          this.recenter(res.data.lng, res.data.lat)
        } else {
          util.toast((res && res.error) || '没找到该地点')
        }
      })
      .catch(() => util.toast('搜索失败，请重试'))
  },

  locate() {
    wx.getLocation({
      type: 'gcj02',
      success: (r) => this.recenter(r.longitude, r.latitude),
      fail: () => util.toast('定位失败')
    })
  },

  confirm() {
    const c = this._center || { lng: this.data.longitude, lat: this.data.latitude }
    const done = (name) => {
      const ec = this.getOpenerEventChannel && this.getOpenerEventChannel()
      if (ec && ec.emit) {
        ec.emit('onPicked', { name: name || '地图选点', latitude: c.lat, longitude: c.lng })
      }
      wx.navigateBack()
    }
    if (this.data.addressName) return done(this.data.addressName)
    util.callCloud('commuteMatch', { action: 'regeo', lng: c.lng, lat: c.lat }, { showError: false })
      .then((res) => done(res && res.code === 0 ? res.data.name : ''))
      .catch(() => done(''))
  },

  goBack() { wx.navigateBack() }
})
