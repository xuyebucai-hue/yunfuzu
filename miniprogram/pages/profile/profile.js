Page({
  data: {
    statusBarHeight: wx.getSystemInfoSync().statusBarHeight,
    role: '',       // 真实英文角色
    roleName: '',   // 中文角色名（用于界面显示）
    userInfo: {},
    account: ''
  },

  onShow() {
    // 1. 读取全局缓存
    const role = wx.getStorageSync('role') || 'tenant';
    const userInfo = wx.getStorageSync('userInfo');
    const account = wx.getStorageSync('account');

    // 2. 转换成中文身份
    let roleName = '租客';
    if (role === 'landlord') roleName = '房东';
    if (role === 'admin') roleName = '超级管理员';

    // 3. 更新界面
    this.setData({
      role: role,
      roleName: roleName,
      userInfo: userInfo || { nickName: '未登录用户', avatarUrl: '/images/avatar.png' },
      account: account || ''
    });
  },

  // 页面跳转统一处理
  navTo(e) {
    const url = e.currentTarget.dataset.url;
    if (!url) return wx.showToast({ title: '该功能模块正在开发中', icon: 'none' });
    wx.navigateTo({ url });
  },

  // 🌟 核心：退出登录逻辑
  logout() {
    wx.showModal({
      title: '退出登录',
      content: '确定要退出当前账号并重新登录吗？',
      success: (res) => {
        if (res.confirm) {
          // 1. 彻底清空当前账号的所有缓存
          wx.removeStorageSync('account');
          wx.removeStorageSync('role');
          wx.removeStorageSync('userInfo');
          
          // 2. 清理界面数据
          this.setData({
            role: '',
            roleName: '',
            account: '',
            userInfo: { nickName: '未登录用户' }
          });

          // 3. 跳转到登录页
          wx.showToast({ title: '已安全退出', icon: 'success' });
          setTimeout(() => {
            // 如果你的登录页不是 tab 页，就用 navigateTo 或 redirectTo
            wx.navigateTo({ url: '/pages/login/login' });
          }, 800);
        }
      }
    });
  }
});