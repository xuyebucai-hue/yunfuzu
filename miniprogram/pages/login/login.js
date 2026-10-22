// pages/login/login.js
const util = require('../../utils/util')

Page({
  data: {
    statusBarHeight: util.statusBarHeight(),
    role: 'tenant',
    account: '',
    password: '',
    submitting: false,
    isAdmin: false,
    redirect: ''
  },

  onLoad(options) {
    const redirect = (options && options.redirect) ? decodeURIComponent(options.redirect) : ''
    if (redirect) this.setData({ redirect })
    const prefRole = wx.getStorageSync('preferredRole')
    if (prefRole) this.setData({ role: prefRole })
    if (wx.getStorageSync('account')) {
      if (redirect) wx.redirectTo({ url: redirect })
      else {
        const role = wx.getStorageSync('role')
        if (role === 'admin') wx.reLaunch({ url: '/pages/admin/admin' })
        else wx.switchTab({ url: '/pages/profile/profile' })
      }
    }
  },

  onShow() { this.setHeroNavColor() },
  onHide() { this.resetNavColor() },
  onUnload() { this.resetNavColor() },

  setHeroNavColor() {
    try {
      wx.setNavigationBarColor({ frontColor: '#ffffff', backgroundColor: '#0E3B2E' })
    } catch (e) {}
  },

  resetNavColor() {
    try {
      wx.setNavigationBarColor({ frontColor: '#000000', backgroundColor: '#F7F4EE' })
    } catch (e) {}
  },

  inputAccount(e) { this.setData({ account: e.detail.value.trim() }) },
  inputPassword(e) { this.setData({ password: e.detail.value.trim() }) },
  chooseRole(e) { this.setData({ role: e.currentTarget.dataset.role, isAdmin: false }) },
  chooseAdmin() { this.setData({ role: this.data.isAdmin ? 'tenant' : 'admin', isAdmin: !this.data.isAdmin }) },
  goToRegister() { wx.navigateTo({ url: '/pages/register/register' }) },
  skip() { wx.switchTab({ url: '/pages/home/home' }) },

  handleLogin() {
    if (this.data.submitting) return
    const account = this.data.account
    const password = this.data.password
    const role = this.data.role || 'tenant'

    if (!account || !password) return util.toast('请填写账号和密码')
    if (account.length < 3) return util.toast('账号至少 3 个字符')

    this.setData({ submitting: true })
    wx.showLoading({ title: '正在登录...', mask: true })

    this.authenticate(account, password)
      .then((user) => {
        const finalRole = (user && user.role) ? user.role : role
        const nickName = (user && user.userInfo && user.userInfo.nickName) || account
        const avatarUrl = (user && user.userInfo && user.userInfo.avatarUrl) || '/images/avatar.png'
        this.afterLogin(account, finalRole, nickName, avatarUrl)
      })
      .catch((err) => {
        this.setData({ submitting: false })
        wx.hideLoading()
        util.toast((err && err.__msg) || '账号或密码错误')
      })
  },

  wxLogin() {
    if (this.data.submitting) return
    this.setData({ submitting: true })
    wx.showLoading({ title: '正在登录...', mask: true })
    util.callCloud('userAuth', {
      action: 'wxlogin',
      nickName: '微信用户',
      avatarUrl: '/images/avatar.png'
    }, { showError: false })
      .then((res) => {
        if (!res || res.code !== 0 || !res.data) {
          throw new Error((res && res.msg) || '微信登录失败')
        }
        const data = res.data
        const info = data.userInfo || {}
        this.afterLogin(
          data.account,
          data.role || 'tenant',
          info.nickName || '微信用户',
          info.avatarUrl || '/images/avatar.png'
        )
      })
      .catch((err) => {
        wx.hideLoading()
        this.setData({ submitting: false })
        util.toast((err && (err.message || err.errMsg)) || '微信登录失败')
      })
  },

  afterLogin(account, role, nickName, avatarUrl) {
    wx.setStorageSync('account', account)
    wx.setStorageSync('role', role)
    wx.setStorageSync('userInfo', { nickName: nickName, avatarUrl: avatarUrl })
    wx.setStorageSync('loginTime', Date.now())
    const app = getApp()
    if (app && app.syncSession) app.syncSession()

    wx.hideLoading()
    this.setData({ submitting: false })
    util.success('登录成功')

    const redirect = this.data.redirect
    setTimeout(() => {
      if (redirect) wx.redirectTo({ url: redirect })
      else if (role === 'admin') wx.reLaunch({ url: '/pages/admin/admin' })
      else wx.switchTab({ url: '/pages/profile/profile' })
    }, 500)
  },

  authenticate(account, password) {
    return util.callCloud('userAuth', { action: 'login', account: account, password: password }, { showError: false })
      .then((res) => {
        if (res && res.code === 0) return res.data
        if (res && res.code === 404) {
          const e = new Error('auth')
          e.__msg = res.msg || '账号不存在，请先注册'
          throw e
        }
        if (res && (res.code === 401 || res.code === 400)) {
          const e = new Error('auth'); e.__msg = res.msg || '账号或密码错误'; throw e
        }
        return this.localAuth(account, password)
      })
      .catch((err) => {
        if (err && err.__msg) throw err
        console.warn('[login] 云函数不可用，本地兜底', err)
        return this.localAuth(account, password)
      })
  },

  localAuth(account, password) {
    return new Promise((resolve, reject) => {
      if (!wx.cloud) {
        const e = new Error('nocloud')
        e.__msg = '登录服务不可用，请检查云开发配置'
        return reject(e)
      }
      const db = wx.cloud.database()
      db.collection('users').where({ account: account }).limit(1).get()
        .then((res) => {
          const list = (res && res.data) || []
          if (!list.length) {
            const e = new Error('noaccount')
            e.__msg = '账号不存在，请先注册'
            return reject(e)
          }
          const u = list[0]
          if (String(u.password || '').indexOf('sha256$') === 0) {
            const e = new Error('needcloud')
            e.__msg = '登录服务未就绪，请先部署 userAuth 云函数'
            return reject(e)
          }
          if (u.password && u.password !== password) {
            const e = new Error('bad'); e.__msg = '账号或密码错误'; return reject(e)
          }
          resolve({ account: u.account, role: u.role || 'tenant', userInfo: { nickName: u.name || u.nickName || account } })
        })
        .catch((err) => {
          if (err && err.__msg) return reject(err)
          const e = new Error('dbfail')
          e.__msg = '登录服务不可用，请检查网络或数据库权限'
          reject(e)
        })
    })
  }
})
