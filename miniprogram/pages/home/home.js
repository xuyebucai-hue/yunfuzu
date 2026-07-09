const db = wx.cloud.database();

Page({
  data: {
    statusBarHeight: wx.getSystemInfoSync().statusBarHeight, 
    currentCity: '福州市', // 默认城市，如果你加了定位这里会自动变
    bannerList: [ 
      {id: 1, image: '/images/banner1.jpg' }, 
      {id: 2, image: '/images/banner2.jpg'}
    ],
    recommendList: [],  
    cheapList: [],      
    tabIndex: 0         
  },

  onLoad() {
    this.getRecommend();
    this.getCheapHouses();
  },

  getRecommend() {
    db.collection('houses').orderBy('createTime', 'desc').limit(4).get().then(res => {
      this.setData({ recommendList: res.data });
    });
  },

  getCheapHouses() {
    db.collection('houses').orderBy('price', 'asc').limit(4).get().then(res => {
      this.setData({ cheapList: res.data });
    });
  },

  // === 以下是新增的完整交互逻辑 ===

  // 1. 切换 Tab 标签
  switchTab(e) {
    this.setData({ tabIndex: parseInt(e.currentTarget.dataset.index) });
  },

  // 2. 跳转到详情页
  goToDetail(e) {
    const houseId = e.currentTarget.dataset.id;
    if (!houseId) return;
    wx.navigateTo({ url: `/pages/detail/detail?id=${houseId}` });
  },

  // 3. 跳转到地图找房
  goToMap() {
    wx.navigateTo({ url: '/pages/map/map' });
  },

  // 4. 点击搜索框
  goToSearch() {
    // 搜索通常也是跳转到列表页，带个特殊参数或者空参数过去
    wx.navigateTo({ url: '/pages/list/list?type=搜索' });
  },

  // 5. 点击城市选择
  chooseCity() {
    // 可以后续接城市选择组件
    wx.showToast({ title: '当前已在: ' + this.data.currentCity, icon: 'none' });
  },

  // 点击首页的金刚区、优质房源等，跳到找房Tab
  goToList(e) {
    const type = e.currentTarget.dataset.type;
    
    // 把想看的类型存入缓存，因为 switchTab 不能带 ?type= 参数
    wx.setStorageSync('searchType', type);
    
    // 必须改成 switchTab
    wx.switchTab({ 
      url: '/pages/list/list' 
    });
  },

  // 7. 点击查看更多
  viewMore() {
    wx.navigateTo({ 
      url: '/pages/list/list?type=全部' });
  }
});