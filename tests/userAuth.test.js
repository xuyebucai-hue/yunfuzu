const assert = require('assert')
const Module = require('module')
const path = require('path')

const store = { users: [], houses: [], orders: [] }
let seq = 0

function match(doc, q) {
  return Object.keys(q || {}).every((key) => doc[key] === q[key])
}

function collection(name) {
  const state = { q: null, limit: 100 }
  const api = {
    where(q) { state.q = q; return api },
    limit(n) { state.limit = n; return api },
    async get() {
      const q = state.q
      state.q = null
      return { data: store[name].filter((d) => match(d, q)).slice(0, state.limit).map((d) => Object.assign({}, d)) }
    },
    async count() {
      const q = state.q
      state.q = null
      return { total: store[name].filter((d) => match(d, q)).length }
    },
    async add({ data }) {
      const _id = name + '_' + (++seq)
      store[name].push(Object.assign({ _id }, data))
      return { _id }
    },
    async update({ data }) {
      const q = state.q
      state.q = null
      store[name].forEach((d) => { if (match(d, q)) Object.assign(d, data) })
      return { stats: { updated: 1 } }
    },
    doc(id) {
      return {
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
    createCollection: async () => ({})
  })
}

const originalLoad = Module._load
Module._load = function (request) {
  if (request === 'wx-server-sdk') return fakeSdk
  return originalLoad.apply(this, arguments)
}

const auth = require(path.join(__dirname, '..', 'cloudfunctions', 'userAuth', 'index.js'))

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
  const valid = {
    action: 'register',
    account: 'tenant_a',
    password: 'abc12345',
    name: '小王',
    role: 'tenant',
    phone: '13800000001',
    idCard: '11010519491231002X'
  }
  const registered = await auth.main(valid)

  test('注册成功并返回可自动登录的数据', () => {
    assert.strictEqual(registered.code, 0)
    assert.strictEqual(registered.data.account, 'tenant_a')
    assert.strictEqual(registered.data.role, 'tenant')
    assert.strictEqual(registered.data.userInfo.nickName, '小王')
  })

  test('密码以 sha256 加盐哈希存储', () => {
    const user = store.users.find((u) => u.account === 'tenant_a')
    assert.ok(user.password.indexOf('sha256$') === 0)
    assert.ok(user.password.indexOf('abc12345') === -1)
  })

  const duplicate = await auth.main({ ...valid, account: 'tenant_a' })
  test('重复账号返回 409', () => {
    assert.strictEqual(duplicate.code, 409)
  })

  const samePhone = await auth.main({ ...valid, account: 'tenant_b' })
  test('重复手机号返回 409', () => {
    assert.strictEqual(samePhone.code, 409)
  })

  const exists = await auth.main({ action: 'checkAccount', account: 'tenant_a' })
  test('账号查重返回 exists', () => {
    assert.strictEqual(exists.code, 0)
    assert.strictEqual(exists.exists, true)
  })

  const badId = await auth.main({
    ...valid, account: 'tenant_c', phone: '13800000002', idCard: '110105194912310021'
  })
  test('身份证校验失败返回 400', () => {
    assert.strictEqual(badId.code, 400)
  })

  const login = await auth.main({ action: 'login', account: 'tenant_a', password: 'abc12345' })
  test('正确密码登录成功', () => {
    assert.strictEqual(login.code, 0)
    assert.strictEqual(login.data.account, 'tenant_a')
  })

  const wrong = await auth.main({ action: 'login', account: 'tenant_a', password: 'wrong-pass' })
  test('错误密码返回 401', () => {
    assert.strictEqual(wrong.code, 401)
  })

  const missing = await auth.main({ action: 'login', account: 'nobody', password: 'abc12345' })
  test('账号不存在返回 404', () => {
    assert.strictEqual(missing.code, 404)
  })

  // 历史明文密码登录后自动升级
  store.users.push({
    _id: 'legacy_user', account: 'legacy', password: 'plain123', name: '老用户', role: 'tenant'
  })
  const legacy = await auth.main({ action: 'login', account: 'legacy', password: 'plain123' })
  test('历史明文密码登录后自动升级', () => {
    assert.strictEqual(legacy.code, 0)
    assert.ok(store.users.find((u) => u.account === 'legacy').password.indexOf('sha256$') === 0)
  })

  store.users.push({ _id: 'admin_1', account: 'admin', password: 'x', name: '管理员', role: 'admin' })
  store.houses.push({ _id: 'h1' }, { _id: 'h2' })
  store.orders.push({ _id: 'o1' })
  const stats = await auth.main({ action: 'stats', account: 'admin' })
  test('管理员统计返回正确数量', () => {
    assert.strictEqual(stats.code, 0)
    assert.deepStrictEqual(stats.data, { houses: 2, users: 3, orders: 1 })
  })

  const forbidden = await auth.main({ action: 'stats', account: 'tenant_a' })
  test('非管理员统计返回 403', () => {
    assert.strictEqual(forbidden.code, 403)
  })

  console.log('  userAuth.test.js OK')
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
