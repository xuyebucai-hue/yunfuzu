// pages/login/login.js
Page({
  data: {
    statusBarHeight: wx.getSystemInfoSync().statusBarHeight,
    role: 'tenant',    // 默认身份
    account: '',
    password: '',
    nickname: ''       // 昵称字段
  },

  // 输入绑定
  inputAccount(e) { 
    this.setData({ account: e.detail.value.trim() }); 
  },
  inputPassword(e) { 
    this.setData({ password: e.detail.value.trim() }); 
  },
  inputNickname(e) { 
    this.setData({ nickname: e.detail.value.trim() }); 
  },

  // 切换角色
  chooseRole(e) {
    this.setData({ role: e.currentTarget.dataset.role });
  },

  // 跳转注册
  goToRegister() {
    wx.navigateTo({
      url: '/pages/register/register'
    });
  },

  // ⚡️ 登录提交 - 最终版本
  handleLogin() {
    const { account, password, nickname, role } = this.data;

    if (!account || !password) {
      return wx.showToast({ title: '请填写账号密码', icon: 'none' });
    }

    wx.showLoading({ title: '正在登录...' });

    // 1. 存入账号名
    wx.setStorageSync('account', account);
    // 2. 存入角色
    wx.setStorageSync('role', role || 'tenant');
    // 3. 存入用户信息
    wx.setStorageSync('userInfo', {
      nickName: nickname || (role === 'admin' ? '超级管理员' : (role === 'landlord' ? '新晋房东' : '优质租客')),
      avatarUrl: '/images/avatar.png'
    });
    
    // 记录登录时间
    wx.setStorageSync('loginTime', new Date().getTime());

    // 模拟登录过程
    setTimeout(() => {
      wx.hideLoading();
      wx.showToast({
        title: '登录成功',
        icon: 'success',
        success: () => {
          // ==========================================
          // 🌟 核心修改：角色分流跳转
          // ==========================================
          if (role === 'admin') {
            // 管理员：直接使用 reLaunch 清空所有页面，跳转到管理员大屏
            wx.reLaunch({ 
              url: '/pages/admin/admin' 
            }); 
          } else {
            // 房东/租客：正常跳转到底部 TabBar 的"我的"页面
            wx.switchTab({ 
              url: '/pages/profile/profile' 
            });
          }
        }
      });
    }, 1000);
  },

  // 微信快速登录（可选）
  wxLogin() {
    wx.getUserProfile({
      desc: '用于完善会员资料',
      success: (res) => {
        const userInfo = res.userInfo;
        // 保存微信用户信息
        wx.setStorageSync('userInfo', userInfo);
        wx.setStorageSync('account', 'wx_' + Date.now()); // 生成微信临时账号
        wx.setStorageSync('role', 'tenant'); // 默认租客
        
        wx.showToast({ 
          title: '微信登录成功', 
          icon: 'success',
          success: () => {
            wx.switchTab({ 
              url: '/pages/profile/profile' 
            });
          }
        });
      },
      fail: (err) => {
        console.log('微信登录失败:', err);
        wx.showToast({ title: '授权失败', icon: 'none' });
      }
    });
  }
});