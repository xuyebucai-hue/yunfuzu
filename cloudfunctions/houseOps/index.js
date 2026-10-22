// cloudfunctions/houseOps/index.js
// 房源写操作统一入口：服务端校验归属与角色，防止前端伪造
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command
const houses = db.collection('houses')
const users = db.collection('users')

function isValidPoint(lat, lng) {
  return typeof lat === 'number' && typeof lng === 'number' &&
    lat > -90 && lat < 90 && lng > -180 && lng < 180
}

function owns(doc, openid) {
  return !!doc && (doc.ownerOpenid === openid || doc._openid === openid)
}

async function isAdmin(openid) {
  if (!openid) return false
  const r = await users.where({ openid: openid, role: 'admin' }).limit(1).get()
  return (r.data || []).length > 0
}

function pick(event) {
  return {
    title: String(event.title || '').trim(),
    price: Number(event.price),
    tags: Array.isArray(event.tags) ? event.tags.slice(0, 5) : [],
    address_name: String(event.address_name || '').trim(),
    latitude: Number(event.latitude),
    longitude: Number(event.longitude),
    images: Array.isArray(event.images) ? event.images : []
  }
}

function validate(d) {
  if (!d.title) return '请填写房源标题'
  if (!(d.price > 0 && d.price < 1000000)) return '租金金额不合理'
  if (!d.address_name) return '请选择房源位置'
  if (!d.images.length) return '请至少上传 1 张照片'
  return ''
}

async function create(openid, event) {
  const d = pick(event)
  const err = validate(d)
  if (err) return { code: 400, msg: err }

  const account = String(event.account || '')
  let phone = String(event.phone || '').trim()
  if (!phone && account) {
    try {
      const u = await users.where({ account: account }).limit(1).get()
      phone = String(((u.data || [])[0] || {}).phone || '')
    } catch (e) {}
  }

  const data = {
    title: d.title,
    price: d.price,
    tags: d.tags,
    address_name: d.address_name,
    latitude: d.latitude,
    longitude: d.longitude,
    location: isValidPoint(d.latitude, d.longitude) ? db.Geo.Point(d.longitude, d.latitude) : null,
    image: d.images[0],
    images: d.images,
    ownerAccount: account,
    ownerName: String(event.ownerName || '房东'),
    phone: phone,
    ownerOpenid: openid,
    isShow: true,
    status: 'available',
    viewCount: 0,
    createTime: db.serverDate(),
    updateTime: db.serverDate()
  }
  const res = await houses.add({ data })
  return { code: 0, id: res._id }
}

async function update(openid, event) {
  const id = event.id
  if (!id) return { code: 400, msg: '缺少房源 ID' }
  let doc
  try { doc = (await houses.doc(id).get()).data } catch (e) { return { code: 404, msg: '房源不存在' } }
  if (!owns(doc, openid) && !(await isAdmin(openid))) return { code: 403, msg: '无权修改此房源' }

  const d = pick(event)
  const err = validate(d)
  if (err) return { code: 400, msg: err }

  const data = {
    title: d.title,
    price: d.price,
    tags: d.tags,
    address_name: d.address_name,
    latitude: d.latitude,
    longitude: d.longitude,
    image: d.images[0],
    images: d.images,
    updateTime: db.serverDate()
  }
  if (isValidPoint(d.latitude, d.longitude)) data.location = db.Geo.Point(d.longitude, d.latitude)
  if (!doc.phone && event.account) {
    try {
      const u = await users.where({ account: String(event.account) }).limit(1).get()
      const phone = String(((u.data || [])[0] || {}).phone || '')
      if (phone) data.phone = phone
    } catch (e) {}
  }
  await houses.doc(id).update({ data })
  return { code: 0 }
}

async function remove(openid, event) {
  const id = event.id
  if (!id) return { code: 400, msg: '缺少房源 ID' }
  let doc
  try { doc = (await houses.doc(id).get()).data } catch (e) { return { code: 404, msg: '房源不存在' } }
  if (!owns(doc, openid) && !(await isAdmin(openid))) return { code: 403, msg: '无权删除此房源' }
  await houses.doc(id).remove()
  return { code: 0 }
}

async function toggle(openid, event) {
  const id = event.id
  if (!id) return { code: 400, msg: '缺少房源 ID' }
  let doc
  try { doc = (await houses.doc(id).get()).data } catch (e) { return { code: 404, msg: '房源不存在' } }
  if (!owns(doc, openid) && !(await isAdmin(openid))) return { code: 403, msg: '无权操作此房源' }
  const next = (typeof event.isShow === 'boolean') ? event.isShow : !doc.isShow
  await houses.doc(id).update({ data: { isShow: next, updateTime: db.serverDate() } })
  return { code: 0, isShow: next }
}

async function listMine(openid, event) {
  const limit = Math.min(Math.max(parseInt(event.limit, 10) || 50, 1), 100)
  const skip = Math.max(parseInt(event.skip, 10) || 0, 0)
  const q = _.or([{ ownerOpenid: openid }, { _openid: openid }])
  const res = await houses.where(q).orderBy('createTime', 'desc').skip(skip).limit(limit).get()
  return { code: 0, data: res.data || [] }
}

exports.main = async (event) => {
  const openid = cloud.getWXContext().OPENID
  const action = event && event.action
  try {
    if (!openid) return { code: 401, msg: '未获取到用户身份' }
    if (action === 'create') return await create(openid, event)
    if (action === 'update') return await update(openid, event)
    if (action === 'remove') return await remove(openid, event)
    if (action === 'toggle') return await toggle(openid, event)
    if (action === 'listMine') return await listMine(openid, event)
    return { code: 400, msg: '未知操作' }
  } catch (e) {
    console.error('[houseOps]', e)
    return { code: 500, msg: '服务器繁忙，请稍后重试' }
  }
}
