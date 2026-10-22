// pages/admin/admin.js
const util = require('../../utils/util')
const db = wx.cloud.database();

Page({
  data: {
    totalHouses: 0,
    totalUsers: 0,
    totalOrders: 0,
    houseList: [],
    statusBarHeight: util.statusBarHeight(),
    adminInfo: {},
    currentTime: '',
    activeTab: 'houses', // 当前激活的标签
    userList: [],        // 用户列表
    orderList: []        // 订单列表
  },

  onShow() {
    // 检查是否是管理员
    const role = wx.getStorageSync('role');
    const account = wx.getStorageSync('account');
    
    if (role !== 'admin') {
      wx.showToast({ 
        title: '您不是管理员', 
        icon: 'none',
        success: () => {
          wx.reLaunch({ url: '/pages/login/login' });
        }
      });
      return;
    }
    
    // 设置管理员信息
    this.setData({
      adminInfo: {
        account: account,
        nickname: wx.getStorageSync('userInfo')?.nickName || '超级管理员'
      },
      currentTime: this.formatTime(new Date())
    });
    
    // 刷新统计数据
    this.fetchStats();
    
    // 根据当前标签加载对应数据
    if (this.data.activeTab === 'houses') {
      this.fetchAllHouses();
    } else if (this.data.activeTab === 'users') {
      this.fetchAllUsers();
    } else if (this.data.activeTab === 'orders') {
      this.fetchAllOrders();
    }
  },

  // 🌟 管理员强制删除房源
  handleDelete(e) {
    const id = e.currentTarget.dataset.id;
    console.log("准备删除的房源ID是:", id); // 🌟 这一步最重要，看控制台有没有打印ID

    if (!id) {
      return wx.showToast({ title: '获取ID失败', icon: 'none' });
    }

    wx.showModal({
      title: '管理员操作',
      content: '确定要强制删除此房源吗？',
      success: (res) => {
        if (res.confirm) {
          wx.showLoading({ title: '删除中...', mask: true });
          this.removeHouse(id).then(() => {
            wx.hideLoading();
            wx.showToast({ title: '删除成功' });
            this.fetchAllHouses();
            this.fetchStats();
          }).catch((e) => {
            wx.hideLoading();
            wx.showToast({ title: (e && e.__msg) || '删除失败，请重试', icon: 'none' });
          });
        }
      }
    })
  },

  // 切换标签
  switchTab(e) {
    const tab = e.currentTarget.dataset.tab;
    this.setData({ activeTab: tab });
    
    // 切换时加载对应数据
    if (tab === 'houses') {
      this.fetchAllHouses();
    } else if (tab === 'users') {
      this.fetchAllUsers();
    } else if (tab === 'orders') {
      this.fetchAllOrders();
    }
  },

  // 1. 获取全局统计数据
  async fetchStats() {
    const account = wx.getStorageSync('account')
    try {
      const cloudRes = await util.callCloud('userAuth', { action: 'stats', account: account }, { showError: false })
      if (cloudRes && cloudRes.code === 0 && cloudRes.data) {
        this.setData({
          totalHouses: cloudRes.data.houses || 0,
          totalUsers: cloudRes.data.users || 0,
          totalOrders: cloudRes.data.orders || 0
        })
        return
      }
    } catch (e) {
      console.warn('[admin] stats 云函数不可用，改用本地统计', e)
    }
    try {
      const [houseCount, userCount, orderCount] = await Promise.all([
        db.collection('houses').count(),
        db.collection('users').count(),
        db.collection('orders').count()
      ]);
      
      this.setData({
        totalHouses: houseCount.total,
        totalUsers: userCount.total,
        totalOrders: orderCount.total
      });
    } catch (err) {
      console.error('获取统计数据失败:', err);
    }
  },

  // 2. 获取所有房源列表
  async fetchAllHouses() {
    wx.showLoading({ title: '加载中...' });
    try {
      const res = await db.collection('houses')
        .orderBy('createTime', 'desc')
        .limit(100)
        .get();
      
      this.setData({ houseList: res.data });
    } catch (err) {
      console.error('加载房源失败:', err);
      wx.showToast({ title: '加载失败', icon: 'none' });
    } finally {
      wx.hideLoading();
    }
  },

  // 3. 获取所有用户列表
  async fetchAllUsers() {
    wx.showLoading({ title: '加载中...' });
    try {
      const res = await db.collection('users')
        .orderBy('createTime', 'desc')
        .limit(100)
        .get();
      
      this.setData({ userList: res.data });
    } catch (err) {
      console.error('加载用户失败:', err);
      wx.showToast({ title: '加载失败', icon: 'none' });
    } finally {
      wx.hideLoading();
    }
  },

  // 4. 获取所有订单列表
  async fetchAllOrders() {
    wx.showLoading({ title: '加载中...' });
    try {
      const res = await db.collection('orders')
        .orderBy('createTime', 'desc')
        .limit(100)
        .get();
      
      this.setData({ orderList: res.data });
    } catch (err) {
      console.error('加载订单失败:', err);
      wx.showToast({ title: '加载失败', icon: 'none' });
    } finally {
      wx.hideLoading();
    }
  },

  // 5. 删除房源逻辑
  handleDeleteHouse(e) {
    const id = e.currentTarget.dataset.id;
    const title = e.currentTarget.dataset.title;

    wx.showModal({
      title: '危险操作',
      content: `确定要永久删除房源【${title}】吗？`,
      confirmColor: '#e54d42',
      success: async (res) => {
        if (res.confirm) {
          wx.showLoading({ title: '正在删除...' });
          try {
            await this.removeHouse(id);
            wx.hideLoading();
            wx.showToast({ title: '删除成功', icon: 'success' });
            
            // 刷新数据
            this.fetchStats();
            this.fetchAllHouses();
          } catch (err) {
            wx.hideLoading();
            wx.showToast({ title: '删除失败', icon: 'none' });
          }
        }
      }
    });
  },

  // 6. 删除用户
  handleDeleteUser(e) {
    const id = e.currentTarget.dataset.id;
    const account = e.currentTarget.dataset.account;

    wx.showModal({
      title: '删除用户',
      content: `确定要删除用户【${account}】吗？此操作不可恢复！`,
      confirmColor: '#e54d42',
      success: async (res) => {
        if (res.confirm) {
          wx.showLoading({ title: '正在删除...' });
          try {
            await db.collection('users').doc(id).remove();
            wx.hideLoading();
            wx.showToast({ title: '用户已删除', icon: 'success' });
            
            // 刷新数据
            this.fetchStats();
            this.fetchAllUsers();
          } catch (err) {
            wx.hideLoading();
            wx.showToast({ title: '删除失败', icon: 'none' });
          }
        }
      }
    });
  },

  // 7. 删除订单
  handleDeleteOrder(e) {
    const id = e.currentTarget.dataset.id;
    const title = e.currentTarget.dataset.title;

    wx.showModal({
      title: '删除订单',
      content: `确定要删除订单【${title}】吗？`,
      confirmColor: '#e54d42',
      success: async (res) => {
        if (res.confirm) {
          wx.showLoading({ title: '正在删除...' });
          try {
            await db.collection('orders').doc(id).remove();
            wx.hideLoading();
            wx.showToast({ title: '订单已删除', icon: 'success' });
            
            // 刷新数据
            this.fetchStats();
            this.fetchAllOrders();
          } catch (err) {
            wx.hideLoading();
            wx.showToast({ title: '删除失败', icon: 'none' });
          }
        }
      }
    });
  },

  // 8. 上下架房源
  async toggleHouseStatus(e) {
    const id = e.currentTarget.dataset.id;
    const currentStatus = e.currentTarget.dataset.status;
    const newStatus = !currentStatus;

    wx.showLoading({ title: '处理中...' });
    try {
      await this.updateHouseShow(id, newStatus);
      
      wx.hideLoading();
      wx.showToast({ 
        title: newStatus ? '已上架' : '已下架', 
        icon: 'success' 
      });
      
      this.fetchAllHouses();
    } catch (err) {
      wx.hideLoading();
      wx.showToast({ title: '操作失败', icon: 'none' });
    }
  },

  // 管理员删除房源（优先云函数，失败本地兜底）
  removeHouse(id) {
    return util.callCloud('houseOps', { action: 'remove', id: id }, { showError: false })
      .then((res) => {
        if (res && res.code === 0) return;
        if (res && (res.code === 403 || res.code === 404)) { const e = new Error('x'); e.__msg = res.msg; throw e; }
        return db.collection('houses').doc(id).remove();
      })
      .catch((err) => {
        if (err && err.__msg) throw err;
        return db.collection('houses').doc(id).remove();
      });
  },

  // 管理员上下架房源（优先云函数，失败本地兜底）
  updateHouseShow(id, isShow) {
    return util.callCloud('houseOps', { action: 'toggle', id: id, isShow: isShow }, { showError: false })
      .then((res) => {
        if (res && res.code === 0) return;
        if (res && (res.code === 403 || res.code === 404)) { const e = new Error('x'); e.__msg = res.msg; throw e; }
        return db.collection('houses').doc(id).update({ data: { isShow: isShow } });
      })
      .catch((err) => {
        if (err && err.__msg) throw err;
        return db.collection('houses').doc(id).update({ data: { isShow: isShow } });
      });
  },

  // 9. 跳转到发布页
  goToPublish() {
    wx.navigateTo({ url: '/pages/publish/publish' });
  },

  // 10. 格式化时间
  formatTime(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hour = String(date.getHours()).padStart(2, '0');
    const minute = String(date.getMinutes()).padStart(2, '0');
    return `${year}-${month}-${day} ${hour}:${minute}`;
  },

  // 11. 管理员退出登录
  adminLogout() {
    wx.showModal({
      title: '退出登录',
      content: '确定要退出管理员后台吗？',
      confirmText: '确定退出',
      confirmColor: '#ff4d4f',
      success: (res) => {
        if (res.confirm) {
          wx.clearStorageSync(); // 清除所有登录缓存
          wx.reLaunch({ url: '/pages/login/login' }); // 踢回登录页
        }
      }
    });
  },

  // 12. 左上角返回按钮
  goBack() {
    wx.showModal({
      title: '返回首页',
      content: '确定要返回首页吗？',
      success: (res) => {
        if (res.confirm) {
          // 可以选择清除缓存或保留管理员状态
          // wx.clearStorageSync();
          wx.switchTab({ url: '/pages/home/home' });
        }
      }
    });
  },

  // 13. 下拉刷新
  onPullDownRefresh() {
    this.fetchStats();
    
    if (this.data.activeTab === 'houses') {
      this.fetchAllHouses();
    } else if (this.data.activeTab === 'users') {
      this.fetchAllUsers();
    } else if (this.data.activeTab === 'orders') {
      this.fetchAllOrders();
    }
    
    wx.stopPullDownRefresh();
  },

  // 14. 查看详情
  viewHouseDetail(e) {
    const id = e.currentTarget.dataset.id;
    wx.navigateTo({
      url: `/pages/detail/detail?id=${id}`
    });
  },

  // 15. 搜索功能（预留）
  searchData(e) {
    const keyword = e.detail.value.trim();
    if (keyword) {
      wx.showToast({ title: '搜索功能开发中', icon: 'none' });
    }
  }
});
