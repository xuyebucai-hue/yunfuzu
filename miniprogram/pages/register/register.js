const db = wx.cloud.database();

Page({
  data: {
    statusBarHeight: wx.getSystemInfoSync().statusBarHeight, // 新增这一行
    role: 'tenant', 
    role: 'tenant', // 默认租客
    account: '',
    password: '',
    name: '',
    phone: '',
    realName: '',
    idCard: ''
  },

  // 身份切换
  chooseRole(e) { this.setData({ role: e.currentTarget.dataset.role }); },

  // 输入绑定
  inputAccount(e) { this.setData({ account: e.detail.value.trim() }); },
  inputPassword(e) { this.setData({ password: e.detail.value.trim() }); },
  inputName(e) { this.setData({ name: e.detail.value.trim() }); },
  inputPhone(e) { this.setData({ phone: e.detail.value.trim() }); },
  inputRealName(e) { this.setData({ realName: e.detail.value.trim() }); },
  inputIDCard(e) { this.setData({ idCard: e.detail.value.trim() }); },

  // 提交注册到数据库
  async handleRegister() {
    const { role, account, password, name, phone, realName, idCard } = this.data;

    // 简单校验
    if (!account || !password || !name) {
      return wx.showToast({ title: '账号/密码/昵称必填', icon: 'none' });
    }

    wx.showLoading({ title: '正在注册...' });

    try {
      // 检查账号是否被注册过
      const checkExist = await db.collection('users').where({ account }).get();
      if (checkExist.data.length > 0) {
        wx.hideLoading();
        return wx.showToast({ title: '该账号已存在', icon: 'none' });
      }

      // 真正录入数据库
      await db.collection('users').add({
        data: {
          account, password, name, role, phone, realName, idCard,
          createTime: db.serverDate() // 记录注册时间
        }
      });

      wx.hideLoading();
      wx.showToast({ title: '注册成功', icon: 'success' });
      
      // 注册成功后，延迟1秒返回登录页
      setTimeout(() => {
        wx.navigateBack();
      }, 1000);

    } catch (err) {
      wx.hideLoading();
      wx.showToast({ title: '网络错误', icon: 'none' });
      console.error('注册失败', err);
    }
  },

  // 返回登录页
  goBack() {
    wx.navigateBack();
  }
});