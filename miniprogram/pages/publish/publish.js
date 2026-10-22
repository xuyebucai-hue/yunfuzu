// pages/publish/publish.js
const util = require('../../utils/util')

Page({
  data: {
    statusBarHeight: util.statusBarHeight(),
    editing: false,
    houseId: '',
    images: [],
    address: '',
    latitude: null,
    longitude: null,
    title: '',
    price: '',
    selectedTags: [],
    presetTags: ['近地铁', '押一付一', '精装修', '独立卫浴', '随时看房', '朝南', '有阳台'],
    customTagText: '',
    submitting: false
  },

  onLoad(options) {
    if (!wx.getStorageSync('account')) {
      util.toast('请先登录后再发布房源')
      const target = '/pages/publish/publish' + (options && options.id ? ('?id=' + options.id) : '')
      setTimeout(() => {
        wx.redirectTo({ url: '/pages/login/login?redirect=' + encodeURIComponent(target) })
      }, 700)
      return
    }
    if (options && options.id) {
      this.setData({ editing: true, houseId: options.id })
      this.loadHouse(options.id)
    }
  },

  loadHouse(id) {
    wx.showLoading({ title: '加载中...', mask: true })
    wx.cloud.database().collection('houses').doc(id).get()
      .then((res) => {
        wx.hideLoading()
        const h = res.data || {}
        this.setData({
          title: h.title || '',
          price: (h.price === undefined || h.price === null) ? '' : String(h.price),
          selectedTags: Array.isArray(h.tags) ? h.tags : [],
          address: h.address_name || '',
          latitude: h.latitude || null,
          longitude: h.longitude || null,
          images: (h.images && h.images.length) ? h.images : (h.image ? [h.image] : [])
        })
      })
      .catch(() => { wx.hideLoading(); util.toast('房源加载失败') })
  },

  inputTitle(e) { this.setData({ title: e.detail.value.trim() }) },
  inputPrice(e) { this.setData({ price: e.detail.value.trim() }) },
  inputCustomTag(e) { this.setData({ customTagText: e.detail.value.trim() }) },

  addPresetTag(e) {
    const tag = e.currentTarget.dataset.tag
    const tags = this.data.selectedTags
    if (tags.indexOf(tag) > -1) return
    if (tags.length >= 5) return util.toast('最多选择 5 个标签')
    tags.push(tag)
    this.setData({ selectedTags: tags })
  },

  addCustomTag() {
    const tag = this.data.customTagText
    if (!tag) return
    const tags = this.data.selectedTags
    if (tags.indexOf(tag) > -1 || tags.length >= 5) return
    tags.push(tag)
    this.setData({ selectedTags: tags, customTagText: '' })
  },

  removeTag(e) {
    const tagToRemove = e.currentTarget.dataset.tag
    this.setData({ selectedTags: this.data.selectedTags.filter((t) => t !== tagToRemove) })
  },

  goBack() { wx.navigateBack() },

  chooseImages() {
    const count = 4 - this.data.images.length
    if (count <= 0) return util.toast('最多上传 4 张照片')
    wx.chooseMedia({
      count: count,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      sizeType: ['compressed'],
      success: (res) => {
        const tempPaths = (res.tempFiles || []).map((f) => f.tempFilePath)
        this.setData({ images: this.data.images.concat(tempPaths) })
      },
      fail: () => {}
    })
  },

  removeImage(e) {
    const index = e.currentTarget.dataset.index
    const images = this.data.images.slice()
    images.splice(index, 1)
    this.setData({ images })
  },

  chooseLocation() {
    const page = this
    wx.navigateTo({
      url: '/pages/locationPicker/locationPicker',
      events: {
        onPicked(data) {
          page.setData({ address: data.name, latitude: data.latitude, longitude: data.longitude })
        }
      }
    })
  },

  submitHouse() {
    if (this.data.submitting) return
    const { title, price, selectedTags, address, latitude, longitude, images } = this.data

    if (!images.length) return util.toast('请至少上传 1 张照片')
    if (!address) return util.toast('请选择房源位置')
    if (!title) return util.toast('请填写房源标题')
    const priceErr = util.validate.price(price)
    if (priceErr) return util.toast(priceErr)

    const myAccount = wx.getStorageSync('account')
    if (!myAccount) return util.toast('请先登录后再发布')

    this.setData({ submitting: true })
    wx.showLoading({ title: this.data.editing ? '保存中...' : '正在发布...', mask: true })

    const userInfo = wx.getStorageSync('userInfo') || {}
    this.uploadImages(images)
      .then((fileIDs) => {
        const payload = {
          title: title,
          price: Number(price),
          tags: selectedTags,
          address_name: address,
          latitude: latitude,
          longitude: longitude,
          images: fileIDs,
          account: myAccount,
          ownerName: userInfo.nickName || '房东'
        }
        return this.saveHouse(payload, this.data.editing ? this.data.houseId : '')
      })
      .then(() => {
        wx.hideLoading()
        this.setData({ submitting: false })
        util.success(this.data.editing ? '修改已保存' : '发布成功')
        setTimeout(() => {
          if (this.data.editing) wx.navigateBack()
          else wx.navigateBack({ fail: () => wx.switchTab({ url: '/pages/home/home' }) })
        }, 1000)
      })
      .catch((err) => {
        wx.hideLoading()
        this.setData({ submitting: false })
        console.error('[publish] 失败', err)
        util.toast((err && err.__msg) || '操作失败，请稍后重试')
      })
  },

  // 已上传的云文件直接复用，仅上传本地新图
  uploadImages(images) {
    return Promise.all(images.map((path, i) => {
      if (typeof path === 'string' && (path.indexOf('cloud://') === 0 || path.indexOf('/images/') === 0 || path.indexOf('http') === 0)) return Promise.resolve(path)
      const m = path.match(/\.[^.]+?$/)
      const suffix = m ? m[0] : '.jpg'
      const cloudPath = 'houses/' + Date.now() + '_' + i + suffix
      return this.compressImage(path).then((src) => {
        return wx.cloud.uploadFile({ cloudPath: cloudPath, filePath: src }).then((r) => r.fileID)
      })
    }))
  },

  // 上传前压缩，避免详情/列表加载大图
  compressImage(path) {
    return new Promise((resolve) => {
      if (typeof wx.compressImage !== 'function') return resolve(path)
      wx.compressImage({
        src: path,
        quality: 70,
        compressedWidth: 1200,
        success: (res) => resolve(res.tempFilePath || path),
        fail: () => resolve(path)
      })
    })
  },

  // 优先走云函数做归属校验；不可用时本地兜底
  saveHouse(payload, id) {
    const fnData = Object.assign({ action: id ? 'update' : 'create' }, payload)
    if (id) fnData.id = id
    return util.callCloud('houseOps', fnData, { showError: false })
      .then((res) => {
        if (res && res.code === 0) return id || res.id
        if (res && (res.code === 400 || res.code === 403 || res.code === 404)) {
          const e = new Error('save'); e.__msg = res.msg; throw e
        }
        return this.saveLocal(payload, id)
      })
      .catch((err) => {
        if (err && err.__msg) throw err
        console.warn('[publish] houseOps 不可用，本地兜底', err)
        return this.saveLocal(payload, id)
      })
  },

  saveLocal(payload, id) {
    const db = wx.cloud.database()
    const data = {
      title: payload.title,
      price: payload.price,
      tags: payload.tags,
      address_name: payload.address_name,
      latitude: payload.latitude,
      longitude: payload.longitude,
      image: payload.images[0],
      images: payload.images,
      updateTime: db.serverDate()
    }
    if (payload.latitude && payload.longitude) {
      data.location = db.Geo.Point(payload.longitude, payload.latitude)
    }
    if (id) {
      return db.collection('houses').doc(id).update({ data }).then(() => id)
    }
    return db.collection('houses').add({
      data: Object.assign({}, data, {
        ownerAccount: payload.account,
        ownerName: payload.ownerName,
        isShow: true,
        status: 'available',
        viewCount: 0,
        createTime: db.serverDate()
      })
    }).then((r) => r._id)
  }
})
