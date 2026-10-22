// pages/list/list.js
const util = require('../../utils/util')
const db = wx.cloud.database()
const _ = db.command
const PAGE_SIZE = 12

function escapeReg(s) {
  return String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

Page({
  data: {
    statusBarHeight: util.statusBarHeight(),
    houseList: [],
    loading: true,
    error: false,
    loadingMore: false,
    hasMore: true,
    keyword: '',
    currentCity: '定位中…',
    activeFilter: '',
    selectedRegion: '全部',
    selectedPrice: '全部',
    selectedRange: '全部',
    userLat: null,
    userLng: null,
    rangeOptions: ['全部', '1km内', '3km内', '5km内', '10km内'],
    regionOptions: ['全部'],
    priceOptions: ['全部', '1000以下', '1000-2000', '2000-3000', '3000以上']
  },

  __skip: 0,
  __searchWord: '',

  onLoad() { this.initCity() },

  initCity() {
    wx.getLocation({
      type: 'gcj02',
      success: (r) => {
        this.setData({ userLat: r.latitude, userLng: r.longitude })
        util.callCloud('commuteMatch', { action: 'regeo', lng: r.longitude, lat: r.latitude }, { showError: false })
          .then((res) => {
            if (res && res.code === 0 && res.data) {
              this.setData({ currentCity: res.data.city || res.data.district || '北京' })
            } else {
              this.setData({ currentCity: '北京' })
            }
          })
          .catch(() => this.setData({ currentCity: '北京' }))
      },
      fail: () => this.setData({ currentCity: '北京' })
    })
  },

  chooseCity() {
    this.setData({ currentCity: '定位中…' })
    this.initCity()
  },

  onShow() {
    const app = getApp()
    if (app && app.refreshBadge) app.refreshBadge()
    const resetSearch = wx.getStorageSync('resetSearch')
    if (resetSearch) {
      wx.removeStorageSync('resetSearch')
      if (this.__clearTimer) {
        clearTimeout(this.__clearTimer)
        this.__clearTimer = null
      }
      this.setData({
        keyword: '',
        selectedRegion: '全部',
        selectedPrice: '全部',
        selectedRange: '全部',
        activeFilter: ''
      })
      this.getHouseList('')
      return
    }
    const passKeyword = wx.getStorageSync('passKeyword')
    const searchType = wx.getStorageSync('searchType')
    if (passKeyword) {
      wx.removeStorageSync('passKeyword')
      this.setData({ keyword: passKeyword })
      this.getHouseList(passKeyword)
    } else if (searchType) {
      wx.removeStorageSync('searchType')
      this.setData({ keyword: searchType })
      this.getHouseList(searchType)
    } else {
      this.getHouseList(this.data.keyword)
    }
  },

  onPullDownRefresh() {
    this.getHouseList(this.data.keyword).then(() => wx.stopPullDownRefresh())
  },

  retry() { this.getHouseList(this.data.keyword) },

  loadMore() {
    if (!this.data.hasMore || this.data.loading || this.data.loadingMore) return
    this.setData({ loadingMore: true })
    this.loadPage(false).then(() => this.setData({ loadingMore: false }))
  },

  onSearchInput(e) {
    const value = e.detail.value
    this.setData({ keyword: value })
    if (this.__clearTimer) {
      clearTimeout(this.__clearTimer)
      this.__clearTimer = null
    }
    if (String(value).trim() === '') {
      this.__clearTimer = setTimeout(() => {
        this.__clearTimer = null
        this.getHouseList('')
      }, 250)
    }
  },

  onSearch() {
    if (this.__clearTimer) {
      clearTimeout(this.__clearTimer)
      this.__clearTimer = null
    }
    const keyword = String(this.data.keyword || '').trim()
    if (this.data.keyword !== keyword) this.setData({ keyword: keyword })
    this.getHouseList(keyword)
  },

  clearSearch() {
    if (this.__clearTimer) {
      clearTimeout(this.__clearTimer)
      this.__clearTimer = null
    }
    this.setData({ keyword: '' })
    this.getHouseList('')
  },

  getHouseList(searchWord) {
    this.__searchWord = searchWord || ''
    this.setData({ loading: true, error: false, hasMore: true })
    if (this.data.selectedRange !== '全部') {
      return this.ensureLocation().then(() => this.getNearList())
    }
    this.__skip = 0
    return this.loadPage(true)
  },

  ensureLocation() {
    if (this.data.userLat && this.data.userLng) return Promise.resolve()
    return new Promise((resolve) => {
      wx.getLocation({
        type: 'gcj02',
        success: (r) => { this.setData({ userLat: r.latitude, userLng: r.longitude }); resolve() },
        fail: () => resolve()
      })
    })
  },

  extractDistrict(address) {
    const s = String(address || '')
    const m = s.match(/(?:省|市|自治区)([\u4e00-\u9fa5]{2,8}?(?:区|县))/) ||
      s.match(/([\u4e00-\u9fa5]{2,10}?(?:区|县))/)
    if (!m) return ''
    let d = m[1]
    const cut = d.lastIndexOf('市')
    if (cut > -1 && cut < d.length - 1) d = d.slice(cut + 1)
    return d
  },

  updateRegionOptions(list) {
    const merged = this.data.regionOptions.slice()
    ;(list || []).forEach((h) => {
      const d = this.extractDistrict(h.address_name)
      if (d && merged.indexOf(d) === -1 && merged.length < 9) merged.push(d)
    })
    if (merged.length !== this.data.regionOptions.length) {
      this.setData({ regionOptions: merged })
    }
  },

  applyClientFilters(list) {
    const kw = String(this.__searchWord || '').toLowerCase()
    const region = this.data.selectedRegion
    const price = this.data.selectedPrice
    return (list || []).filter((h) => {
      if (kw) {
        const hay = [
          String(h.title || ''),
          String(h.address_name || ''),
          Array.isArray(h.tags) ? h.tags.join(' ') : ''
        ].join(' ').toLowerCase()
        if (hay.indexOf(kw) === -1) return false
      }
      if (region !== '全部' && String(h.address_name || '').indexOf(region) === -1) return false
      const p = Number(h.price) || 0
      if (price === '1000以下' && !(p < 1000)) return false
      if (price === '1000-2000' && !((p >= 1000) && (p <= 2000))) return false
      if (price === '2000-3000' && !((p >= 2000) && (p <= 3000))) return false
      if (price === '3000以上' && !(p > 3000)) return false
      return true
    })
  },

  getNearList() {
    const km = parseInt(this.data.selectedRange, 10) || 10
    const lat = this.data.userLat
    const lng = this.data.userLng
    if (!lat || !lng) {
      util.toast('请先开启定位，才能按距离筛选')
      this.setData({ selectedRange: '全部', activeFilter: '' })
      return this.getHouseList(this.data.keyword)
    }
    return util.callCloud('getNearHouses', { longitude: lng, latitude: lat, maxDistance: km * 1000 }, { showError: false })
      .then((res) => {
        if (!res || res.code !== 0) throw new Error((res && res.msg) || '加载失败')
        let list = this.applyClientFilters(res.data || [])
        list = list.map((h) => Object.assign({}, h, {
          distanceText: (Number(h.distance || 0) / 1000).toFixed(1) + ' km'
        }))
        list.sort((a, b) => Number(a.distance || 0) - Number(b.distance || 0))
        this.updateRegionOptions(list)
        this.setData({ houseList: list, loading: false, error: false, hasMore: false })
      })
      .catch(() => this.setData({ loading: false, error: true }))
  },

  buildQuery() {
    const query = { isShow: true }
    const region = this.data.selectedRegion
    const kw = this.__searchWord
    const regionRe = region !== '全部' ? db.RegExp({ regexp: escapeReg(region), options: 'i' }) : null
    if (this.data.selectedPrice === '1000以下') {
      query.price = _.lt(1000)
    } else if (this.data.selectedPrice === '1000-2000') {
      query.price = _.and(_.gte(1000), _.lte(2000))
    } else if (this.data.selectedPrice === '2000-3000') {
      query.price = _.and(_.gte(2000), _.lte(3000))
    } else if (this.data.selectedPrice === '3000以上') {
      query.price = _.gt(3000)
    }
    if (!kw) {
      if (regionRe) query.address_name = regionRe
      return query
    }
    const re = db.RegExp({ regexp: escapeReg(kw), options: 'i' })
    const byTitle = Object.assign({}, query, { title: re })
    const byTag = Object.assign({}, query, { tags: re })
    let byAddress
    if (regionRe) {
      byTitle.address_name = regionRe
      byTag.address_name = regionRe
      byAddress = Object.assign({}, query, {
        address_name: db.RegExp({ regexp: escapeReg(region) + '[^,]*' + escapeReg(kw), options: 'i' })
      })
    } else {
      byAddress = Object.assign({}, query, { address_name: re })
    }
    return _.or([
      byTitle,
      byAddress,
      byTag
    ])
  },

  loadPage(reset) {
    const skip = reset ? 0 : this.__skip
    return db.collection('houses').where(this.buildQuery()).orderBy('createTime', 'desc').skip(skip).limit(PAGE_SIZE).get()
      .then((res) => {
        const data = res.data || []
        this.__skip = skip + data.length
        this.updateRegionOptions(data)
        this.setData({
          houseList: reset ? data : this.data.houseList.concat(data),
          loading: false,
          error: false,
          hasMore: data.length === PAGE_SIZE
        })
      })
      .catch((err) => {
        console.error('[list] 加载失败', err)
        this.setData({ loading: false, loadingMore: false, error: true })
      })
  },

  toggleFilter(e) {
    const type = e.currentTarget.dataset.type
    this.setData({ activeFilter: this.data.activeFilter === type ? '' : type })
  },

  selectRegion(e) {
    this.setData({ selectedRegion: e.currentTarget.dataset.val, activeFilter: '' })
    this.getHouseList(this.data.keyword)
  },

  selectPrice(e) {
    this.setData({ selectedPrice: e.currentTarget.dataset.val, activeFilter: '' })
    this.getHouseList(this.data.keyword)
  },

  selectRange(e) {
    this.setData({ selectedRange: e.currentTarget.dataset.val, activeFilter: '' })
    this.getHouseList(this.data.keyword)
  },

  clearFilters() {
    if (this.__clearTimer) {
      clearTimeout(this.__clearTimer)
      this.__clearTimer = null
    }
    this.setData({
      keyword: '',
      selectedRegion: '全部',
      selectedPrice: '全部',
      selectedRange: '全部',
      activeFilter: ''
    })
    this.getHouseList('')
  },

  goToDetail(e) {
    const id = e.currentTarget.dataset.id
    if (!id) return
    wx.navigateTo({ url: '/pages/detail/detail?id=' + id })
  },

  goToMap() { wx.navigateTo({ url: '/pages/map/map' }) },

  onShareAppMessage() {
    return { title: '云福租 · 优质房源等你来', path: '/pages/list/list' }
  },

  onShareTimeline() {
    return { title: '云福租 · 优质房源等你来' }
  }
})
