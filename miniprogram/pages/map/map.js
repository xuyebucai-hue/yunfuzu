const db = wx.cloud.database();

Page({
  data: {
    markers: [],
    houseList: [],
    longitude: 119.523117, 
    latitude: 25.962858,
    keyword: '' // 🌟 新增：用来保存用户输入的搜索词
  },

  onShow() {
    this.fetchMapHouses(); // 默认不传参数，就是查全部
  },

  // 🌟 新增：监听用户输入
  onSearchInput(e) {
    this.setData({ keyword: e.detail.value.trim() });
  },

  // 🌟 新增：用户点击键盘上的"搜索"时触发
  onSearch() {
    // 拿着用户输入的关键字，重新去数据库查一遍！
    this.fetchMapHouses(this.data.keyword);
  },

  // 🌟 核心升级：支持传参搜索的 fetchMapHouses
  fetchMapHouses(searchWord = '') {
    wx.showLoading({ title: '加载房源中...' });

    // 1. 构建基础查询条件：必须是上架的房子
    let queryCondition = { isShow: true };

    // 2. 🌟 灵魂逻辑：如果有搜索词，就动用数据库的 RegExp (正则表达式) 进行模糊匹配！
    if (searchWord) {
      queryCondition.title = db.RegExp({
        regexp: searchWord,
        options: 'i', // i 表示不区分大小写
      });
    }

    db.collection('houses').where(queryCondition).get({
      success: res => {
        const houses = res.data;
        const validMarkers = [];

        // 数据清洗和生成大头针
        houses.forEach((house, index) => {
          let lat, lng;
          if (house.location && house.location.length === 2) {
            lng = Number(house.location[0]);
            lat = Number(house.location[1]);
          } else {
            lat = Number(house.latitude);
            lng = Number(house.longitude);
          }

          if (lat && lng && !isNaN(lat) && !isNaN(lng)) {
            validMarkers.push({
              id: index,
              latitude: lat,
              longitude: lng,
              width: 30,
              height: 30,
              callout: {
                content: ` ¥${house.price || 0} | ${house.title || '房源'} `,
                color: '#ffffff',
                fontSize: 12,
                borderRadius: 8,
                bgColor: '#6b6dfa',
                padding: 6,
                display: 'ALWAYS'
              }
            });
          }
        });

        console.log("有效大头针数量:", validMarkers.length);

        // 3. 动态调整中心点
        let centerLng = this.data.longitude;
        let centerLat = this.data.latitude;
        
        if (validMarkers.length > 0) {
          // 如果搜到了结果，把地图中心点移到【第一个搜索结果】的位置
          centerLng = validMarkers[0].longitude;
          centerLat = validMarkers[0].latitude;
          console.log("地图中心点已重置为:", centerLng, centerLat);
        } else if (searchWord) {
          wx.showToast({ title: '没搜到相关的房子哦', icon: 'none' });
        } else {
          console.log("数据库中没有带坐标的房源，使用默认中心点");
        }

        // 更新界面
        this.setData({
          houseList: houses,
          markers: validMarkers,
          longitude: centerLng,
          latitude: centerLat
        });
        
        wx.hideLoading();
      },
      fail: err => {
        console.error("获取地图房源失败", err);
        wx.hideLoading();
        wx.showToast({ title: '加载失败', icon: 'none' });
      }
    });
  },

  goBack() {
    wx.navigateBack({
      delta: 1,
      fail: () => {
        wx.switchTab({ url: '/pages/index/index' }); 
      }
    });
  },

  moveToLocation() {
    const mapCtx = wx.createMapContext('myMap');
    mapCtx.moveToLocation();
  },

  // 🌟 监听大头针或气泡的点击事件
  onMarkerTap(e) {
    // 1. 获取被点击的 marker 的纯数字 ID（其实也就是数组的索引 index）
    const markerId = e.detail.markerId || e.markerId; 
    
    // 2. 从我们之前存的 houseList 列表里，根据索引把真正的房源对象拿出来
    const clickedHouse = this.data.houseList[markerId];

    if (clickedHouse && clickedHouse._id) {
      // 3. 拿到真实的数据库 _id，跳转到详情页！
      // ⚠️ 注意：请确认你的详情页路径是不是 /pages/detail/detail
      wx.navigateTo({
        url: `/pages/detail/detail?id=${clickedHouse._id}`
      });
    } else {
      wx.showToast({ title: '房源信息异常', icon: 'none' });
    }
  }
});
