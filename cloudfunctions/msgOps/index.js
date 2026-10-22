// cloudfunctions/msgOps/index.js
// 站内消息：发送 / 列表 / 未读数 / 标记已读（按账号读写）
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const messages = db.collection('messages')

async function ensureCollection() {
  try {
    await messages.limit(1).get()
    return true
  } catch (e) {
    try {
      if (typeof db.createCollection === 'function') {
        await db.createCollection('messages')
        return true
      }
    } catch (e2) {
      console.warn('[msgOps] 创建 messages 集合失败', e2 && e2.message)
    }
    return false
  }
}

exports.main = async (event) => {
  const openid = cloud.getWXContext().OPENID
  const action = event && event.action
  const account = String((event && event.account) || '').trim()
  try {
    const ready = await ensureCollection()
    if (!ready) {
      if (action === 'list') return { code: 0, data: [] }
      if (action === 'unreadCount') return { code: 0, count: 0 }
      if (action === 'markRead') return { code: 0 }
    }

    if (action === 'send') {
      const toAccount = String(event.toAccount || '').trim()
      if (!toAccount) return { code: 400, msg: '缺少接收人' }
      await messages.add({
        data: {
          toAccount: toAccount,
          type: String(event.type || 'system'),
          title: String(event.title || '通知'),
          content: String(event.content || ''),
          orderId: String(event.orderId || ''),
          fromAccount: account,
          fromOpenid: openid || '',
          read: false,
          createTime: db.serverDate()
        }
      })
      return { code: 0 }
    }

    if (action === 'list') {
      if (!account) return { code: 0, data: [] }
      const limit = Math.min(Math.max(parseInt(event.limit, 10) || 30, 1), 100)
      const skip = Math.max(parseInt(event.skip, 10) || 0, 0)
      const res = await messages.where({ toAccount: account }).orderBy('createTime', 'desc').skip(skip).limit(limit).get()
      return { code: 0, data: res.data || [] }
    }

    if (action === 'unreadCount') {
      if (!account) return { code: 0, count: 0 }
      const res = await messages.where({ toAccount: account, read: false }).count()
      return { code: 0, count: res.total || 0 }
    }

    if (action === 'markRead') {
      if (!account) return { code: 0 }
      await messages.where({ toAccount: account, read: false }).update({ data: { read: true } })
      return { code: 0 }
    }

    return { code: 400, msg: '未知操作' }
  } catch (e) {
    console.error('[msgOps]', e)
    return { code: 500, msg: '服务器繁忙，请稍后重试' }
  }
}
