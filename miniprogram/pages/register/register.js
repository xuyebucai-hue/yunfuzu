// pages/register/register.js
const util = require('../../utils/util')

Page({
  data: {
    statusBarHeight: util.statusBarHeight(),
    role: 'tenant',
    account: '',
    password: '',
    confirmPassword: '',
    name: '',
    phone: '',
    realName: '',
    idCard: '',
    avatarPreview: '',
    avatarFileId: '',
    avatarUploading: false,
    showPwd: false,
    pwdStrength: 0,
    pwdText: '',
    agreed: false,
    submitting: false,
    accountStatus: ''
  },

  onLoad() {
    const pref = wx.getStorageSync('preferredRole')
    if (pref === 'tenant' || pref === 'landlord') this.setData({ role: pref })
  },

  chooseRole(e) { this.setData({ role: e.currentTarget.dataset.role }) },

  inputAccount(e) {
    this.setData({ account: e.detail.value.trim(), accountStatus: '' })
  },

  // 失焦时实时查重，提前告诉用户账号是否可用
  onAccountBlur() {
    const account = this.data.account
    if (!account) return
    if (account.length < 3 || account.length > 20 || !/^[A-Za-z0-9_@.\-]+$/.test(account)) {
      this.setData({ accountStatus: '' })
      return
    }
    this.setData({ accountStatus: 'checking' })
    util.callCloud('userAuth', { action: 'checkAccount', account: account }, { showError: false })
      .then((res) => {
        if (!res || res.code !== 0) return this.setData({ accountStatus: '' })
        this.setData({ accountStatus: res.exists ? 'exists' : 'ok' })
      })
      .catch(() => this.setData({ accountStatus: '' }))
  },

  inputPassword(e) {
    const password = e.detail.value
    const strength = this.strengthOf(password)
    this.setData({
      password: password,
      pwdStrength: strength,
      pwdText: strength === 1 ? '弱' : (strength === 2 ? '中' : (strength === 3 ? '强' : ''))
    })
  },

  strengthOf(p) {
    if (!p) return 0
    if (p.length < 6) return 0
    if (p.length >= 10 && /[A-Za-z]/.test(p) && /\d/.test(p) && /[^A-Za-z0-9]/.test(p)) return 3
    if (p.length >= 8 && /[A-Za-z]/.test(p) && /\d/.test(p)) return 2
    return 1
  },

  togglePwd() { this.setData({ showPwd: !this.data.showPwd }) },
  inputConfirm(e) { this.setData({ confirmPassword: e.detail.value }) },
  inputName(e) { this.setData({ name: e.detail.value.trim() }) },
  inputPhone(e) { this.setData({ phone: e.detail.value.trim() }) },
  inputRealName(e) { this.setData({ realName: e.detail.value.trim() }) },
  inputIDCard(e) { this.setData({ idCard: e.detail.value.trim() }) },

  onChooseAvatar(e) {
    const temp = e.detail && e.detail.avatarUrl
    if (!temp) return
    this.setData({ avatarPreview: temp, avatarUploading: true })
    if (!wx.cloud) {
      this.setData({ avatarUploading: false })
      return
    }
    const extMatch = String(temp).match(/\.(\w+)$/)
    const ext = extMatch ? extMatch[1] : 'png'
    const cloudPath = 'avatars/' + Date.now() + '_' + Math.random().toString(36).slice(2, 8) + '.' + ext
    wx.cloud.uploadFile({ cloudPath: cloudPath, filePath: temp })
      .then((res) => {
        this.setData({ avatarPreview: res.fileID, avatarFileId: res.fileID, avatarUploading: false })
      })
      .catch((err) => {
        console.warn('[register] 头像上传失败', err)
        this.setData({ avatarPreview: '', avatarFileId: '', avatarUploading: false })
        util.toast('头像上传失败，可稍后重试')
      })
  },

  toggleAgree() { this.setData({ agreed: !this.data.agreed }) },

  openAgreement() {
    wx.showModal({
      title: '用户协议与隐私说明',
      content: '注册即表示你同意：账号仅限本人使用；手机号仅用于看房预约时联系，不对外展示；实名信息仅用于身份核验，不会向其他用户披露；发布房源须保证信息真实、图片合规。',
      showCancel: false,
      confirmText: '我知道了',
      confirmColor: '#6b6dfa'
    })
  },

  handleRegister() {
    if (this.data.submitting) return
    const { role, account, password, confirmPassword, name, phone, realName, idCard } = this.data

    let err = util.validate.required(account, '请填写账号')
    if (!err && (account.length < 3 || account.length > 20)) err = '账号长度需为 3-20 位'
    if (!err && !/^[A-Za-z0-9_@.\-]+$/.test(account)) err = '账号仅支持字母、数字及 _ @ . -'
    if (!err) err = util.validate.required(password, '请填写密码')
    if (!err) err = util.validate.password(password)
    if (!err && password !== confirmPassword) err = '两次输入的密码不一致'
    if (!err) err = util.validate.required(name, '请填写昵称')
    if (!err && name.length > 20) err = '昵称最多 20 个字符'
    if (!err && phone) err = util.validate.phone(phone)
    if (!err && realName && realName.length > 20) err = '姓名过长'
    if (!err) err = util.validate.idcard(idCard)
    if (!err && this.data.accountStatus === 'exists') err = '该账号已被注册'
    if (!err && !this.data.agreed) err = '请先阅读并同意用户协议'
    if (!err && this.data.avatarUploading) err = '头像上传中，请稍候'
    if (err) return util.toast(err)

    const payload = {
      account: account,
      password: password.trim(),
      name: name,
      role: role,
      phone: phone,
      realName: realName,
      idCard: idCard,
      avatarUrl: this.data.avatarFileId
    }

    this.setData({ submitting: true })
    wx.showLoading({ title: '正在注册...', mask: true })

    this.doRegister(payload)
      .then((data) => {
        const session = data || {
          account: account,
          role: role,
          userInfo: { nickName: name, avatarUrl: this.data.avatarFileId || '/images/avatar.png' }
        }
        this.applySession(session)
        wx.hideLoading()
        this.setData({ submitting: false })
        util.success('注册成功')
        setTimeout(() => {
          wx.reLaunch({ url: session.role === 'landlord' ? '/pages/profile/profile' : '/pages/home/home' })
        }, 700)
      })
      .catch((e) => {
        wx.hideLoading()
        this.setData({ submitting: false })
        util.toast((e && e.__msg) || '注册失败，请稍后重试')
      })
  },

  applySession(session) {
    wx.setStorageSync('account', session.account)
    wx.setStorageSync('role', session.role || 'tenant')
    wx.setStorageSync('userInfo', session.userInfo || { nickName: session.account })
    wx.setStorageSync('preferredRole', session.role || 'tenant')
    wx.setStorageSync('loginTime', Date.now())
    wx.setStorageSync('guideDone', true)
    const app = getApp()
    if (app && app.syncSession) app.syncSession()
  },

  // 云函数注册为主；不可用时回退到直接写库
  doRegister(payload) {
    return util.callCloud('userAuth', Object.assign({ action: 'register' }, payload), { showError: false })
      .then((res) => {
        if (res && res.code === 0) return res.data
        if (res && (res.code === 400 || res.code === 409)) {
          const e = new Error('reg')
          e.__msg = res.msg || '注册失败'
          throw e
        }
        return this.localRegister(payload)
      })
      .catch((err) => {
        if (err && err.__msg) throw err
        console.warn('[register] 云函数不可用，使用本地兜底', err)
        return this.localRegister(payload)
      })
  },

  localRegister(p) {
    const db = wx.cloud.database()
    return db.collection('users').where({ account: p.account }).limit(1).get()
      .then((res) => {
        if (res && res.data && res.data.length) {
          const e = new Error('dup')
          e.__msg = '该账号已被注册'
          throw e
        }
        if (!p.phone) return null
        return db.collection('users').where({ phone: p.phone }).limit(1).get()
      })
      .then((res) => {
        if (res && res.data && res.data.length) {
          const e = new Error('dup')
          e.__msg = '该手机号已被注册'
          throw e
        }
        return db.collection('users').add({
          data: {
            account: p.account,
            password: p.password,
            name: p.name,
            role: p.role,
            phone: p.phone,
            realName: p.realName,
            idCard: p.idCard,
            avatarUrl: p.avatarUrl || '',
            createTime: db.serverDate()
          }
        })
      })
      .then(() => ({
        account: p.account,
        role: p.role,
        userInfo: { nickName: p.name, avatarUrl: p.avatarUrl || '/images/avatar.png' }
      }))
  },

  goLogin() { wx.navigateBack() },
  goBack() { wx.navigateBack() }
})
