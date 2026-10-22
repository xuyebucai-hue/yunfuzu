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
    nearMode: false,
    radiusKm: 0,
    circles: []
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
        this.__userLoc = { longitude: loc.longitude, latitude: loc.latitude }
        this.setData({ longitude: loc.longitude, latitude: loc.latitude })
        if (this.data.radiusKm > 0) this.applyRadius()
        if (manual) util.toast('已回到当前位置')
      },
      fail: () => {
        if (manual) util.toast('定位失败，请在设置中开启位置权限')
      }
    })
  },

  onSearchInput(e) { this.setData({ keyword: e.detail.value.trim() }) },

  onSearch() {
    this.__radiusToken = (this.__radiusToken || 0) + 1
    this.setData({ nearMode: false, radiusKm: 0, circles: [] })
    this.fetchMapHouses(this.data.keyword, !!this.data.keyword)
  },

  setRadius(e) {
    const km = Number(e.currentTarget.dataset.km) || 0
    this.__radiusToken = (this.__radiusToken || 0) + 1
    this.setData({ radiusKm: km, nearMode: km > 0 })
    if (!km) {
      this.setData({ circles: [] })
      this.fetchMapHouses(this.data.keyword)
      return
    }
    this.applyRadius()
  },

  applyRadius() {
    const km = this.data.radiusKm
    if (!km) return
    const loc = this.__userLoc
    if (!loc) {
      this.initLocation(true)
      return
    }
    const token = ++this.__radiusToken
    wx.showLoading({ title: '筛选范围...', mask: true })
    util.callCloud('getNearHouses', {
      longitude: loc.longitude,
      latitude: loc.latitude,
      maxDistance: km * 1000
    }, { showError: false })
      .then((res) => {
        if (token !== this.__radiusToken) return
        wx.hideLoading()
        if (res && res.code === 0) {
          const houses = res.data || []
          this.drawCircle(loc, km, houses)
        } else {
          this.radiusFallback(loc, km, token)
        }
      })
      .catch(() => {
        if (token === this.__radiusToken) this.radiusFallback(loc, km, token)
      })
  },

  drawCircle(loc, km, houses) {
    this.setData({
      longitude: loc.longitude,
      latitude: loc.latitude,
      circles: [{
        latitude: loc.latitude,
        longitude: loc.longitude,
        radius: km * 1000,
        color: '#0E3B2E',
        fillColor: '#0E3B2E14',
        strokeWidth: 2
      }]
    })
    this.applyHouses(houses || [], false)
    if (!houses || !houses.length) util.toast('该范围内暂无房源')
  },

  radiusFallback(loc, km, token) {
    wx.hideLoading()
    if (token !== this.__radiusToken) return
    const all = this.__allHouses || []
    const max = km * 1000
    const houses = all.map((house) => {
      const c = this.coordOf(house)
      if (!c) return null
      const d = this.distance(loc.latitude, loc.longitude, c.lat, c.lng)
      return Object.assign({}, house, { distance: d })
    }).filter((house) => house && house.distance <= max)
      .sort((a, b) => a.distance - b.distance)
    this.drawCircle(loc, km, houses)
  },

  distance(lat1, lng1, lat2, lng2) {
    const R = 6371000
    const rad = (d) => d * Math.PI / 180
    const dLat = rad(lat2 - lat1)
    const dLng = rad(lng2 - lng1)
    const a = Math.sin(dLat / 2) ** 2 +
      Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2
    return 2 * R * Math.asin(Math.sqrt(a))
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
          bgColor: '#0E3B2E',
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
        this.__allHouses = houses
        this.applyHouses(houses, !!focusResult && houses.length > 0)
        if (houses.length === 0 && searchWord) util.toast('没搜到相关的房子')
      })
      .catch(() => { wx.hideLoading(); util.toast('加载失败，请重试') })
  },

  // 附近房源：按当前选择的范围筛选（未选择时默认 3km）
  nearbyHouses() {
    if (!this.data.radiusKm) {
      this.setData({ radiusKm: 3, nearMode: true }, () => this.applyRadius())
    } else {
      this.setData({ nearMode: true })
      this.applyRadius()
    }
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
