const db = wx.cloud.database();
const _ = db.command; // 数据库操作符（大于、小于等）

Page({
  data: {
    statusBarHeight: wx.getSystemInfoSync().statusBarHeight,
    houseList: [],
    loading: true,
    keyword: '', // 记录搜索词
    
    // 筛选面板状态
    activeFilter: '', // 当前打开的面板: 'region' | 'price' | ''
    selectedRegion: '全部',
    selectedPrice: '全部',

    // 筛选配置项 (这里的区域可以根据你们长乐区的实际情况修改)
    regionOptions: ['全部', '吴航街道', '航城街道', '首占镇', '营前街道', '鹤上镇'],
    priceOptions: ['全部', '1000以下', '1000-2000', '2000-3000', '3000以上']
  },

  onShow() {
    // 🌟 核心：每次进来看一下，首页有没有传来搜索词？
    const passKeyword = wx.getStorageSync('passKeyword');
    if (passKeyword) {
      this.setData({ keyword: passKeyword }); // 填入搜索框
      wx.removeStorageSync('passKeyword');    // 🌟 用完赶紧删掉，防止下次进来还搜这个
      this.getHouseList(passKeyword);         // 带着词去查
    } else {
      this.getHouseList(this.data.keyword);   // 正常查
    }
  },

  // 监听输入
  onSearchInput(e) {
    this.setData({ keyword: e.detail.value.trim() });
  },

  // 键盘点击"搜索"
  onSearch() {
    this.getHouseList(this.data.keyword);
  },

  // 🌟 核心：从云数据库拉取真实数据（支持搜索参数）
  getHouseList(searchWord = '') {
    this.setData({ loading: true });

    let query = {}; // 查询条件对象

    // 1. 基础查询条件：必须是上架的房子
    query.isShow = true;

    // 2. 如果有关键词搜索，用正则表达式模糊匹配 title
    if (searchWord) {
      query.title = db.RegExp({
        regexp: searchWord,
        options: 'i',
      });
    }

    // 3. 如果选择了特定区域 (模糊匹配地址)
    if (this.data.selectedRegion !== '全部') {
      query.address_name = db.RegExp({
        regexp: this.data.selectedRegion,
        options: 'i',
      });
    }

    // 4. 如果选择了特定价格区间
    if (this.data.selectedPrice === '1000以下') {
      query.price = _.lt(1000);
    } else if (this.data.selectedPrice === '1000-2000') {
      query.price = _.and(_.gte(1000), _.lte(2000));
    } else if (this.data.selectedPrice === '2000-3000') {
      query.price = _.and(_.gte(2000), _.lte(3000));
    } else if (this.data.selectedPrice === '3000以上') {
      query.price = _.gt(3000);
    }

    // 执行数据库查询
    db.collection('houses').where(query).orderBy('createTime', 'desc').get({
      success: res => {
        this.setData({
          houseList: res.data,
          loading: false
        });
        if (res.data.length === 0 && searchWord) {
          wx.showToast({ title: '未找到相关房源', icon: 'none' });
        }
      },
      fail: err => {
        console.error('获取列表失败', err);
        wx.showToast({ title: '加载失败', icon: 'none' });
        this.setData({ loading: false });
      }
    });
  },

  // 打开/关闭筛选面板
  toggleFilter(e) {
    const type = e.currentTarget.dataset.type;
    if (this.data.activeFilter === type) {
      this.setData({ activeFilter: '' }); // 点第二次关闭
    } else {
      this.setData({ activeFilter: type }); // 展开面板
    }
  },

  // 点击选择区域
  selectRegion(e) {
    this.setData({
      selectedRegion: e.currentTarget.dataset.val,
      activeFilter: '' // 选完自动收起
    });
    this.getHouseList(this.data.keyword); // 选完立刻重新向数据库查询！
  },

  // 点击选择价格
  selectPrice(e) {
    this.setData({
      selectedPrice: e.currentTarget.dataset.val,
      activeFilter: '' 
    });
    this.getHouseList(this.data.keyword); // 选完立刻重新向数据库查询！
  },

  // 跳转详情页 (把真实的 _id 传过去)
  goToDetail(e) {
    const id = e.currentTarget.dataset.id;
    wx.navigateTo({ url: `/pages/detail/detail?id=${id}` });
  },

  // 跳转地图找房
  goToMap() {
    wx.navigateTo({ url: '/pages/map/map' });
  }
});