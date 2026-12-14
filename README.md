# PocketLedger 个人记账本

基于 React 框架的个人记账本 + 数据看板应用，课程大作业。前端为主，搭配最小 Express 后端实现业务逻辑闭环。

## 技术栈

| 层 | 选型 |
|---|---|
| 前端框架 | React 18 + TypeScript |
| 构建工具 | Vite 5 |
| 路由 | React Router v6（懒加载 + 路由守卫） |
| 状态管理 | Zustand（全局态） + TanStack Query（服务端态） |
| UI 组件 | Ant Design v5 |
| 数据可视化 | ECharts |
| 后端 | Node.js + Express |
| 鉴权 | JWT + bcryptjs |
| 持久化 | JSON 文件（`server/data/db.json`） |

## 目录结构

```
大作业/
├── client/            # 前端
│   ├── src/
│   │   ├── api/       # axios 封装 + 接口
│   │   ├── components/# 布局、路由守卫、图表
│   │   ├── pages/     # 登录/注册/看板/账单/预算
│   │   ├── store/     # Zustand auth store
│   │   └── types.ts   # 类型定义
│   └── vite.config.ts
└── server/            # 后端
    ├── server.js      # Express 应用（唯一后端文件）
    └── api/index.js   # Vercel Serverless 入口
```

## 本地启动

### 后端（端口 3001）

```powershell
cd server
npm install
npm start
```

### 前端（端口 5173）

```powershell
cd client
npm install
npm run dev
```

打开 http://localhost:5173 ，前端通过 Vite 代理把 `/api` 转发到 `http://localhost:3001`。

## 打包发布

```powershell
cd client
npm run build
```

产物输出到 `client/dist`，已做路由级代码分割 + 第三方库分包（react / antd / echarts 单独 chunk）。

## 线上部署（Vercel + Supabase）

后端已做成双模式：**本地无 `SUPABASE_URL` 时用 JSON 文件**；配置了 Supabase 环境变量后自动切到 PostgreSQL。前端和后端是两个 Vercel 项目。

### 0. 创建 Supabase 项目并建表

1. 到 [supabase.com](https://supabase.com) 用 GitHub 登录，新建一个 Project（免费档即可）。
2. 进入项目后，左侧 **SQL Editor** → New query，粘贴并执行 `server/schema.sql` 的全部内容（建 3 张表）。
3. 在 **Project Settings → API** 里复制两个值：
   - `Project URL`（形如 `https://xxxx.supabase.co`）→ 填到 `SUPABASE_URL`
   - `service_role` 的 key（**不是 anon key**，此 key 权限极高，只放后端，绝不进前端）→ 填到 `SUPABASE_SERVICE_ROLE_KEY`

### 1. 部署后端（Vercel）

- 在 Vercel 导入仓库，Root Directory 设为 `server`。
- 环境变量（Settings → Environment Variables）：
  - `JWT_SECRET`：任意随机长字符串
  - `SUPABASE_URL`：上面复制的 Project URL
  - `SUPABASE_SERVICE_ROLE_KEY`：上面复制的 service_role key

### 2. 部署前端（Vercel）

- 在 Vercel 导入仓库，Root Directory 设为 `client`，Framework 选 **Vite**。
- Build Command 默认 `npm run build`，Output Directory 为 `dist`。
- 环境变量：
  - `VITE_API_BASE_URL`：后端线上地址，形如 `https://your-api.vercel.app/api`

### 前端 API 地址适配

`client/src/api/client.ts` 已支持环境变量，本地走 Vite 代理、线上走 `VITE_API_BASE_URL`：

```ts
baseURL: import.meta.env.VITE_API_BASE_URL || '/api'
```

## 后端接口

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/api/auth/register` | 注册 |
| POST | `/api/auth/login` | 登录 |
| GET | `/api/auth/me` | 当前用户 |
| POST | `/api/transactions` | 新增账单 |
| GET | `/api/transactions` | 账单列表（month/type/category/keyword 筛选） |
| PUT | `/api/transactions/:id` | 更新账单 |
| DELETE | `/api/transactions/:id` | 删除账单 |
| GET | `/api/budgets` | 查询预算 |
| PUT | `/api/budgets/:month` | 设置月度预算 |
| GET | `/api/stats/summary` | 统计汇总 |

所有业务接口（除注册/登录）均需 `Authorization: Bearer <token>`。

## 安全测试要点

本项目内置以下安全措施，可在报告中展开说明：

1. **认证鉴权**：JWT 过期（7 天）、篡改 token、无 token 访问均返回 401。
2. **密码安全**：bcryptjs 加盐哈希存储，明文密码绝不落库。
3. **越权防护**：所有账单/预算操作都按 `userId` 过滤，无法访问他人数据。
4. **输入校验**：金额、日期格式、分类、用户名/密码长度均在服务端二次校验。
5. **XSS 防护**：React 默认转义文本输出，备注长度限制 200 字符。
6. **CORS**：生产环境应限制为前端域名（当前为开发方便放开）。
7. **信息隐藏**：`app.disable('x-powered-by')` 隐藏框架指纹。

## 知识点覆盖

- React：函数组件、Hooks、受控组件、条件渲染、列表渲染、Context
- 状态管理：Zustand + TanStack Query（服务端缓存、失效刷新）
- 路由：懒加载、嵌套路由、路由守卫、重定向
- 表单：Ant Design Form 校验、回显、提交
- 数据流：axios 拦截器统一鉴权头与 401 处理
- 性能优化：React.lazy 代码分割、manualChunks 分包
- 工程化：Vite 打包、TypeScript、环境变量
- 部署：Vercel 前后端分离部署、HTTPS
- 安全：JWT、bcrypt、越权、输入校验、XSS
