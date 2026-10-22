// pages/map/map.js
const util = require('../../utils/util')
const db = wx.cloud.database()
const _ = db.command

Page({
  data: {
    statusBarHeight: util.statusBarHeight(),
    markers: [],
    houseList: [],
    longitude: 116.53,
    latitude: 39.90,
    keyword: '',
    nearMode: false
  },

  onLoad() {
    this.__loaded = false
    this.initLocation()
  },

  onShow() {
    if (this.__loaded) return
    this.__loaded = true
    this.fetchMapHouses()
  },

  initLocation(manual) {
    wx.getLocation({
      type: 'gcj02',
      success: (loc) => {
        this.setData({ longitude: loc.longitude, latitude: loc.latitude })
        if (manual) util.toast('已回到当前位置')
      },
      fail: () => {
        if (manual) util.toast('定位失败，请在设置中开启位置权限')
      }
    })
  },

  onSearchInput(e) { this.setData({ keyword: e.detail.value.trim() }) },

  onSearch() {
    this.setData({ nearMode: false })
    this.fetchMapHouses(this.data.keyword, !!this.data.keyword)
  },

  // 兼容 GeoPoint / 数组 / 独立经纬度字段（修复原 length===2 误判）
  coordOf(house) {
    if (!house) return null
    const loc = house.location
    if (loc) {
      if (loc.coordinates && loc.coordinates.length === 2) {
        const lng = Number(loc.coordinates[0]); const lat = Number(loc.coordinates[1])
        if (lng && lat && !isNaN(lng) && !isNaN(lat)) return { lng: lng, lat: lat }
      } else if (Array.isArray(loc) && loc.length === 2) {
        const lng = Number(loc[0]); const lat = Number(loc[1])
        if (lng && lat && !isNaN(lng) && !isNaN(lat)) return { lng: lng, lat: lat }
      }
    }
    const lat = Number(house.latitude); const lng = Number(house.longitude)
    if (lat && lng && !isNaN(lat) && !isNaN(lng)) return { lng: lng, lat: lat }
    return null
  },

  buildMarkers(houses) {
    const markers = []
    ;(houses || []).forEach((house, index) => {
      const c = this.coordOf(house)
      if (!c) return
      markers.push({
        id: index,
        latitude: c.lat,
        longitude: c.lng,
        width: 30,
        height: 30,
        callout: {
          content: ' ¥' + (house.price || 0) + ' | ' + (house.title || '房源') + ' ',
          color: '#ffffff',
          fontSize: 12,
          borderRadius: 8,
          bgColor: '#6b6dfa',
          padding: 6,
          display: 'ALWAYS'
        }
      })
    })
    return markers
  },

  applyHouses(houses, moveToFirst) {
    const markers = this.buildMarkers(houses)
    const next = { houseList: houses || [], markers: markers }
    if (moveToFirst && markers.length) {
      next.longitude = markers[0].longitude
      next.latitude = markers[0].latitude
    }
    this.setData(next)
  },

  fetchMapHouses(searchWord, focusResult) {
    searchWord = searchWord || ''
    wx.showLoading({ title: '加载房源中...' })
    const base = { isShow: true }
    let query = base
    if (searchWord) {
      const safe = String(searchWord).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      const re = db.RegExp({ regexp: safe, options: 'i' })
      query = _.or([
        Object.assign({}, base, { title: re }),
        Object.assign({}, base, { address_name: re }),
        Object.assign({}, base, { tags: re })
      ])
    }
    db.collection('houses').where(query).limit(100).get()
      .then((res) => {
        wx.hideLoading()
        const houses = res.data || []
        this.applyHouses(houses, !!focusResult && houses.length > 0)
        if (houses.length === 0 && searchWord) util.toast('没搜到相关的房子')
      })
      .catch(() => { wx.hideLoading(); util.toast('加载失败，请重试') })
  },

  // 附近房源：定位 -> 云函数 geoNear（10 公里内）
  nearbyHouses() {
    wx.showLoading({ title: '定位中...', mask: true })
    wx.getLocation({
      type: 'gcj02',
      success: (loc) => {
        util.callCloud('getNearHouses', { longitude: loc.longitude, latitude: loc.latitude, maxDistance: 10000 }, { showError: false })
          .then((res) => {
            wx.hideLoading()
            if (res && res.code === 0) {
              const houses = res.data || []
              this.setData({ longitude: loc.longitude, latitude: loc.latitude, nearMode: true })
              this.applyHouses(houses, false)
              if (!houses.length) util.toast('附近暂无房源')
            } else {
              this.fetchMapHouses(this.data.keyword)
            }
          })
          .catch(() => { wx.hideLoading(); this.fetchMapHouses(this.data.keyword) })
      },
      fail: () => { wx.hideLoading(); util.toast('定位失败，请在设置中开启位置权限') }
    })
  },

  moveToLocation() {
    this.initLocation(true)
  },

  onMarkerTap(e) {
    const markerId = (e.detail && e.detail.markerId !== undefined) ? e.detail.markerId : e.markerId
    const clicked = this.data.houseList[markerId]
    if (clicked && clicked._id) {
      wx.navigateTo({ url: '/pages/detail/detail?id=' + clicked._id })
    } else {
      util.toast('房源信息异常')
    }
  },

  goBack() {
    wx.navigateBack({ delta: 1, fail: () => wx.switchTab({ url: '/pages/home/home' }) })
  }
})
