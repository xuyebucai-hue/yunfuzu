const db = wx.cloud.database();

Page({
  data: {
    statusBarHeight: wx.getSystemInfoSync().statusBarHeight,
    list: [],
    loading: true
  },

  onShow() {
    this.fetchMyHouses();
  },

  // 🌟 核心：只查我名下的房子（已修正查询条件）
  fetchMyHouses() {
    const myAccount = wx.getStorageSync('account'); // 🌟 拿到当前登录人的账号
    
    if (!myAccount) {
      this.setData({ 
        list: [], 
        loading: false 
      });
      wx.showToast({ 
        title: '请先登录', 
        icon: 'none',
        success: () => {
          setTimeout(() => {
            wx.navigateTo({ url: '/pages/login/login' });
          }, 1500);
        }
      });
      return;
    }

    this.setData({ loading: true });
    
    console.log('正在查询我的房源，账号：', myAccount);
    
    // 🌟 核心：只找 ownerAccount 等于我自己的房子
    db.collection('houses').where({
      ownerAccount: myAccount
    }).orderBy('createTime', 'desc').get({
      success: res => {
        console.log('查询到房源数量：', res.data.length);
        console.log('房源数据：', res.data);
        
        this.setData({ 
          list: res.data, 
          loading: false 
        });
      },
      fail: err => {
        console.error('查询失败：', err);
        this.setData({ loading: false });
        wx.showToast({ 
          title: '加载失败，请重试', 
          icon: 'none' 
        });
      }
    });
  },

  // 🌟 下架/上架切换
  async toggleStatus(e) {
    const { id, status } = e.currentTarget.dataset;
    const newStatus = !status; // 切换状态

    wx.showLoading({ title: '处理中...' });
    
    try {
      await db.collection('houses').doc(id).update({
        data: { isShow: newStatus }
      });
      
      wx.hideLoading();
      wx.showToast({ 
        title: newStatus ? '已上架' : '已下架', 
        icon: 'success' 
      });
      
      this.fetchMyHouses(); // 刷新列表
    } catch (err) {
      wx.hideLoading();
      wx.showToast({ title: '操作失败', icon: 'none' });
    }
  },

  // 🌟 删除房源
  deleteHouse(e) {
    const id = e.currentTarget.dataset.id;
    const houseTitle = e.currentTarget.dataset.title || '这个房源';
    
    wx.showModal({
      title: '确认删除',
      content: `确定要删除【${houseTitle}】吗？删除后无法恢复`,
      confirmText: '确定删除',
      confirmColor: '#ff4d4f',
      cancelText: '取消',
      success: async (res) => {
        if (res.confirm) {
          wx.showLoading({ title: '删除中...' });
          try {
            await db.collection('houses').doc(id).remove();
            wx.hideLoading();
            wx.showToast({ 
              title: '删除成功', 
              icon: 'success' 
            });
            this.fetchMyHouses();
          } catch (err) {
            wx.hideLoading();
            wx.showToast({ title: '删除失败', icon: 'none' });
          }
        }
      }
    });
  },

  // 返回
  goBack() { 
    wx.navigateBack(); 
  },

  // 下拉刷新
  onPullDownRefresh() {
    this.fetchMyHouses();
    wx.stopPullDownRefresh();
  },

  // 点击房源进入编辑页面
  editHouse(e) {
    const id = e.currentTarget.dataset.id;
    wx.navigateTo({
      url: `/pages/publish/publish?id=${id}`
    });
  },

  // 查看房源详情
  viewDetail(e) {
    const id = e.currentTarget.dataset.id;
    wx.navigateTo({
      url: `/pages/detail/detail?id=${id}`
    });
  }
});