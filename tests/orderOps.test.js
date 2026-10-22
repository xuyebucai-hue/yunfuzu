const assert = require('assert')
const Module = require('module')
const path = require('path')

const store = { orders: [], messages: [], houses: [], users: [] }
let seq = 0

function match(doc, q) {
  if (!q) return true
  if (q.__or) return q.__or.some((sub) => match(doc, sub))
  return Object.keys(q).every((key) => {
    const v = q[key]
    if (v && v.__in) return v.__in.indexOf(doc[key]) > -1
    if (v && v.__exists) return doc[key] !== undefined
    return doc[key] === v
  })
}

function collection(name) {
  const state = { q: null, skip: 0, limit: 100, order: null }
  const api = {
    where(q) { state.q = q; return api },
    orderBy(field, dir) { state.order = { field, dir }; return api },
    skip(n) { state.skip = n; return api },
    limit(n) { state.limit = n; return api },
    async get() {
      let list = store[name].filter((d) => match(d, state.q))
      if (state.order) {
        const { field, dir } = state.order
        list = list.slice().sort((a, b) => {
          const av = a[field] instanceof Date ? a[field].getTime() : a[field]
          const bv = b[field] instanceof Date ? b[field].getTime() : b[field]
          return (av > bv ? 1 : -1) * (dir === 'desc' ? -1 : 1)
        })
      }
      return { data: list.slice(state.skip, state.skip + state.limit).map((d) => Object.assign({}, d)) }
    },
    async count() {
      return { total: store[name].filter((d) => match(d, state.q)).length }
    },
    async add({ data }) {
      const _id = name + '_' + (++seq)
      store[name].push(Object.assign({ _id }, data))
      return { _id }
    },
    async update({ data }) {
      store[name].forEach((d) => { if (match(d, state.q)) Object.assign(d, data) })
      return { stats: { updated: 1 } }
    },
    doc(id) {
      return {
        async get() {
          const d = store[name].find((x) => x._id === id)
          if (!d) throw new Error('not found')
          return { data: Object.assign({}, d) }
        },
        async update({ data }) {
          const d = store[name].find((x) => x._id === id)
          if (!d) throw new Error('not found')
          Object.assign(d, data)
          return { stats: { updated: 1 } }
        }
      }
    }
  }
  return api
}

const fakeSdk = {
  init() {},
  DYNAMIC_CURRENT_ENV: 'test',
  getWXContext: () => ({ OPENID: 'openid_test' }),
  database: () => ({
    collection,
    serverDate: () => new Date(),
    createCollection: async () => ({}),
    command: {
      or: (arr) => ({ __or: arr }),
      in: (arr) => ({ __in: arr }),
      exists: () => ({ __exists: true })
    }
  })
}

const originalLoad = Module._load
Module._load = function (request) {
  if (request === 'wx-server-sdk') return fakeSdk
  return originalLoad.apply(this, arguments)
}

const ops = require(path.join(__dirname, '..', 'cloudfunctions', 'orderOps', 'index.js'))

function test(name, fn) {
  try {
    fn()
    console.log('  ✓ ' + name)
  } catch (e) {
    console.error('  ✗ ' + name)
    throw e
  }
}

;(async () => {
  store.users.push({ _id: 'u1', account: 'tenant1', name: '小王', phone: '13800000000', role: 'tenant' })
  store.users.push({ _id: 'u2', account: 'landlord1', name: '李房东', role: 'landlord' })
  store.users.push({ _id: 'u3', account: 'stranger', name: '路人', role: 'tenant' })
  store.houses.push({ _id: 'h1', title: '高碑店精装一居', ownerAccount: 'landlord1', ownerName: '李房东', isShow: true })
  store.houses.push({ _id: 'h2', title: '别人家的房子', ownerAccount: 'landlord2', isShow: true })

  const created = await ops.main({
    action: 'create',
    account: 'tenant1',
    houseId: 'h1',
    bookDate: '2026-10-25',
    bookTime: '14:00',
    remark: '想看看采光'
  })

  test('创建预约并补全房东账号', () => {
    assert.strictEqual(created.code, 0)
    assert.ok(created.id)
    assert.strictEqual(created.landlordAccount, 'landlord1')
    assert.strictEqual(created.notified, 1)
  })

  test('房东收到预约通知，租客收到回执', () => {
    const landlordMsg = store.messages.filter((m) => m.toAccount === 'landlord1')
    const tenantMsg = store.messages.filter((m) => m.toAccount === 'tenant1')
    assert.strictEqual(landlordMsg.length, 1)
    assert.strictEqual(landlordMsg[0].type, 'order_new')
    assert.ok(landlordMsg[0].content.indexOf('小王') > -1)
    assert.ok(landlordMsg[0].content.indexOf('想看看采光') > -1)
    assert.strictEqual(tenantMsg.length, 1)
    assert.strictEqual(tenantMsg[0].type, 'order_submitted')
    assert.strictEqual(landlordMsg[0].orderId, created.id)
  })

  const duplicate = await ops.main({
    action: 'create',
    account: 'tenant1',
    houseId: 'h1',
    bookDate: '2026-10-25',
    bookTime: '14:00'
  })

  test('同一时段重复预约被拦截', () => {
    assert.strictEqual(duplicate.code, 0)
    assert.strictEqual(duplicate.duplicated, true)
    assert.strictEqual(store.messages.length, 2)
  })

  const landlordList = await ops.main({ action: 'list', account: 'landlord1', role: 'landlord' })
  const tenantList = await ops.main({ action: 'list', account: 'tenant1', role: 'tenant' })

  test('房东与租客各自能查到预约', () => {
    assert.strictEqual(landlordList.code, 0)
    assert.strictEqual(tenantList.code, 0)
    assert.strictEqual(landlordList.data.length, 1)
    assert.strictEqual(tenantList.data.length, 1)
  })

  const strangerUpdate = await ops.main({
    action: 'update', account: 'stranger', id: created.id, status: 'accepted'
  })

  test('非房东不能处理预约', () => {
    assert.strictEqual(strangerUpdate.code, 403)
  })

  const accepted = await ops.main({
    action: 'update', account: 'landlord1', id: created.id, status: 'accepted'
  })

  test('房东接受后租客收到消息', () => {
    assert.strictEqual(accepted.code, 0)
    const titles = store.messages.filter((m) => m.toAccount === 'tenant1').map((m) => m.title)
    assert.ok(titles.indexOf('预约已接受') > -1)
    assert.strictEqual(store.orders.find((o) => o._id === created.id).status, 'accepted')
  })

  const repeated = await ops.main({
    action: 'update', account: 'landlord1', id: created.id, status: 'accepted'
  })

  test('重复处理返回 409', () => {
    assert.strictEqual(repeated.code, 409)
  })

  const otherHouse = await ops.main({
    action: 'create', account: 'tenant1', houseId: 'h2', bookDate: '2026-10-26', bookTime: '10:00'
  })
  const crossUpdate = await ops.main({
    action: 'update', account: 'landlord1', id: otherHouse.id, status: 'accepted'
  })

  test('不能处理别人房源的预约', () => {
    assert.strictEqual(crossUpdate.code, 403)
  })

  // 历史订单：缺少 landlordAccount，按房源归属补判
  store.orders.push({
    _id: 'legacy_1', tenantAccount: 'tenant1', houseId: 'h1', houseTitle: '高碑店精装一居',
    bookDate: '2026-10-27', bookTime: '09:00', status: 'pending'
  })
  const legacyUpdate = await ops.main({
    action: 'update', account: 'landlord1', id: 'legacy_1', status: 'accepted'
  })

  test('历史订单按房源归属可接受并补全房东', () => {
    assert.strictEqual(legacyUpdate.code, 0)
    assert.strictEqual(store.orders.find((o) => o._id === 'legacy_1').landlordAccount, 'landlord1')
  })

  console.log('  orderOps.test.js OK')
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
