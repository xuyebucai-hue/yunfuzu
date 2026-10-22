import { mockHouses, haversine } from './mock'

// 真实后端就绪后填这里（例如你的云开发 HTTP API / 自建服务）
const API_BASE = ''

const SPEED = { walking: 5, transit: 16, driving: 22 }

export function fetchHouses(params = {}) {
  if (API_BASE) {
    return uni.request({ url: API_BASE + '/houses', data: params }).then((r) => r.data)
  }
  let list = mockHouses.slice()
  if (params.keyword) list = list.filter((h) => h.title.indexOf(params.keyword) > -1)
  if (params.maxPrice) list = list.filter((h) => h.price <= params.maxPrice)
  return Promise.resolve({ code: 0, data: list })
}

export function fetchCommute(params) {
  const { workLat, workLng, mode = 'transit', maxMinutes = 0, sortBy = 'commute' } = params
  if (API_BASE) {
    return uni.request({ url: API_BASE + '/commute', data: params }).then((r) => r.data)
  }
  // 本地 mock：直线距离 + 速度估算
  const speed = SPEED[mode] || SPEED.transit
  const results = mockHouses.map((h) => {
    const km = haversine(workLat, workLng, h.lat, h.lng)
    const minutes = Math.max(1, Math.round(km / speed * 60))
    const commuteScore = Math.max(0, 1 - minutes / Math.max(maxMinutes || 60, 1))
    const valueScore = Math.max(0, 1 - h.price / 5000)
    const subwayScore = h.tags.some((t) => t.indexOf('地铁') > -1) ? 1 : 0
    const score = 0.6 * commuteScore + 0.25 * valueScore + 0.15 * subwayScore
    return {
      ...h,
      durationMin: minutes,
      distanceKm: km.toFixed(1),
      score,
      scoreText: Math.round(Math.max(0, Math.min(1, score)) * 100) + '%'
    }
  }).filter((h) => !maxMinutes || h.durationMin <= maxMinutes)

  if (sortBy === 'value') results.sort((a, b) => a.price - b.price)
  else if (sortBy === 'balanced') results.sort((a, b) => b.score - a.score)
  else results.sort((a, b) => a.durationMin - b.durationMin)

  return Promise.resolve({ code: 0, data: results, usingAmap: false })
}

export function findHouse(id) {
  return Promise.resolve({ code: 0, data: mockHouses.find((h) => h.id === id) || null })
}