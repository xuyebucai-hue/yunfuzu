// pages/detail/detail.js
const util = require('../../utils/util')

Page({
  data: {
    statusBarHeight: util.statusBarHeight(),
    houseId: '',
    house: null,
    isFavorite: false,
    showBooking: false,
    bookDate: '',
    bookTime: '',
    bookRemark: '',
    submitting: false,
    today: util.formatTime(Date.now()).slice(0, 10)
  },

  onLoad(options) {
    this.db = wx.cloud.database()
    if (!options || !options.id) {
      util.toast('参数丢失，请重试')
      setTimeout(() => wx.navigateBack(), 1200)
      return
    }
    // 需登录才能查看房源详情，登录后自动返回本页
    if (!wx.getStorageSync('account')) {
      const target = '/pages/detail/detail?id=' + options.id
      wx.redirectTo({ url: '/pages/login/login?redirect=' + encodeURIComponent(target) })
      return
    }
    this.setData({ houseId: options.id })
    this.getHouseDetail(options.id)
    this.checkFavoriteStatus(options.id)
  },

  getHouseDetail(id) {
    wx.showLoading({ title: '加载中...', mask: true })
    this.db.collection('houses').doc(id).get()
      .then((res) => {
        wx.hideLoading()
        const h = res.data || {}
        if (h.isShow === false) {
          const me = wx.getStorageSync('account')
          const role = wx.getStorageSync('role')
          if (h.ownerAccount !== me && role !== 'admin') {
            util.toast('该房源已下架')
            setTimeout(() => wx.navigateBack(), 900)
            return
          }
        }
        this.setData({ house: h })
      })
      .catch((err) => {
        wx.hideLoading()
        console.error('[detail] 获取详情失败', err)
        util.toast('房源不存在或已下架')
        setTimeout(() => wx.navigateBack(), 1200)
      })
  },

  checkFavoriteStatus(id) {
    const account = wx.getStorageSync('account') || 'test_user'
    this.db.collection('favorites').where({ houseId: id, userAccount: account }).get()
      .then((res) => this.setData({ isFavorite: (res.data || []).length > 0 }))
      .catch(() => {})
  },

  toggleFavorite() {
    if (!util.requireLogin()) return
    const account = wx.getStorageSync('account')
    const { houseId, house, isFavorite } = this.data
    if (!house) return

    wx.showLoading({ title: '处理中...', mask: true })

    if (isFavorite) {
      this.db.collection('favorites').where({ houseId: houseId, userAccount: account }).remove()
        .then(() => {
          wx.hideLoading()
          this.setData({ isFavorite: false })
          util.toast('已取消收藏')
        })
        .catch(() => { wx.hideLoading(); util.toast('操作失败，请重试') })
    } else {
      this.db.collection('favorites').add({
        data: {
          houseId, userAccount: account,
          title: house.title, price: house.price, image: house.image,
          createTime: this.db.serverDate()
        }
      })
        .then(() => {
          wx.hideLoading()
          this.setData({ isFavorite: true })
          util.success('收藏成功')
        })
        .catch(() => { wx.hideLoading(); util.toast('收藏失败，请重试') })
    }
  },

  previewImage() {
    const house = this.data.house
    if (!house) return
    const urls = (house.images && house.images.length) ? house.images.slice() : (house.image ? [house.image] : [])
    if (!urls.length) return
    const cloudIds = urls.filter(function (u) { return typeof u === 'string' && u.indexOf('cloud://') === 0 })
    if (!cloudIds.length) {
      wx.previewImage({ current: urls[0], urls: urls })
      return
    }
    wx.cloud.getTempFileURL({ fileList: cloudIds }).then(function (res) {
      const map = {}
      ;(res.fileList || []).forEach(function (f) { map[f.fileID] = f.tempFileURL })
      const finalUrls = urls.map(function (u) { return map[u] || u })
      wx.previewImage({ current: finalUrls[0], urls: finalUrls })
    }).catch(function () {
      wx.previewImage({ current: urls[0], urls: urls })
    })
  },

  openLocation() {
    const house = this.data.house
    if (!house) return
    let lat = Number(house.latitude)
    let lng = Number(house.longitude)
    const loc = house.location
    if ((!lat || !lng) && loc) {
      if (loc.coordinates && loc.coordinates.length === 2) {
        lng = Number(loc.coordinates[0]); lat = Number(loc.coordinates[1])
      } else if (loc.latitude !== undefined && loc.longitude !== undefined) {
        lat = Number(loc.latitude); lng = Number(loc.longitude)
      }
    }
    if (!lat || !lng || isNaN(lat) || isNaN(lng)) return util.toast('该房源暂无精确坐标')
    wx.openLocation({
      latitude: lat,
      longitude: lng,
      name: house.title,
      address: house.address_name || '',
      scale: 16
    })
  },

  callLandlord() {
    const phone = this.data.house && this.data.house.phone
    if (!phone) {
      wx.showModal({
        title: '联系房东',
        content: '该房源暂未提供联系电话，可以直接预约看房，房东会在「消息中心」收到通知。',
        cancelText: '知道了',
        confirmText: '去预约',
        confirmColor: '#6b6dfa',
        success: (r) => { if (r.confirm) this.bookHouse() }
      })
      return
    }
    wx.makePhoneCall({ phoneNumber: String(phone) })
  },

  bookHouse() {
    if (!util.requireLogin()) return
    this.setData({ showBooking: true, bookDate: '', bookTime: '', bookRemark: '' })
  },

  closeBooking() { this.setData({ showBooking: false }) },

  onDateChange(e) { this.setData({ bookDate: e.detail.value }) },
  onTimeChange(e) { this.setData({ bookTime: e.detail.value }) },
  inputRemark(e) { this.setData({ bookRemark: e.detail.value.trim() }) },

  submitBooking() {
    if (this.data.submitting) return
    const { bookDate, bookTime, bookRemark, house, houseId } = this.data

    if (!house) return util.toast('房源信息未就绪')
    if (!bookDate || !bookTime) return util.toast('请完整选择日期和时间')

    const myAccount = wx.getStorageSync('account')
    if (!myAccount) return util.toast('请先登录')

    this.setData({ submitting: true })
    wx.showLoading({ title: '发送请求中...', mask: true })

    util.callCloud('orderOps', {
      action: 'create',
      account: myAccount,
      houseId: houseId,
      bookDate: bookDate,
      bookTime: bookTime,
      remark: bookRemark || ''
    }, { showError: false })
      .then((res) => {
        if (res && res.code === 0) return res
        // 云函数未部署时退回直接写入，保证演示可用
        if (res && res.code >= 400 && res.code < 500) {
          const err = new Error(res.msg || '预约失败')
          err.__biz = true
          throw err
        }
        return this.createOrderLocally(myAccount)
      })
      .catch((err) => {
        if (err && err.__biz) throw err
        console.warn('[detail] orderOps 不可用，使用本地兜底', err)
        return this.createOrderLocally(myAccount)
      })
      .then((result) => {
        wx.hideLoading()
        this.setData({ submitting: false, showBooking: false, bookDate: '', bookTime: '', bookRemark: '' })
        if (result && result.duplicated) {
          wx.showModal({
            title: '预约已存在',
            content: '你已提交过该时段的看房预约，请等待房东确认，可在「消息中心」查看进度。',
            cancelText: '知道了',
            confirmText: '查看消息',
            success: (r) => { if (r.confirm) wx.navigateTo({ url: '/pages/messages/messages' }) }
          })
          return
        }
        wx.showModal({
          title: '预约已发送',
          content: '房东收到后会尽快与您确认，结果会发送到「消息中心」。',
          cancelText: '知道了',
          confirmText: '查看消息',
          success: (r) => { if (r.confirm) wx.navigateTo({ url: '/pages/messages/messages' }) }
        })
      })
      .catch((err) => {
        wx.hideLoading()
        this.setData({ submitting: false })
        console.error('[detail] 预约失败', err)
        util.toast((err && err.message) || '提交失败，请重试')
      })
  },

  // 兜底：云函数不可用时沿用客户端写入
  createOrderLocally(myAccount) {
    const { bookDate, bookTime, bookRemark, house, houseId } = this.data
    const landlord = house.ownerAccount || house.owner || ''
    return this.db.collection('orders').add({
      data: {
        tenantAccount: myAccount,
        tenantNickname: (wx.getStorageSync('userInfo') || {}).nickName || myAccount,
        landlordAccount: landlord,
        houseId: houseId,
        houseTitle: house.title,
        houseImage: house.image,
        bookDate: bookDate,
        bookTime: bookTime,
        remark: bookRemark || '',
        status: 'pending',
        createTime: this.db.serverDate()
      }
    }).then((res) => {
      const sends = []
      if (landlord) {
        sends.push(util.callCloud('msgOps', {
          action: 'send',
          account: myAccount,
          toAccount: landlord,
          type: 'order_new',
          title: '收到新的看房预约',
          content: ((wx.getStorageSync('userInfo') || {}).nickName || myAccount) +
            ' 预约 ' + (house.title || '房源') + ' · ' + bookDate + ' ' + bookTime,
          orderId: res._id
        }, { showError: false }).catch(function () {}))
      }
      sends.push(util.callCloud('msgOps', {
        action: 'send',
        account: myAccount,
        toAccount: myAccount,
        type: 'order_submitted',
        title: '预约已提交',
        content: (house.title || '房源') + ' · ' + bookDate + ' ' + bookTime + '，等待房东确认',
        orderId: res._id
      }, { showError: false }).catch(function () {}))
      return Promise.all(sends).then(function () {
        return { code: 0, id: res._id }
      })
    })
  },

  goBack() { wx.navigateBack({ delta: 1 }) },

  onShareAppMessage() {
    const { house, houseId } = this.data
    return {
      title: (house && house.title) || '优质房源推荐',
      path: '/pages/detail/detail?id=' + houseId
    }
  }
})
