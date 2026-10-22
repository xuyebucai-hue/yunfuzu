// cloudfunctions/orderOps/index.js
// 看房预约统一入口：创建 / 列表 / 接受拒绝，并在同一链路内写入双方站内消息
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command
const orders = db.collection('orders')
const messages = db.collection('messages')
const houses = db.collection('houses')
const users = db.collection('users')

// 集合不存在时自动创建，避免首次使用报「collection not exists」
async function ensureCollection(name) {
  try {
    await db.collection(name).limit(1).get()
    return true
  } catch (e) {
    try {
      if (typeof db.createCollection === 'function') {
        await db.createCollection(name)
        return true
      }
    } catch (e2) {
      console.warn('[orderOps] 创建集合失败', name, e2 && e2.message)
    }
    return false
  }
}

async function findUser(account, openid) {
  if (account) {
    const r = await users.where({ account: account }).limit(1).get()
    if ((r.data || []).length) return r.data[0]
  }
  if (openid) {
    const r2 = await users.where({ openid: openid }).limit(1).get()
    if ((r2.data || []).length) return r2.data[0]
  }
  return null
}

async function isAdmin(account, openid) {
  const u = await findUser(account, openid)
  return !!(u && u.role === 'admin')
}

// 消息写入失败不影响预约主流程，仅记录日志
async function pushMessage(data) {
  try {
    await ensureCollection('messages')
    await messages.add({
      data: Object.assign({
        type: 'system',
        title: '通知',
        content: '',
        orderId: '',
        fromAccount: '',
        fromOpenid: '',
        read: false,
        createTime: db.serverDate()
      }, data)
    })
    return true
  } catch (e) {
    console.warn('[orderOps] 消息写入失败', e && e.message)
    return false
  }
}

function timeText(order) {
  return [order.bookDate || '', order.bookTime || ''].join(' ').trim()
}

async function create(event, openid) {
  const account = String(event.account || '').trim()
  if (!account) return { code: 401, msg: '请先登录后再预约' }

  const houseId = String(event.houseId || '').trim()
  const bookDate = String(event.bookDate || '').trim()
  const bookTime = String(event.bookTime || '').trim()
  const remark = String(event.remark || '').trim().slice(0, 200)
  if (!houseId) return { code: 400, msg: '缺少房源信息' }
  if (!bookDate || !bookTime) return { code: 400, msg: '请选择看房日期和时间' }

  await ensureCollection('orders')

  let house
  try {
    house = (await houses.doc(houseId).get()).data
  } catch (e) {
    return { code: 404, msg: '房源不存在或已删除' }
  }
  if (house.isShow === false) return { code: 410, msg: '该房源已下架' }

  // 同一租客、同一房源、同一时间只保留一条待确认预约
  const dup = await orders.where({
    tenantAccount: account,
    houseId: houseId,
    bookDate: bookDate,
    bookTime: bookTime,
    status: 'pending'
  }).limit(1).get()
  if ((dup.data || []).length) {
    return { code: 0, id: dup.data[0]._id, duplicated: true, msg: '你已提交过该时段的预约' }
  }

  const me = await findUser(account, openid)
  const tenantNickname = (me && (me.name || me.nickName)) || account
  const tenantPhone = (me && me.phone) || ''
  const landlordAccount = String(house.ownerAccount || house.owner || '').trim()
  const landlordName = String(house.ownerName || '房东')

  const doc = {
    tenantAccount: account,
    tenantOpenid: openid || '',
    tenantNickname: tenantNickname,
    tenantPhone: tenantPhone,
    landlordAccount: landlordAccount,
    landlordName: landlordName,
    houseId: houseId,
    houseTitle: String(house.title || '房源'),
    houseImage: house.image || (house.images && house.images[0]) || '',
    bookDate: bookDate,
    bookTime: bookTime,
    remark: remark,
    status: 'pending',
    createTime: db.serverDate()
  }

  const res = await orders.add({ data: doc })
  const orderId = res._id
  const when = bookDate + ' ' + bookTime
  const houseTitle = doc.houseTitle

  let notified = 0
  if (landlordAccount) {
    const extra = remark ? ('，备注：' + remark) : ''
    const ok = await pushMessage({
      toAccount: landlordAccount,
      fromAccount: account,
      fromOpenid: openid || '',
      type: 'order_new',
      title: '收到新的看房预约',
      content: tenantNickname + ' 预约 ' + houseTitle + ' · ' + when + extra,
      orderId: orderId
    })
    if (ok) notified += 1
  } else {
    // 历史房源没有绑定房东账号：通知管理员，避免预约无人处理
    const admins = await users.where({ role: 'admin' }).limit(5).get()
    for (const admin of (admins.data || [])) {
      await pushMessage({
        toAccount: admin.account,
        fromAccount: account,
        fromOpenid: openid || '',
        type: 'order_new',
        title: '房源收到预约（未绑定房东）',
        content: tenantNickname + ' 预约 ' + houseTitle + ' · ' + when,
        orderId: orderId
      })
      notified += 1
    }
  }

  // 租客侧的提交回执，便于在消息中心追踪状态
  await pushMessage({
    toAccount: account,
    fromAccount: account,
    type: 'order_submitted',
    title: '预约已提交',
    content: houseTitle + ' · ' + when + '，等待房东确认',
    orderId: orderId
  })

  return {
    code: 0,
    id: orderId,
    landlordAccount: landlordAccount,
    landlordName: landlordName,
    notified: notified,
    msg: '预约已提交'
  }
}

async function list(event, openid) {
  const account = String(event.account || '').trim()
  if (!account) return { code: 0, data: [] }
  await ensureCollection('orders')

  const role = ['tenant', 'landlord', 'admin'].indexOf(event.role) > -1 ? event.role : 'tenant'
  const limit = Math.min(Math.max(parseInt(event.limit, 10) || 50, 1), 100)
  const skip = Math.max(parseInt(event.skip, 10) || 0, 0)

  let where
  if (role === 'landlord') {
    // 兼容历史订单：房东账号未写入订单时，按名下房源反查
    where = { landlordAccount: account }
    try {
      const own = await houses.where(_.or([
        { ownerAccount: account },
        { ownerOpenid: openid || '__none__' }
      ])).limit(100).get()
      const ids = (own.data || []).map((h) => h._id)
      if (ids.length) {
        where = _.or([{ landlordAccount: account }, { houseId: _.in(ids) }])
      }
    } catch (e) {
      console.warn('[orderOps] 反查名下房源失败', e && e.message)
    }
  } else if (role === 'admin' && (await isAdmin(account, openid))) {
    where = { _id: _.exists(true) }
  } else {
    where = { tenantAccount: account }
  }

  const res = await orders.where(where).orderBy('createTime', 'desc').skip(skip).limit(limit).get()
  return { code: 0, data: res.data || [] }
}

async function update(event, openid) {
  const account = String(event.account || '').trim()
  const id = String(event.id || '').trim()
  const status = String(event.status || '').trim()
  if (!account) return { code: 401, msg: '请先登录' }
  if (!id) return { code: 400, msg: '缺少预约 ID' }
  if (['accepted', 'rejected'].indexOf(status) === -1) return { code: 400, msg: '状态不合法' }

  await ensureCollection('orders')

  let order
  try {
    order = (await orders.doc(id).get()).data
  } catch (e) {
    return { code: 404, msg: '预约不存在' }
  }

  // 归属校验：订单里的房东账号、房源归属、管理员，三者满足其一即可
  let allowed = order.landlordAccount === account
  if (!allowed && openid && order.landlordOpenid === openid) allowed = true
  if (!allowed && order.houseId) {
    try {
      const house = (await houses.doc(order.houseId).get()).data
      if (house && (house.ownerAccount === account || (openid && house.ownerOpenid === openid))) {
        allowed = true
      }
    } catch (e) {
      console.warn('[orderOps] 校验房源归属失败', e && e.message)
    }
  }
  if (!allowed) allowed = await isAdmin(account, openid)
  if (!allowed) {
    return { code: 403, msg: '无权处理该预约，请确认使用发布该房源的账号登录' }
  }
  if (order.status !== 'pending') {
    return { code: 409, msg: '该预约已处理，无需重复操作' }
  }

  const patch = {
    status: status,
    handleAccount: account,
    handleTime: db.serverDate()
  }
  // 历史订单没有房东账号时顺手补全，后续查询和通知都会更稳定
  if (!order.landlordAccount || order.landlordAccount === '未知房东') {
    patch.landlordAccount = account
  }
  await orders.doc(id).update({ data: patch })

  const accepted = status === 'accepted'
  await pushMessage({
    toAccount: order.tenantAccount,
    fromAccount: account,
    type: accepted ? 'order_accepted' : 'order_rejected',
    title: accepted ? '预约已接受' : '预约未通过',
    content: (order.houseTitle || '房源') + ' · ' + timeText(order) +
      (accepted ? '，房东已确认，请按时看房' : '，房东暂时无法接待，可换个时间再约'),
    orderId: id
  })

  return { code: 0, status: status }
}

async function unreadCount(event) {
  const account = String(event.account || '').trim()
  if (!account) return { code: 0, count: 0 }
  await ensureCollection('messages')
  const res = await messages.where({ toAccount: account, read: false }).count()
  return { code: 0, count: res.total || 0 }
}

exports.main = async (event) => {
  const openid = cloud.getWXContext().OPENID
  const action = event && event.action
  try {
    if (action === 'create') return await create(event, openid)
    if (action === 'list') return await list(event, openid)
    if (action === 'update') return await update(event, openid)
    if (action === 'unreadCount') return await unreadCount(event)
    return { code: 400, msg: '未知操作' }
  } catch (e) {
    console.error('[orderOps]', e)
    return { code: 500, msg: '服务器繁忙，请稍后重试' }
  }
}
