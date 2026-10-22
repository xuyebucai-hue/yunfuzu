// cloudfunctions/userAuth/index.js
// 服务端账号鉴权：注册 / 登录 / 微信一键登录
const cloud = require('wx-server-sdk')
const crypto = require('crypto')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const users = db.collection('users')

const HASH_PREFIX = 'sha256'

function genSalt() {
  return crypto.randomBytes(8).toString('hex')
}

function hashPassword(password, salt) {
  const h = crypto.createHash('sha256').update(salt + '::' + password).digest('hex')
  return HASH_PREFIX + '$' + salt + '$' + h
}

function verifyPassword(password, stored) {
  if (!stored) return { ok: false, legacy: false }
  if (stored.indexOf(HASH_PREFIX + '$') === 0) {
    const parts = stored.split('$')
    const salt = parts[1]
    const expect = parts[2]
    const actual = crypto.createHash('sha256').update(salt + '::' + password).digest('hex')
    return { ok: actual === expect, legacy: false }
  }
  const ok = stored === password
  return { ok: ok, legacy: ok }
}

function validateAccount(account) {
  if (!account) return '请填写账号'
  if (account.length < 3 || account.length > 20) return '账号长度需为 3-20 位'
  if (!/^[A-Za-z0-9_@.\-]+$/.test(account)) return '账号仅支持字母、数字及 _ @ . -'
  return ''
}
function validatePassword(password) {
  if (!password) return '请填写密码'
  if (password.length < 6) return '密码至少 6 位'
  if (password.length > 64) return '密码过长'
  return ''
}

function validateIdCard(idCard) {
  if (!idCard) return ''
  if (!/^\d{17}[\dXx]$/.test(idCard)) return '身份证格式不正确'
  const weight = [7, 9, 10, 5, 8, 4, 2, 1, 6, 3, 7, 9, 10, 5, 8, 4, 2]
  const codes = '10X98765432'
  let sum = 0
  for (let i = 0; i < 17; i++) sum += Number(idCard[i]) * weight[i]
  if (codes[sum % 11] !== idCard[17].toUpperCase()) return '身份证号校验失败，请检查'
  const y = Number(idCard.slice(6, 10))
  const m = Number(idCard.slice(10, 12))
  const d = Number(idCard.slice(12, 14))
  const dt = new Date(y, m - 1, d)
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) {
    return '身份证出生日期不正确'
  }
  return ''
}

// 账号是否已被占用（注册页实时提示用）
async function checkAccount(event) {
  const account = String(event.account || '').trim()
  const err = validateAccount(account)
  if (err) return { code: 400, msg: err }
  const exist = await users.where({ account: account }).limit(1).get()
  return { code: 0, exists: (exist.data || []).length > 0 }
}

async function register(event) {
  const account = String(event.account || '').trim()
  const password = String(event.password || '').trim()
  const name = String(event.name || '').trim()
  const role = ['tenant', 'landlord'].indexOf(event.role) > -1 ? event.role : 'tenant'
  const phone = String(event.phone || '').trim()
  const realName = String(event.realName || '').trim()
  const idCard = String(event.idCard || '').trim()
  const avatarUrl = String(event.avatarUrl || '').trim()

  let err = validateAccount(account)
  if (!err) err = validatePassword(password)
  if (!err && !name) err = '请填写昵称'
  if (!err && name.length > 20) err = '昵称最多 20 个字符'
  if (!err && phone && !/^1[3-9]\d{9}$/.test(phone)) err = '手机号格式不正确'
  if (!err && realName && realName.length > 20) err = '姓名过长'
  if (!err) err = validateIdCard(idCard)
  if (!err && avatarUrl && avatarUrl.length > 500) err = '头像地址不合法'
  if (err) return { code: 400, msg: err }

  const exist = await users.where({ account: account }).limit(1).get()
  if (exist.data && exist.data.length > 0) {
    return { code: 409, msg: '该账号已被注册' }
  }
  if (phone) {
    const phoneExist = await users.where({ phone: phone }).limit(1).get()
    if ((phoneExist.data || []).length > 0) {
      return { code: 409, msg: '该手机号已被注册' }
    }
  }

  const salt = genSalt()
  await users.add({
    data: {
      account: account,
      openid: cloud.getWXContext().OPENID,
      password: hashPassword(password, salt),
      name: name,
      role: role,
      phone: phone,
      realName: realName,
      idCard: idCard,
      avatarUrl: avatarUrl,
      createTime: db.serverDate(),
      updateTime: db.serverDate()
    }
  })
  return {
    code: 0,
    msg: '注册成功',
    data: {
      account: account,
      role: role,
      userInfo: {
        nickName: name,
        avatarUrl: avatarUrl || '/images/avatar.png'
      }
    }
  }
}

async function login(event) {
  const account = String(event.account || '').trim()
  const password = String(event.password || '').trim()
  if (!account || !password) return { code: 400, msg: '请填写账号和密码' }

  const res = await users.where({ account: account }).limit(1).get()
  const list = res.data || []
  if (list.length === 0) return { code: 404, msg: '账号不存在，请先注册' }

  const user = list[0]
  const check = verifyPassword(password, user.password)
  if (!check.ok) return { code: 401, msg: '账号或密码错误' }

  // 历史明文密码：登录成功后自动升级为哈希存储
  if (check.legacy) {
    const salt = genSalt()
    await users.doc(user._id).update({
      data: { password: hashPassword(password, salt), updateTime: db.serverDate() }
    })
  }

  // 绑定 openid，便于服务端校验归属与角色
  const openid = cloud.getWXContext().OPENID
  if (openid && user.openid !== openid) {
    try { await users.doc(user._id).update({ data: { openid: openid, updateTime: db.serverDate() } }) } catch (e) {}
  }

  return {
    code: 0,
    msg: '登录成功',
    data: {
      account: user.account,
      role: user.role || 'tenant',
      userInfo: {
        nickName: user.name || user.nickName || user.account,
        avatarUrl: user.avatarUrl || '/images/avatar.png'
      }
    }
  }
}

async function wxlogin(event) {
  const openid = cloud.getWXContext().OPENID
  if (!openid) return { code: 400, msg: '获取微信身份失败' }

  const exist = await users.where({ openid: openid }).limit(1).get()
  let user = (exist.data || [])[0]

  if (!user) {
    const nickName = String(event.nickName || '微信用户').trim()
    const avatarUrl = String(event.avatarUrl || '/images/avatar.png')
    const addRes = await users.add({
      data: {
        openid: openid,
        account: 'wx_' + openid.slice(-8),
        name: nickName,
        role: 'tenant',
        avatarUrl: avatarUrl,
        createTime: db.serverDate()
      }
    })
    user = { account: 'wx_' + openid.slice(-8), role: 'tenant', name: nickName, avatarUrl: avatarUrl, _id: addRes._id }
  }

  return {
    code: 0,
    msg: '登录成功',
    data: {
      account: user.account,
      role: user.role || 'tenant',
      userInfo: {
        nickName: user.name || user.nickName || '微信用户',
        avatarUrl: user.avatarUrl || '/images/avatar.png'
      }
    }
  }
}

// 管理后台统计：仅管理员可调用
async function stats(event) {
  const account = String(event.account || '').trim()
  const openid = cloud.getWXContext().OPENID
  let me = null
  if (account) {
    const r = await users.where({ account: account }).limit(1).get()
    me = (r.data || [])[0] || null
  }
  if (!me && openid) {
    const r2 = await users.where({ openid: openid }).limit(1).get()
    me = (r2.data || [])[0] || null
  }
  if (!me || me.role !== 'admin') return { code: 403, msg: '无权访问管理后台' }

  const [houseCount, userCount, orderCount] = await Promise.all([
    db.collection('houses').count().catch(() => ({ total: 0 })),
    users.count().catch(() => ({ total: 0 })),
    db.collection('orders').count().catch(() => ({ total: 0 }))
  ])
  return {
    code: 0,
    data: {
      houses: houseCount.total || 0,
      users: userCount.total || 0,
      orders: orderCount.total || 0
    }
  }
}

exports.main = async (event) => {
  const action = event && event.action
  try {
    if (action === 'register') return await register(event)
    if (action === 'checkAccount') return await checkAccount(event)
    if (action === 'login') return await login(event)
    if (action === 'wxlogin') return await wxlogin(event)
    if (action === 'stats') return await stats(event)
    return { code: 400, msg: '未知请求' }
  } catch (e) {
    console.error('[userAuth] 异常', e)
    return { code: 500, msg: '服务器繁忙，请稍后重试' }
  }
}
