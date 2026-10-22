// pages/route/route.js
const util = require('../../utils/util')

Page({
  data: {
    statusBarHeight: util.statusBarHeight(),
    mode: 'transit',
    longitude: 116.397,
    latitude: 39.908,
    houseId: '',
    houseTitle: '',
    houseLat: 0,
    houseLng: 0,
    workLat: 0,
    workLng: 0,
    workName: '',
    polyline: [],
    markers: [],
    includePoints: [],
    durationMin: 0,
    distanceKm: '0',
    estimated: false,
    loading: true
  },

  onLoad(options) {
    const o = options || {}
    this.setData({
      houseId: o.houseId || '',
      houseTitle: decodeURIComponent(o.houseTitle || '房源'),
      houseLat: Number(o.houseLat),
      houseLng: Number(o.houseLng),
      workLat: Number(o.workLat),
      workLng: Number(o.workLng),
      workName: decodeURIComponent(o.workName || '工作地点'),
      mode: o.mode || 'transit',
      longitude: Number(o.workLng) || 116.397,
      latitude: Number(o.workLat) || 39.908
    })
    this.loadRoute()
  },

  setMode(e) {
    const mode = e.currentTarget.dataset.mode
    if (mode === this.data.mode) return
    this.setData({ mode: mode })
    this.loadRoute()
  },

  loadRoute() {
    const d = this.data
    if (!d.houseLat || !d.workLat) return util.toast('缺少坐标信息')
    this.setData({ loading: true })
    util.callCloud('commuteMatch', {
      action: 'route',
      origin: d.houseLng + ',' + d.houseLat,
      destination: d.workLng + ',' + d.workLat,
      mode: d.mode
    }, { showError: false })
      .then((res) => {
        if (!res || res.code !== 0) throw new Error((res && res.error) || '路线获取失败')
        const data = res.data || {}
        this.setData({
          loading: false,
          polyline: [{
            points: data.points || [],
            color: '#0E3B2E',
            width: 6,
            arrowLine: true,
            borderColor: '#ffffff',
            borderWidth: 1
          }],
          markers: [
            { id: 1, latitude: d.workLat, longitude: d.workLng, width: 30, height: 36, callout: { content: '工作地点 · ' + d.workName, color: '#ffffff', fontSize: 12, borderRadius: 8, bgColor: '#2E7D5B', padding: 6, display: 'ALWAYS' } },
            { id: 2, latitude: d.houseLat, longitude: d.houseLng, width: 30, height: 36, callout: { content: '房源 · ' + d.houseTitle, color: '#ffffff', fontSize: 12, borderRadius: 8, bgColor: '#0E3B2E', padding: 6, display: 'ALWAYS' } }
          ],
          includePoints: [
            { latitude: d.workLat, longitude: d.workLng },
            { latitude: d.houseLat, longitude: d.houseLng }
          ],
          durationMin: Math.round(Number(data.duration || 0) / 60),
          distanceKm: (Number(data.distance || 0) / 1000).toFixed(1),
          estimated: !!data.estimated
        })
      })
      .catch((e) => {
        this.setData({ loading: false })
        util.toast((e && e.message) || '路线获取失败')
      })
  },

  goDetail() {
    if (this.data.houseId) wx.navigateTo({ url: '/pages/detail/detail?id=' + this.data.houseId })
  },

  goBack() { wx.navigateBack() }
})
