App({
  onLaunch: function () {
    if (!wx.cloud) {
      console.error('请使用 2.2.3 或以上的基础库以使用云能力');
    } else {
      wx.cloud.init({
        env: 'cloud1-d4gxou8zw7952824b', 
        traceUser: true,
      });
    }
    this.globalData = {};
  }
});