const util = require('../../utils/util')

Page({
  data: {
    statusBarHeight: util.statusBarHeight(),
    messages: [
      { role: 'bot', content: '你好，我是云福租智能助手。\n可以问我找房、通勤、预约看房的问题。' }
    ],
    inputValue: '',
    loading: false,
    userAvatar: '',
    scrollTo: ''
  },

  onLoad() {
    const userInfo = wx.getStorageSync('userInfo') || {}
    const avatar = userInfo.avatarUrl || '/images/avatar.png'
    this.setData({ userAvatar: avatar })
  },

  onInput(e) {
    this.setData({ inputValue: e.detail.value })
  },

  async sendMessage() {
    const content = this.data.inputValue.trim()
    if (!content || this.data.loading) return

    // 构建历史：从现有的 messages 取（不含当前要发的消息，不含欢迎语）
    const history = this.data.messages.slice(1).slice(-10) // 跳过欢迎语，仅带最近 10 条
      .map(m => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.content }))

    // 再将当前消息加入显示
    const newMessages = this.data.messages.concat([{ role: 'user', content }])
    this.setData({ messages: newMessages, inputValue: '', loading: true, scrollTo: 'msg-loading' })

    try {
      const res = await wx.cloud.callFunction({
        name: 'cozeChat',
        data: {
          message: content,
          userId: wx.getStorageSync('account') || 'guest',
          history
        }
      })

      const result = res.result

      if (result && result.code === 200) {
        const next = this.data.messages.concat([{ role: 'bot', content: result.data }])
        this.setData({
          messages: next,
          loading: false,
          scrollTo: 'msg-' + (next.length - 1)
        })
      } else {
        const msg = (result && result.error) ? result.error : '智能助手暂不可用，请稍后再试'
        const next = this.data.messages.concat([{ role: 'bot', content: msg }])
        this.setData({
          messages: next,
          loading: false,
          scrollTo: 'msg-' + (next.length - 1)
        })
      }
    } catch (err) {
      console.error('Coze 调用失败:', err)
      const next = this.data.messages.concat([{ role: 'bot', content: '网络开小差了，请稍后再试。' }])
      this.setData({
        messages: next,
        loading: false,
        scrollTo: 'msg-' + (next.length - 1)
      })
    }
  },

  // 新建对话（清空上下文）
  newConversation() {
    wx.showModal({
      title: '新建对话',
      content: '确定要清空当前对话记录吗？',
      success: (res) => {
        if (res.confirm) {
          this.setData({
            messages: [{ role: 'bot', content: '你好，我是云福租智能助手。\n可以问我找房、通勤、预约看房的问题。' }],
            scrollTo: ''
          })
          wx.showToast({ title: '已开启新对话', icon: 'success' })
        }
      }
    })
  },

  goBack() {
    wx.navigateBack()
  }
})
