const cloud = require('wx-server-sdk')
const https = require('https')
const CONFIG = require('./config')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

// 把 Coze 的非 SSE 错误体解析成可读文案
function cozeError(raw) {
  try {
    const j = JSON.parse(raw)
    if (j && j.code) {
      if (j.code === 4101 || /token/i.test(j.msg || '')) {
        return '智能助手暂不可用：Coze API Token 无效或已过期，请在后台更新'
      }
      return '智能助手出错(' + j.code + ')：' + (j.msg || '')
    }
  } catch (e) {}
  return '智能助手返回异常：' + String(raw || '').slice(0, 120)
}

function streamChat(headers, body, timeoutMs) {
  return new Promise((resolve, reject) => {
    const bodyStr = JSON.stringify(body)
    let reply = ''
    let raw = ''
    let sawData = false

    const req = https.request({
      hostname: CONFIG.BASE_URL,
      path: '/v3/chat',
      method: 'POST',
      headers: Object.assign({}, headers, { 'Content-Length': Buffer.byteLength(bodyStr) })
    }, (res) => {
      let buffer = ''
      let currentEvent = ''
      let done = false
      res.on('data', (chunk) => {
        buffer += chunk.toString()
        const lines = buffer.split('\n')
        buffer = lines.pop() || ''
        for (const line of lines) {
          const t = line.replace(/\r$/, '')
          if (t.startsWith('event:')) {
            currentEvent = t.slice(6).trim()
          } else if (t.startsWith('data:')) {
            sawData = true
            const data = t.slice(5).trim()
            if (!data || data === '[DONE]') {
              if (currentEvent === 'done' && !done) { done = true; resolve(reply) }
            } else {
              try {
                const p = JSON.parse(data)
                if (currentEvent === 'conversation.message.delta') reply += p.content || ''
              } catch (e) {}
            }
            currentEvent = ''
          } else if (t.trim()) {
            raw += t + '\n'
          }
        }
      })
      res.on('end', () => {
        if (done) return
        if (!sawData && raw.trim()) return reject(new Error(cozeError(raw)))
        resolve(reply)
      })
    })
    req.on('error', (err) => reject(new Error('网络请求失败：' + err.message)))
    req.setTimeout(timeoutMs || 30000, () => { req.destroy(); reject(new Error('请求超时')) })
    req.write(bodyStr)
    req.end()
  })
}

const SYSTEM_PROMPT = [
  '你是「云福租」微信小程序的租房顾问。',
  '回答要简洁、中文、可执行，一般不超过 200 字。',
  '可以说明租金区间、通勤、看房预约流程、合租注意事项。',
  '不要编造平台里不存在的具体房源；需要推荐时，引导用户使用「找房」「通勤找房」「地图找房」。',
  '涉及合同、押金、贷款等风险问题时，提醒用户以纸质合同和现场核验为准。'
].join('')

function hasKey(v) {
  return !!v && String(v).indexOf('你的') === -1
}

// DeepSeek 兜底：OpenAI 兼容接口
function deepseekChat(history, message, timeoutMs) {
  return new Promise((resolve, reject) => {
    const msgs = [{ role: 'system', content: SYSTEM_PROMPT }]
    ;(history || []).slice(-10).forEach((m) => {
      const content = String((m && m.content) || '').slice(0, 2000)
      if (!content) return
      msgs.push({ role: m.role === 'assistant' ? 'assistant' : 'user', content: content })
    })
    msgs.push({ role: 'user', content: String(message) })

    const bodyStr = JSON.stringify({
      model: CONFIG.DEEPSEEK_MODEL || 'deepseek-chat',
      messages: msgs,
      temperature: 0.6,
      max_tokens: 800,
      stream: false
    })

    const req = https.request({
      hostname: CONFIG.DEEPSEEK_BASE || 'api.deepseek.com',
      path: '/chat/completions',
      method: 'POST',
      headers: {
        'Authorization': 'Bearer ' + CONFIG.DEEPSEEK_KEY,
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(bodyStr)
      }
    }, (res) => {
      let raw = ''
      res.on('data', (c) => { raw += c })
      res.on('end', () => {
        let data
        try { data = JSON.parse(raw) } catch (e) {
          return reject(new Error('DeepSeek 返回异常'))
        }
        if (data && data.error) {
          return reject(new Error('DeepSeek：' + (data.error.message || '调用失败')))
        }
        const content = data && data.choices && data.choices[0] &&
          data.choices[0].message && data.choices[0].message.content
        if (!content || !String(content).trim()) return reject(new Error('DeepSeek 没有返回内容'))
        resolve(String(content).trim())
      })
    })
    req.on('error', (err) => reject(new Error('DeepSeek 网络失败：' + err.message)))
    req.setTimeout(timeoutMs || 25000, () => { req.destroy(); reject(new Error('DeepSeek 请求超时')) })
    req.write(bodyStr)
    req.end()
  })
}

exports.main = async (event) => {
  const message = event && event.message
  const userId = (event && event.userId) || 'default_user'
  const history = (event && event.history) || []

  if (!message || !String(message).trim()) return { code: 400, error: '请提供消息内容' }
  if (!hasKey(CONFIG.API_KEY) && !hasKey(CONFIG.DEEPSEEK_KEY)) {
    return { code: 500, error: '请先在 config.js 配置智能助手 API Key' }
  }

  let cozeError = ''
  if (hasKey(CONFIG.API_KEY)) {
    try {
      const headers = {
        'Authorization': 'Bearer ' + CONFIG.API_KEY,
        'Content-Type': 'application/json'
      }
      const recent = (history || []).slice(-10)
      const additional_messages = recent.concat([{ role: 'user', content: message, content_type: 'text' }])
      const reply = await streamChat(headers, {
        bot_id: CONFIG.BOT_ID,
        user_id: userId,
        additional_messages: additional_messages,
        stream: true
      }, 10000)
      if (reply && reply.trim()) return { code: 200, data: reply.trim(), provider: 'coze' }
      cozeError = 'Coze 没有返回内容'
    } catch (err) {
      cozeError = (err && err.message) || 'Coze 调用失败'
      console.warn('[cozeChat] Coze 不可用，尝试 DeepSeek：', cozeError)
    }
  }

  if (hasKey(CONFIG.DEEPSEEK_KEY)) {
    try {
      const reply = await deepseekChat(history, message, 25000)
      return { code: 200, data: reply, provider: 'deepseek' }
    } catch (err) {
      console.error('[cozeChat] DeepSeek 也不可用：', err && err.message)
      return { code: 500, error: '智能助手暂不可用，请稍后再试' }
    }
  }

  return { code: 500, error: '智能助手暂不可用：' + (cozeError || '请检查 API 配置') }
}
