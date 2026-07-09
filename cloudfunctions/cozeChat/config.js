/**
 * Coze 机器人配置
 * 在 Coze 平台（https://www.coze.cn）发布 Bot 时开启 API 渠道即可获取
 */
const { resolveCredentials } = require('../../utils/crypto-helper');
const credentials = require('../../config/credentials.enc');
const coze = require('../../utils/coze-client');


const { botId, token } = resolveCredentials(credentials, password);
coze.setCredentials(botId, token);

// 之后正常对话
coze.chat('你好').then(console.log);

module.exports = CONFIG
