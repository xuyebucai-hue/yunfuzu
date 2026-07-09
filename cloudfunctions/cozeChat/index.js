const cloud = require('wx-server-sdk')
const https = require('https')
const CONFIG = require('./config')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

function streamChat(headers, body, timeoutMs) {
  return new Promise((resolve, reject) => {
    const bodyStr = JSON.stringify(body)
    let reply = ''

    const req = https.request({
      hostname: CONFIG.BASE_URL,
      path: '/v3/chat',
      method: 'POST',
      headers: { ...headers, 'Content-Length': Buffer.byteLength(bodyStr) }
    }, (res) => {
      let buffer = ''
      let currentEvent = ''
      res.on('data', (chunk) => {
        buffer += chunk.toString()
        const lines = buffer.split('\n')
        buffer = lines.pop() || ''
        for (const line of lines) {
          const t = line.trim()
          if (t.startsWith('event:')) currentEvent = t.slice(6).trim()
          else if (t.startsWith('data:')) {
            const data = t.slice(5).trim()
            if (!data || data === '[DONE]') {
              if (currentEvent === 'done') resolve(reply)
              currentEvent = ''
            } else {
              try {
                const p = JSON.parse(data)
                if (currentEvent === 'conversation.message.delta') reply += p.content || ''
              } catch (e) {}
              currentEvent = ''
            }
          }
        }
      })
      res.on('end', () => resolve(reply))
    })
    req.on('error', (err) => reject(new Error('网络请求: ' + err.message)))
    req.setTimeout(timeoutMs || 30000, () => { req.destroy(); reject(new Error('请求超时')) })
    req.write(bodyStr)
    req.end()
  })
}

exports.main = async (event, context) => {
  const { message, userId, history } = event
  if (!message?.trim()) return { code: 400, error: '请提供消息内容' }
  if (CONFIG.API_KEY.startsWith('pat_你的')) return { code: 500, error: '请先配置 API Key' }

  const headers = {
    'Authorization': 'Bearer ' + CONFIG.API_KEY,
    'Content-Type': 'application/json'
  }

  try {
    // 构建完整对话历史：之前的轮次 + 当前用户消息
    const additional_messages = (history || []).concat([{
      role: 'user', content: message, content_type: 'text'
    }])

    console.log('[cozeChat] 消息数:', additional_messages.length,
      '| 最新:', message?.slice(0, 30))

    const reply = await streamChat(headers, {
      bot_id: CONFIG.BOT_ID,
      user_id: userId || 'default_user',
      additional_messages,
      stream: true
      // ❌ 不再使用 conversation_id，也不使用 auto_save
    }, 25000)

    if (!reply?.trim()) return { code: 500, error: 'Bot 未返回内容' }
    return { code: 200, data: reply.trim() }

  } catch (err) {
    console.error('[cozeChat] 错误:', err.message)
    return { code: 500, error: 'Coze 回复失败: ' + err.message }
  }
}
