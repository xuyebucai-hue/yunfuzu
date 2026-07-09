const db = wx.cloud.database();

Page({
  data: {
    statusBarHeight: wx.getSystemInfoSync().statusBarHeight,
    role: '', // 'tenant' 租客 或 'landlord' 房东
    orders: [],
    loading: true
  },

  onLoad() {
    // 1. 获取当前角色和账号
    const role = wx.getStorageSync('role') || 'tenant';
    this.setData({ role });
    this.fetchOrders();
  },

  // 🌟 核心：拉取订单数据（已替换为你提供的方法）
  fetchOrders() {
    // 🌟 强行获取账号，如果没有就用 test_user
    const account = wx.getStorageSync('account') || 'test_user';
    const { role } = this.data;
    
    console.log("当前查询账号:", account, "当前角色:", role);

    let query = {};
    if (role === 'tenant') {
      // 租客：只看我发起的
      query = { tenantAccount: account };
    } else {
      // 房东：暂时显示所有人的订单（方便你现在联调测试）
      // 等我们做了房源管理，再改成 query = { landlordAccount: account }
      query = {}; 
    }

    this.setData({ loading: true });

    db.collection('orders').where(query).orderBy('createTime', 'desc').get({
      success: res => {
        console.log("查询到的订单数量:", res.data.length);
        console.log("查询结果:", res.data);
        this.setData({ 
          orders: res.data, 
          loading: false 
        });
      },
      fail: err => {
        console.error("数据库查询失败:", err);
        wx.showToast({ 
          title: '加载失败，请重试', 
          icon: 'none' 
        });
        this.setData({ loading: false });
      }
    });
  },

  // 🌟 核心：房东处理订单（接受/拒绝）
  async handleOrder(e) {
    const { id, type } = e.currentTarget.dataset;
    const statusText = type === 'accepted' ? '已接受预约' : '已拒绝预约';

    wx.showLoading({ title: '处理中...' });

    try {
      await db.collection('orders').doc(id).update({
        data: { status: type }
      });
      
      wx.hideLoading();
      wx.showToast({ title: statusText, icon: 'success' });
      
      // 刷新列表
      this.fetchOrders();
    } catch (err) {
      wx.hideLoading();
      console.error("更新订单状态失败:", err);
      wx.showToast({ title: '操作失败', icon: 'none' });
    }
  },

  // 下拉刷新
  onPullDownRefresh() {
    this.fetchOrders();
    wx.stopPullDownRefresh();
  },

  // 返回
  goBack() { 
    wx.navigateBack(); 
  },

  // 复制订单号（如果需要）
  copyOrderId(e) {
    const id = e.currentTarget.dataset.id;
    wx.setClipboardData({
      data: id,
      success: () => {
        wx.showToast({ title: '已复制订单号', icon: 'none' });
      }
    });
  }
});