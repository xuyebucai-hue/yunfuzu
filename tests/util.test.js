const assert = require('assert')

global.wx = {
  getWindowInfo: () => ({ statusBarHeight: 44, screenWidth: 375, screenHeight: 812 }),
  getStorageSync: () => '',
  setStorageSync: () => {},
  removeStorageSync: () => {},
  showToast: () => {},
  showModal: () => {},
  navigateTo: () => {},
  cloud: { database: () => ({}) }
}

const util = require('../miniprogram/utils/util')

function test(name, fn) {
  try {
    fn()
    console.log('  ✓ ' + name)
  } catch (e) {
    console.error('  ✗ ' + name)
    throw e
  }
}

test('statusBarHeight 读取新版窗口信息', () => {
  assert.strictEqual(util.statusBarHeight(), 44)
})

test('formatTime 补零并格式化', () => {
  assert.strictEqual(util.formatTime(new Date(2026, 9, 22, 9, 5)), '2026-10-22 09:05')
})

test('formatTime 非法输入返回空串', () => {
  assert.strictEqual(util.formatTime('not-a-date'), '')
})

test('required 校验', () => {
  assert.strictEqual(util.validate.required('', '必填'), '必填')
  assert.strictEqual(util.validate.required('x'), '')
})

test('手机号校验', () => {
  assert.strictEqual(util.validate.phone('13800000000'), '')
  assert.notStrictEqual(util.validate.phone('123'), '')
  assert.notStrictEqual(util.validate.phone('12800000000'), '')
})

test('密码长度校验', () => {
  assert.strictEqual(util.validate.password('abc123'), '')
  assert.notStrictEqual(util.validate.password('123'), '')
})

test('租金校验', () => {
  assert.strictEqual(util.validate.price('3000'), '')
  assert.notStrictEqual(util.validate.price('0'), '')
  assert.notStrictEqual(util.validate.price('abc'), '')
})

test('身份证校验位与出生日期', () => {
  assert.strictEqual(util.validate.idcard('11010519491231002X'), '')
  assert.notStrictEqual(util.validate.idcard('110105194912310021'), '')
  assert.notStrictEqual(util.validate.idcard('11010519491331002X'), '')
})

let debounceCount = 0
const debounced = util.debounce(() => { debounceCount += 1 }, 10)
debounced()
debounced()
debounced()
assert.strictEqual(debounceCount, 0)

setTimeout(() => {
  assert.strictEqual(debounceCount, 1)
  console.log('  ✓ debounce 合并高频调用')
  console.log('  util.test.js OK')
}, 40)
