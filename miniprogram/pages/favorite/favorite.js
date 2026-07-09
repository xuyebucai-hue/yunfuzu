const db = wx.cloud.database();

Page({
  data: {
    statusBarHeight: wx.getSystemInfoSync().statusBarHeight,
    list: [],
    loading: true
  },

  onShow() {
    this.fetchFavorites();
  },

  // 🌟 核心：拉取我的收藏列表
  fetchFavorites() {
    const account = wx.getStorageSync('account');
    if (!account) return this.setData({ loading: false });

    this.setData({ loading: true });
    
    db.collection('favorites').where({
      userAccount: account // 只找当前租客收藏的
    }).orderBy('createTime', 'desc').get({
      success: res => {
        this.setData({ list: res.data, loading: false });
      },
      fail: err => {
        console.error('拉取收藏失败', err);
        this.setData({ loading: false });
      }
    });
  },

  // 🌟 核心：在列表页直接取消收藏
  cancelFavorite(e) {
    const { id } = e.currentTarget.dataset; // 拿到这条收藏记录的 _id
    
    wx.showModal({
      title: '取消收藏',
      content: '确定要把这套房源移出心愿单吗？',
      success: (res) => {
        if (res.confirm) {
          wx.showLoading({ title: '处理中...' });
          db.collection('favorites').doc(id).remove({
            success: () => {
              wx.hideLoading();
              wx.showToast({ title: '已取消', icon: 'success' });
              this.fetchFavorites(); // 刷新列表
            }
          });
        }
      }
    });
  },

  // 点击卡片跳转到详情页
  goToDetail(e) {
    const houseId = e.currentTarget.dataset.id;
    wx.navigateTo({ url: `/pages/detail/detail?id=${houseId}` });
  },

  // 空状态时去首页找房
  goFindHouse() {
    wx.switchTab({ url: '/pages/index/index' }); // 假设你的首页或找房页是 index
  },

  goBack() { wx.navigateBack(); }
});