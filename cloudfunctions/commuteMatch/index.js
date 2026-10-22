// cloudfunctions/commuteMatch/index.js
// 通勤匹配：按工作地点 + 出行方式 + 可接受时长，筛选并排序房源
const cloud = require('wx-server-sdk')
const https = require('https')
const CONFIG = require('./config')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

const SPEED = { walking: 5, transit: 16, driving: 22 }

function hasKey() {
  return !!(CONFIG.AMAP_KEY && CONFIG.AMAP_KEY.indexOf('你的') < 0)
}

function haversine(lat1, lng1, lat2, lng2) {
  const R = 6371, rad = (d) => d * Math.PI / 180
  const dLat = rad(lat2 - lat1), dLng = rad(lng2 - lng1)
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(a))
}

function httpsGet(url) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, (res) => {
      let b = ''
      res.on('data', (c) => b += c)
      res.on('end', () => { try { resolve(JSON.parse(b)) } catch (e) { reject(new Error('bad json')) } })
    })
    req.on('error', reject)
    req.setTimeout(15000, () => { req.destroy(); reject(new Error('timeout')) })
  })
}

function chunk(arr, size) {
  const out = []
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size))
  return out
}

async function batchDistance(work, list, type) {
  const origins = list.map((h) => h.longitude + ',' + h.latitude).join('|')
  const url = CONFIG.AMAP_BASE + '/v3/distance?origins=' + encodeURIComponent(origins) +
    '&destination=' + work.lng + ',' + work.lat + '&type=' + type + '&key=' + CONFIG.AMAP_KEY
  const r = await httpsGet(url)
  if (!r || String(r.status) !== '1' || !Array.isArray(r.results)) return null
  return r.results.map((it) => ({ distance: Number(it.distance), duration: Number(it.duration) }))
}

async function transitOne(work, h) {
  const url = CONFIG.AMAP_BASE + '/v3/direction/transit/integrated?origin=' + h.longitude + ',' + h.latitude +
    '&destination=' + work.lng + ',' + work.lat + '&city=' + encodeURIComponent(CONFIG.CITY) + '&key=' + CONFIG.AMAP_KEY
  const r = await httpsGet(url)
  const t = r && r.route && r.route.transits && r.route.transits[0]
  if (!t) return null
  return { distance: Number(t.distance), duration: Number(t.duration) }
}

async function poolMap(items, concurrency, fn) {
  const out = new Array(items.length)
  let idx = 0
  const workers = new Array(Math.min(concurrency, items.length)).fill(0).map(async () => {
    while (idx < items.length) {
      const i = idx++
      try { out[i] = await fn(items[i], i) } catch (e) { out[i] = null }
    }
  })
  await Promise.all(workers)
  return out
}

function estimate(work, h, mode) {
  const km = haversine(work.lat, work.lng, Number(h.latitude), Number(h.longitude))
  const speed = SPEED[mode] || SPEED.transit
  const minutes = Math.max(1, Math.round(km / speed * 60))
  return { distance: Math.round(km * 1000), duration: minutes * 60, estimated: true }
}

// 地址 -> 坐标
async function geo(event) {
  const address = String(event.address || '').trim()
  if (!address) return { code: 400, error: '请输入地点' }
  const url = CONFIG.AMAP_BASE + '/v3/geocode/geo?address=' + encodeURIComponent(address) +
    '&city=' + encodeURIComponent(CONFIG.CITY) + '&key=' + CONFIG.AMAP_KEY
  const r = await httpsGet(url)
  const g = r && r.geocodes && r.geocodes[0]
  if (!g || !g.location) return { code: 404, error: '没找到该地点' }
  const parts = String(g.location).split(',')
  return { code: 0, data: { name: g.formatted_address || address, lng: Number(parts[0]), lat: Number(parts[1]) } }
}

// 坐标 -> 地址
async function regeo(event) {
  const lng = Number(event.lng), lat = Number(event.lat)
  if (!lng || !lat) return { code: 400, error: '缺少坐标' }
  const url = CONFIG.AMAP_BASE + '/v3/geocode/regeo?location=' + lng + ',' + lat + '&key=' + CONFIG.AMAP_KEY
  const r = await httpsGet(url)
  const rp = r && r.regeocode
  const ac = (rp && rp.addressComponent) || {}
  const city = (ac.city && String(ac.city).length) ? ac.city : (ac.province || '')
  return { code: 0, data: { name: (rp && rp.formatted_address) || '', city: city, district: ac.district || '' } }
}

function parsePolyline(str, out) {
  if (!str) return
  const pts = String(str).split(';')
  for (let i = 0; i < pts.length; i++) {
    const xy = pts[i].split(',')
    if (xy.length === 2) {
      const lng = Number(xy[0]), lat = Number(xy[1])
      if (!isNaN(lng) && !isNaN(lat)) out.push({ longitude: lng, latitude: lat })
    }
  }
}

function fallbackRoute(origin, destination, mode) {
  const o = String(origin).split(',').map(Number)
  const d = String(destination).split(',').map(Number)
  const km = haversine(o[1], o[0], d[1], d[0])
  const speed = SPEED[mode] || SPEED.transit
  const minutes = Math.max(1, Math.round(km / speed * 60))
  return {
    points: [{ longitude: o[0], latitude: o[1] }, { longitude: d[0], latitude: d[1] }],
    distance: Math.round(km * 1000),
    duration: minutes * 60,
    estimated: true
  }
}

// 路线规划（含折线坐标）
async function route(event) {
  const origin = String(event.origin || '')
  const destination = String(event.destination || '')
  const mode = ['walking', 'transit', 'driving'].indexOf(event.mode) > -1 ? event.mode : 'transit'
  if (!origin || !destination) return { code: 400, error: '缺少起点或终点' }
  if (!hasKey()) return { code: 0, data: fallbackRoute(origin, destination, mode) }

  try {
    let url
    if (mode === 'walking') {
      url = CONFIG.AMAP_BASE + '/v3/direction/walking?origin=' + origin + '&destination=' + destination + '&key=' + CONFIG.AMAP_KEY
    } else if (mode === 'driving') {
      url = CONFIG.AMAP_BASE + '/v3/direction/driving?origin=' + origin + '&destination=' + destination + '&key=' + CONFIG.AMAP_KEY
    } else {
      url = CONFIG.AMAP_BASE + '/v3/direction/transit/integrated?origin=' + origin + '&destination=' + destination + '&city=' + encodeURIComponent(CONFIG.CITY) + '&key=' + CONFIG.AMAP_KEY
    }

    const r = await httpsGet(url)
    const pts = []
    let distance = 0, duration = 0

    if (mode === 'transit') {
      const t = r && r.route && r.route.transits && r.route.transits[0]
      if (!t) return { code: 0, data: fallbackRoute(origin, destination, mode) }
      distance = Number(t.distance) || 0
      duration = Number(t.duration) || 0
      ;(t.segments || []).forEach((seg) => {
        if (seg.walking) (seg.walking.steps || []).forEach((s) => parsePolyline(s.polyline, pts))
        if (seg.bus) (seg.bus.buslines || []).forEach((b) => parsePolyline(b.polyline, pts))
      })
    } else {
      const p = r && r.route && r.route.paths && r.route.paths[0]
      if (!p) return { code: 0, data: fallbackRoute(origin, destination, mode) }
      distance = Number(p.distance) || 0
      duration = Number(p.duration) || 0
      ;(p.steps || []).forEach((s) => parsePolyline(s.polyline, pts))
    }

    if (!pts.length) return { code: 0, data: fallbackRoute(origin, destination, mode) }
    return { code: 0, data: { points: pts, distance: distance, duration: duration, estimated: false } }
  } catch (e) {
    console.error('[commuteMatch route]', e)
    return { code: 0, data: fallbackRoute(origin, destination, mode) }
  }
}

exports.main = async (event) => {
  const action = event && event.action
  if (action === 'geo') return await geo(event)
  if (action === 'regeo') return await regeo(event)
  if (action === 'route') return await route(event)
  const work = { lat: Number(event.workLat), lng: Number(event.workLng) }
  const mode = ['walking', 'transit', 'driving'].indexOf(event.mode) > -1 ? event.mode : 'transit'
  const maxMinutes = Number(event.maxMinutes) || 0
  const sortBy = ['commute', 'value', 'balanced', 'subway'].indexOf(event.sortBy) > -1 ? event.sortBy : 'commute'
  const maxResults = Math.min(Math.max(Number(event.maxResults) || 20, 1), 30)

  if (!work.lat || !work.lng) return { code: 400, error: '缺少工作地点坐标' }

  try {
    const res = await db.collection('houses').where({ isShow: true }).limit(60).get()
    const houses = (res.data || []).filter((h) => h.latitude && h.longitude && !isNaN(Number(h.latitude)) && !isNaN(Number(h.longitude)))
    if (!houses.length) return { code: 0, data: [], usingAmap: false }

    const useApi = hasKey()
    let metrics = new Array(houses.length).fill(null)

    if (useApi) {
      if (mode === 'transit') {
        const subset = houses.slice(0, 15)
        const got = await poolMap(subset, 3, (h) => transitOne(work, h))
        metrics = houses.map((h, i) => (i < subset.length ? got[i] : null))
      } else {
        const type = mode === 'walking' ? 3 : 1
        for (const part of chunk(houses.map((h, i) => ({ h: h, i: i })), 50)) {
          const arr = await batchDistance(work, part.map((x) => x.h), type)
          if (arr) arr.forEach((m, k) => { if (part[k]) metrics[part[k].i] = m })
        }
      }
    }

    const results = []
    houses.forEach((h, i) => {
      let m = metrics[i]
      if (!m || !m.duration || m.duration <= 0) m = estimate(work, h, mode)
      const minutes = Math.round(m.duration / 60)
      if (maxMinutes > 0 && minutes > maxMinutes) return

      const price = Number(h.price) || 0
      const tags = Array.isArray(h.tags) ? h.tags : []
      const commuteScore = Math.max(0, 1 - minutes / Math.max(maxMinutes || 60, 1))
      const valueScore = Math.max(0, 1 - price / 5000)
      const subwayScore = tags.some((t) => String(t).indexOf('地铁') > -1) ? 1 : 0
      const score = 0.6 * commuteScore + 0.25 * valueScore + 0.15 * subwayScore

      results.push({
        id: h._id,
        title: h.title,
        price: price,
        address_name: h.address_name || '',
        image: h.image || '',
        tags: tags,
        latitude: Number(h.latitude),
        longitude: Number(h.longitude),
        durationMin: minutes,
        distanceKm: (m.distance / 1000).toFixed(1),
        subwayScore: subwayScore,
        score: score,
        scoreText: Math.round(Math.max(0, Math.min(1, score)) * 100) + '%'
      })
    })

    if (sortBy === 'value') results.sort((a, b) => a.price - b.price)
    else if (sortBy === 'subway') {
      results.sort((a, b) => {
        if (b.subwayScore !== a.subwayScore) return b.subwayScore - a.subwayScore
        return a.durationMin - b.durationMin
      })
    }
    else if (sortBy === 'balanced') results.sort((a, b) => b.score - a.score)
    else results.sort((a, b) => a.durationMin - b.durationMin)

    return { code: 0, data: results.slice(0, maxResults), usingAmap: useApi }
  } catch (e) {
    console.error('[commuteMatch]', e)
    return { code: 500, error: '通勤匹配失败：' + (e && e.message ? e.message : '未知错误') }
  }
}
