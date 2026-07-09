// pages/detail/detail.js
Page({
  data: {
    statusBarHeight: 20,
    houseId: '',
    house: null,
    isFavorite: false,
    showBooking: false,
    bookDate: '',
    bookTime: '',
    bookRemark: '',
    today: new Date().toISOString().split('T')[0]
  },

  onLoad(options) {
    const systemInfo = wx.getSystemInfoSync();
    this.setData({ statusBarHeight: systemInfo.statusBarHeight });

    this.db = wx.cloud.database();

    if (options.id) {
      this.setData({ houseId: options.id });
      this.getHouseDetail(options.id);
      this.checkFavoriteStatus(options.id);
    } else {
      wx.showToast({ title: '参数丢失，请重试', icon: 'none' });
      setTimeout(() => wx.navigateBack(), 1500);
    }
  },

  // 1. 获取房源详情
  getHouseDetail(id) {
    wx.showLoading({ title: '加载中...' });
    this.db.collection('houses').doc(id).get({
      success: res => {
        wx.hideLoading();
        this.setData({ house: res.data });
      },
      fail: err => {
        wx.hideLoading();
        console.error('获取详情失败', err);
        wx.showToast({ title: '加载失败', icon: 'none' });
      }
    });
  },

  // 2. 检查收藏状态
  checkFavoriteStatus(id) {
    const account = wx.getStorageSync('account') || 'test_user';

    this.db.collection('favorites').where({
      houseId: id,
      userAccount: account
    }).get({
      success: res => {
        this.setData({ isFavorite: res.data.length > 0 });
      }
    });
  },

  // 3. 切换收藏
  toggleFavorite() {
    const account = wx.getStorageSync('account') || 'test_user';
    const { houseId, house, isFavorite } = this.data;
    if (!house) return;

    wx.showLoading({ title: '处理中...' });

    if (isFavorite) {
      this.db.collection('favorites')
        .where({ houseId, userAccount: account })
        .remove({
          success: () => {
            wx.hideLoading();
            this.setData({ isFavorite: false });
            wx.showToast({ title: '已取消收藏', icon: 'none' });
          },
          fail: (err) => {
            wx.hideLoading();
            wx.showToast({ title: '操作失败', icon: 'none' });
          }
        });
    } else {
      this.db.collection('favorites').add({
        data: {
          houseId,
          userAccount: account,
          title: house.title,
          price: house.price,
          image: house.image,
          createTime: this.db.serverDate()
        },
        success: () => {
          wx.hideLoading();
          this.setData({ isFavorite: true });
          wx.showToast({ title: '收藏成功', icon: 'success' });
        },
        fail: (err) => {
          wx.hideLoading();
          wx.showToast({ title: '收藏失败', icon: 'none' });
        }
      });
    }
  },

  // 4. 预览图片
  previewImage() {
    const { house } = this.data;
    if (house?.image) {
      wx.previewImage({ urls: [house.image] });
    }
  },

  // 5. 打开地图
  openLocation() {
    const { house } = this.data;
    if (!house || !house.location || !house.location.latitude) {
      return wx.showToast({ title: '该房源暂无精确坐标', icon: 'none' });
    }

    wx.openLocation({
      latitude: house.location.latitude,
      longitude: house.location.longitude,
      name: house.title,
      address: house.address_name || '',
      scale: 16
    });
  },

  // 6. 联系房东
  callLandlord() {
    const phone = this.data.house?.phone || '13800138000';
    wx.makePhoneCall({ phoneNumber: phone });
  },

  // 7. 预约看房
  bookHouse() {
    this.setData({ 
      showBooking: true,
      bookDate: '',
      bookTime: '',
      bookRemark: ''
    });
  },

  // 8. 关闭弹窗
  closeBooking() {
    this.setData({ showBooking: false });
  },

  // 9. 表单数据绑定
  onDateChange(e) { 
    this.setData({ bookDate: e.detail.value }); 
  },
  
  onTimeChange(e) { 
    this.setData({ bookTime: e.detail.value }); 
  },
  
  inputRemark(e) { 
    this.setData({ bookRemark: e.detail.value.trim() }); 
  },

  // 10. 提交预约请求 - ✅ 已修改（添加房东账号关联）
  submitBooking() {
    const { bookDate, bookTime, bookRemark, house, houseId } = this.data;
    
    if (!bookDate || !bookTime) {
      return wx.showToast({ title: '请完整选择日期和时间', icon: 'none' });
    }

    // 🌟 关键：获取当前登录的真实账号
    const myAccount = wx.getStorageSync('account');
    if (!myAccount) {
      return wx.showToast({ title: '请先登录', icon: 'none' });
    }
    
    wx.showLoading({ title: '发送请求中...' });

    // 🌟 修复：使用 this.db
    this.db.collection('orders').add({
      data: {
        // 租客信息
        tenantAccount: myAccount,             // 🌟 真实的租客账号
        tenantNickname: wx.getStorageSync('userInfo')?.nickName || myAccount, // 租客昵称
        
        // 房东信息
        landlordAccount: house.ownerAccount || house.owner || '未知房东', // 房源所属的房东账号
        
        // 房源信息
        houseId: houseId,
        houseTitle: house.title,
        houseImage: house.image,
        
        // 预约信息
        bookDate: bookDate,
        bookTime: bookTime,
        remark: bookRemark || '',
        
        // 系统信息
        status: 'pending',               // 初始状态：待确认
        createTime: this.db.serverDate() // 🌟 使用 this.db
      },
      success: () => {
        wx.hideLoading();
        this.setData({ 
          showBooking: false,
          bookDate: '',
          bookTime: '',
          bookRemark: ''
        });
        
        wx.showModal({
          title: '预约已发送',
          content: '房东收到后会尽快与您确认，请留意消息',
          showCancel: false,
          confirmText: '知道了'
        });
      },
      fail: (err) => {
        wx.hideLoading();
        console.error('预约失败:', err);
        wx.showToast({ title: '提交失败，请重试', icon: 'error' });
      }
    });
  },

  // 11. 返回
  goBack() {
    wx.navigateBack({ delta: 1 });
  },

  // 12. 分享
  onShareAppMessage() {
    const { house, houseId } = this.data;
    return {
      title: house?.title || '优质房源推荐',
      path: `/pages/detail/detail?id=${houseId}`
    };
  }
});