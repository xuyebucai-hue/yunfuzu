const db = wx.cloud.database();

Page({
  data: {
    statusBarHeight: wx.getSystemInfoSync().statusBarHeight,
    images: [],        // 本地选中的图片临时路径
    address: '',       // 用户选中的详细地址名称
    latitude: null,    // 纬度
    longitude: null,   // 经度
    title: '',
    price: '',
    selectedTags: [],
    presetTags: ['近地铁', '押一付一', '精装修', '独立卫浴', '随时看房', '朝南', '有阳台'],
    customTagText: ''
  },

  // 输入绑定
  inputTitle(e) { 
    this.setData({ title: e.detail.value.trim() }); 
  },
  inputPrice(e) { 
    this.setData({ price: e.detail.value.trim() }); 
  },
  inputCustomTag(e) { 
    this.setData({ customTagText: e.detail.value.trim() }); 
  },

  // 标签操作
  addPresetTag(e) {
    const tag = e.currentTarget.dataset.tag;
    let currentTags = this.data.selectedTags;
    if (currentTags.includes(tag)) return;
    if (currentTags.length >= 5) return wx.showToast({ title: '最多选5个', icon: 'none' });
    currentTags.push(tag);
    this.setData({ selectedTags: currentTags });
  },
  addCustomTag() {
    const tag = this.data.customTagText;
    if (!tag) return;
    let currentTags = this.data.selectedTags;
    if (currentTags.includes(tag) || currentTags.length >= 5) return;
    currentTags.push(tag);
    this.setData({ selectedTags: currentTags, customTagText: '' });
  },
  removeTag(e) {
    const tagToRemove = e.currentTarget.dataset.tag;
    this.setData({ selectedTags: this.data.selectedTags.filter(item => item !== tagToRemove) });
  },

  goBack() { 
    wx.navigateBack(); 
  },

  // ==================== 选择照片 ====================
  chooseImages() {
    const count = 4 - this.data.images.length;
    wx.chooseMedia({
      count: count,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      success: (res) => {
        const tempPaths = res.tempFiles.map(file => file.tempFilePath);
        this.setData({
          images: this.data.images.concat(tempPaths)
        });
      }
    });
  },

  // 删除已选照片
  removeImage(e) {
    const index = e.currentTarget.dataset.index;
    let currentImages = this.data.images;
    currentImages.splice(index, 1);
    this.setData({ images: currentImages });
  },

  // ==================== 地图选址 ====================
  chooseLocation() {
    wx.chooseLocation({
      success: (res) => {
        console.log('选择的位置：', res);
        this.setData({
          address: res.name || res.address, // 小区名字或详细地址
          latitude: res.latitude,
          longitude: res.longitude
        });
      },
      fail: (err) => {
        if(err.errMsg.includes('auth deny')) {
          wx.showToast({ title: '请在右上角设置中开启定位权限', icon: 'none' });
        }
      }
    });
  },

  // ==================== 🌟 提交房源（已修改，添加房东账号） ====================
  async submitHouse() {
    const { title, price, selectedTags, address, latitude, longitude, images } = this.data;

    // 表单验证
    if (!images.length) return wx.showToast({ title: '请至少上传1张照片', icon: 'none' });
    if (!address) return wx.showToast({ title: '请选择房源位置', icon: 'none' });
    if (!title || !price) return wx.showToast({ title: '请填写标题和租金', icon: 'none' });

    // 🌟 核心：从缓存拿到当前登录的账号
    const myAccount = wx.getStorageSync('account');
    if (!myAccount) {
      return wx.showToast({ title: '请先登录后再发布', icon: 'none' });
    }

    wx.showLoading({ title: '正在发布...', mask: true });

    try {
      // 1. 批量上传图片到云存储
      let cloudImageUrls = [];
      for (let i = 0; i < images.length; i++) {
        const filePath = images[i];
        const suffix = filePath.match(/\.[^.]+?$/)[0] || '.jpg';
        const cloudPath = `houses/${Date.now()}_${i}${suffix}`;
        
        const uploadRes = await wx.cloud.uploadFile({
          cloudPath: cloudPath,
          filePath: filePath,
        });
        cloudImageUrls.push(uploadRes.fileID);
      }

      // 2. 获取当前登录用户的信息
      const userInfo = wx.getStorageSync('userInfo') || {};

      // 3. 将数据存入云数据库（包含 ownerAccount 字段）
      await db.collection('houses').add({
        data: {
          // 房源基本信息
          title: title,
          price: Number(price),
          tags: selectedTags,
          address_name: address,
          
          // 地理位置
          location: db.Geo.Point(longitude, latitude), 
          latitude: latitude,     // 单独存储，方便快速读取
          longitude: longitude,   // 单独存储，方便快速读取
          
          // 图片
          image: cloudImageUrls[0],     // 封面图
          images: cloudImageUrls,       // 所有图片数组
          
          // 🌟 房东信息
          ownerAccount: myAccount,      // 关键：标记这套房子的主人是谁
          ownerName: userInfo.nickName || '房东',  // 房东昵称
          
          // 房源状态
          isShow: true,                 // 默认上架状态
          
          // 系统信息
          status: 'available',          // 房源状态：available/rented
          viewCount: 0,                 // 浏览次数
          
          // 创建时间
          createTime: db.serverDate()
        }
      });

      wx.hideLoading();
      wx.showToast({ 
        title: '发布成功', 
        icon: 'success',
        success: () => {
          // 延迟返回，让用户看到成功提示
          setTimeout(() => {
            wx.switchTab({
              url: '/pages/home/home'
            });
          }, 1500);
        }
      });

    } catch (err) {
      wx.hideLoading();
      console.error('发布错误详情：', err);
      
      // 更详细的错误提示
      if (err.errCode === 100003) {
        wx.showToast({ title: '图片上传失败，请检查网络', icon: 'error' });
      } else if (err.errCode === 100002) {
        wx.showToast({ title: '数据库写入失败，请重试', icon: 'error' });
      } else {
        wx.showToast({ title: '发布失败，请重试', icon: 'error' });
      }
    }
  }
});