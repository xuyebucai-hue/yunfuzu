// cloudfunctions/getNearHouses/index.js
// 附近房源：按经纬度做球面距离检索（geoNear）
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

function haversine(lat1, lng1, lat2, lng2) {
  const R = 6371000
  const rad = (d) => d * Math.PI / 180
  const dLat = rad(lat2 - lat1)
  const dLng = rad(lng2 - lng1)
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(a))
}

// 兜底：没有地理索引或老数据缺少 location 字段时，按经纬度字段本地计算距离
async function localNear(longitude, latitude, maxDistance) {
  const res = await db.collection('houses').where({ isShow: true }).limit(1000).get()
  return (res.data || [])
    .filter((h) => {
      const lat = Number(h.latitude)
      const lng = Number(h.longitude)
      return isFinite(lat) && isFinite(lng) && lat !== 0 && lng !== 0
    })
    .map((h) => Object.assign({}, h, {
      distance: Math.round(haversine(latitude, longitude, Number(h.latitude), Number(h.longitude)))
    }))
    .filter((h) => h.distance <= maxDistance)
    .sort((a, b) => a.distance - b.distance)
    .slice(0, 100)
}

exports.main = async (event) => {
  const longitude = Number(event.longitude)
  const latitude = Number(event.latitude)
  const maxDistance = Math.min(Math.max(parseInt(event.maxDistance, 10) || 10000, 100), 50000)
  if (!longitude || !latitude) return { code: 400, msg: '缺少定位坐标' }

  try {
    const result = await db.collection('houses').aggregate()
      .geoNear({
        distanceField: 'distance',
        spherical: true,
        near: db.Geo.Point(longitude, latitude),
        query: { isShow: true },
        maxDistance: maxDistance
      })
      .limit(100)
      .end()
    const list = result.list || []
    if (list.length) return { code: 0, data: list }
    return { code: 0, data: await localNear(longitude, latitude, maxDistance) }
  } catch (err) {
    console.warn('[getNearHouses] geoNear 不可用，改用本地距离计算', err && err.message)
  }

  try {
    return { code: 0, data: await localNear(longitude, latitude, maxDistance) }
  } catch (err2) {
    console.error('[getNearHouses]', err2)
    return { code: 500, msg: '附近房源查询失败' }
  }
}
