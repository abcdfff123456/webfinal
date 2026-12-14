// Vercel Serverless catch-all 入口：匹配所有 /api/* 请求并保留原始路径，
// 复用 server.js 导出的 Express 应用。
module.exports = require("../server.js");
