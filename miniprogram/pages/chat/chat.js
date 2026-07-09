const app = getApp()

Page({
  data: {
    statusBarHeight: wx.getSystemInfoSync().statusBarHeight,
    messages: [
      { role: 'bot', content: '你好！我是云福租智能助手 🤖\n有什么租房问题都可以问我～' }
    ],
    inputValue: '',
    loading: false,
    userAvatar: '',
    convId: '' // 当前对话的 conversation_id
  },

  onLoad() {
    const userInfo = wx.getStorageSync('userInfo') || {}
    const avatar = userInfo.avatarUrl || '/images/avatar.png'
    // 恢复保存的对话 ID
    const savedConvId = wx.getStorageSync('cozeConvId') || ''
    this.setData({ userAvatar: avatar, convId: savedConvId })
  },

  onInput(e) {
    this.setData({ inputValue: e.detail.value })
  },

  async sendMessage() {
    const content = this.data.inputValue.trim()
    if (!content || this.data.loading) return

    // 构建历史：从现有的 messages 取（不含当前要发的消息，不含欢迎语）
    const history = this.data.messages.slice(1) // 跳过欢迎语
      .map(m => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.content }))

    // 再将当前消息加入显示
    const newMessages = this.data.messages.concat([{ role: 'user', content }])
    this.setData({ messages: newMessages, inputValue: '', loading: true })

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
        this.setData({
          messages: this.data.messages.concat([{ role: 'bot', content: result.data }]),
          loading: false
        })
      } else {
        throw new Error(result?.error || '未知错误')
      }
    } catch (err) {
      console.error('Coze 调用失败:', err)
      this.setData({
        messages: this.data.messages.concat([{ role: 'bot', content: '网络开小差了，请稍后再试 😅' }]),
        loading: false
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
          wx.removeStorageSync('cozeConvId')
          this.setData({
            convId: '',
            messages: [{ role: 'bot', content: '你好！我是云福租智能助手 🤖\n有什么租房问题都可以问我～' }]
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
