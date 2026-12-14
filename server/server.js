const express = require("express");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = Number(process.env.PORT || 3001);
const JWT_SECRET = process.env.JWT_SECRET || "pocket-ledger-dev-secret";

app.use(
  cors({
    origin: true, // 允许所有来源（课程作业演示用；生产可收紧为前端域名）
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    credentials: false,
  })
);
app.options("*", cors()); // 显式处理预检请求
app.use(express.json());
app.disable("x-powered-by");

/* ==================================================================
 * 数据访问层：本地用 JSON 文件，线上（配置了 SUPABASE_URL）用 Supabase。
 * 两种实现暴露同一套 store 接口，路由处理器无需关心后端存储。
 * ================================================================== */
function createStore() {
  if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return createSupabaseStore();
  }
  return createFileStore();
}

/* ---------- 本地 JSON 文件实现 ---------- */
function createFileStore() {
  const DATA_DIR = path.join(__dirname, "data");
  const DB_FILE = path.join(DATA_DIR, "db.json");

  function load() {
    if (!fs.existsSync(DB_FILE)) return { users: [], transactions: [], budgets: [] };
    try {
      return JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
    } catch {
      return { users: [], transactions: [], budgets: [] };
    }
  }
  function save(db) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
  }

  return {
    async findUserByUsername(username) {
      return load().users.find((u) => u.username === username) || null;
    },
    async findUserById(id) {
      return load().users.find((u) => u.id === id) || null;
    },
    async createUser(user) {
      const db = load();
      db.users.push(user);
      save(db);
      return user;
    },
    async listTransactions(userId, q = {}) {
      let list = load()
        .transactions.filter((t) => t.userId === userId)
        .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
      if (q.month) list = list.filter((t) => t.date.startsWith(q.month));
      if (q.type) list = list.filter((t) => t.type === q.type);
      if (q.category) list = list.filter((t) => t.category === q.category);
      if (q.keyword) {
        const k = q.keyword.toLowerCase();
        list = list.filter(
          (t) =>
            t.note.toLowerCase().includes(k) || t.category.toLowerCase().includes(k)
        );
      }
      return list.map(toApiTransaction);
    },
    async createTransaction(tx) {
      const db = load();
      db.transactions.push(tx);
      save(db);
      return tx;
    },
    async updateTransaction(id, userId, data) {
      const db = load();
      const tx = db.transactions.find((t) => t.id === id && t.userId === userId);
      if (!tx) return null;
      Object.assign(tx, data);
      save(db);
      return tx;
    },
    async deleteTransaction(id, userId) {
      const db = load();
      const idx = db.transactions.findIndex((t) => t.id === id && t.userId === userId);
      if (idx === -1) return false;
      db.transactions.splice(idx, 1);
      save(db);
      return true;
    },
    async listBudgets(userId, month) {
      let list = load().budgets.filter((b) => b.userId === userId);
      if (month) list = list.filter((b) => b.month === month);
      return list.map(toApiBudget);
    },
    async upsertBudget(userId, month, limit) {
      const db = load();
      let b = db.budgets.find((x) => x.userId === userId && x.month === month);
      if (b) {
        b.limit = limit;
      } else {
        b = { id: genId(), userId, month, limit };
        db.budgets.push(b);
      }
      save(db);
      return toApiBudget(b);
    },
  };
}

/* ---------- Supabase（PostgreSQL）实现 ---------- */
function createSupabaseStore() {
  const { createClient } = require("@supabase/supabase-js");
  const sb = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { persistSession: false } }
  );

  async function single(promise) {
    const { data, error } = await promise;
    if (error) {
      // PostgREST 0 rows 错误码，按未找到处理
      if (error.code === "PGRST116") return null;
      throw error;
    }
    return data;
  }

  return {
    async findUserByUsername(username) {
      return single(sb.from("users").select("*").eq("username", username).single());
    },
    async findUserById(id) {
      return single(sb.from("users").select("*").eq("id", id).single());
    },
    async createUser(user) {
      const { data, error } = await sb
        .from("users")
        .insert({
          id: user.id,
          username: user.username,
          password: user.password,
          created_at: user.createdAt,
        })
        .select()
        .single();
      if (error) throw error;
      return fromDbUser(data);
    },
    async listTransactions(userId, q = {}) {
      let query = sb
        .from("transactions")
        .select("*")
        .eq("user_id", userId)
        .order("date", { ascending: false })
        .order("created_at", { ascending: false });
      if (q.month) query = query.ilike("date", `${q.month}%`);
      if (q.type) query = query.eq("type", q.type);
      if (q.category) query = query.eq("category", q.category);
      if (q.keyword) {
        const k = escapeLike(q.keyword.toLowerCase());
        query = query.or(`note.ilike.%${k}%,category.ilike.%${k}%`);
      }
      const { data, error } = await query;
      if (error) throw error;
      return (data || []).map(toApiTransaction);
    },
    async createTransaction(tx) {
      const { data, error } = await sb
        .from("transactions")
        .insert({
          id: tx.id,
          user_id: tx.userId,
          type: tx.type,
          amount: tx.amount,
          category: tx.category,
          note: tx.note,
          date: tx.date,
          created_at: tx.createdAt,
        })
        .select()
        .single();
      if (error) throw error;
      return toApiTransaction(data);
    },
    async updateTransaction(id, userId, patch) {
      const { data, error } = await sb
        .from("transactions")
        .update({
          type: patch.type,
          amount: patch.amount,
          category: patch.category,
          note: patch.note,
          date: patch.date,
        })
        .eq("id", id)
        .eq("user_id", userId)
        .select()
        .single();
      if (error) {
        if (error.code === "PGRST116") return null;
        throw error;
      }
      return toApiTransaction(data);
    },
    async deleteTransaction(id, userId) {
      const { error } = await sb
        .from("transactions")
        .delete()
        .eq("id", id)
        .eq("user_id", userId);
      if (error) throw error;
      return true;
    },
    async listBudgets(userId, month) {
      let query = sb.from("budgets").select("*").eq("user_id", userId);
      if (month) query = query.eq("month", month);
      const { data, error } = await query;
      if (error) throw error;
      return (data || []).map(toApiBudget);
    },
    async upsertBudget(userId, month, limit) {
      const { data, error } = await sb
        .from("budgets")
        .upsert({ user_id: userId, month, budget_limit: limit }, { onConflict: "user_id,month" })
        .select()
        .single();
      if (error) throw error;
      return toApiBudget(data);
    },
  };
}

/* ---------- 记录映射与工具 ---------- */
function genId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function fromDbUser(u) {
  return { id: u.id, username: u.username, password: u.password, createdAt: u.created_at };
}

function toApiTransaction(t) {
  return {
    id: t.id,
    type: t.type,
    amount: Number(t.amount),
    category: t.category,
    note: t.note || "",
    date: t.date,
    createdAt: t.createdAt || t.created_at,
  };
}

function toApiBudget(b) {
  return { id: b.id, month: b.month, limit: Number(b.limit ?? b.budget_limit ?? 0) };
}

function toPublicUser(u) {
  return { id: u.id, username: u.username, createdAt: u.createdAt };
}

function escapeLike(s) {
  return s.replace(/[\\%_]/g, (c) => "\\" + c);
}

/* ==================================================================
 * 业务逻辑（与存储无关）
 * ================================================================== */
const store = createStore();

/* ---------- 鉴权中间件 ---------- */
function authRequired(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return res.status(401).json({ message: "未登录" });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ message: "登录已过期，请重新登录" });
  }
}

function sign(user) {
  return jwt.sign({ id: user.id, username: user.username }, JWT_SECRET, {
    expiresIn: "7d",
  });
}

/* ---------- 认证 ---------- */
app.post("/api/auth/register", async (req, res, next) => {
  try {
    const { username, password } = req.body || {};
    if (typeof username !== "string" || typeof password !== "string") {
      return res.status(400).json({ message: "参数不合法" });
    }
    const name = username.trim();
    if (name.length < 3 || name.length > 20) {
      return res.status(400).json({ message: "用户名需为 3-20 个字符" });
    }
    if (password.length < 6 || password.length > 64) {
      return res.status(400).json({ message: "密码需为 6-64 个字符" });
    }

    const exists = await store.findUserByUsername(name);
    if (exists) return res.status(409).json({ message: "用户名已存在" });

    const user = await store.createUser({
      id: genId(),
      username: name,
      password: bcrypt.hashSync(password, 10),
      createdAt: new Date().toISOString(),
    });

    return res.status(201).json({ token: sign(user), user: toPublicUser(user) });
  } catch (e) {
    next(e);
  }
});

app.post("/api/auth/login", async (req, res, next) => {
  try {
    const { username, password } = req.body || {};
    const user = await store.findUserByUsername((username || "").trim());
    if (!user || !bcrypt.compareSync(password || "", user.password)) {
      return res.status(401).json({ message: "用户名或密码错误" });
    }
    return res.json({ token: sign(user), user: toPublicUser(user) });
  } catch (e) {
    next(e);
  }
});

app.get("/api/auth/me", authRequired, async (req, res, next) => {
  try {
    const user = await store.findUserById(req.user.id);
    if (!user) return res.status(404).json({ message: "用户不存在" });
    return res.json(toPublicUser(user));
  } catch (e) {
    next(e);
  }
});

/* ---------- 账单 CRUD ---------- */
app.post("/api/transactions", authRequired, async (req, res, next) => {
  try {
    const { type, amount, category, note, date } = req.body || {};
    const err = validateTransaction({ type, amount, category, note, date });
    if (err) return res.status(400).json({ message: err });

    const tx = await store.createTransaction({
      id: genId(),
      userId: req.user.id,
      type,
      amount: Number(amount),
      category: String(category).trim(),
      note: String(note || "").trim().slice(0, 200),
      date: String(date),
      createdAt: new Date().toISOString(),
    });
    return res.status(201).json(tx);
  } catch (e) {
    next(e);
  }
});

app.get("/api/transactions", authRequired, async (req, res, next) => {
  try {
    const { month, type, category, keyword } = req.query;
    const list = await store.listTransactions(req.user.id, {
      month, type, category, keyword,
    });
    return res.json(list);
  } catch (e) {
    next(e);
  }
});

app.put("/api/transactions/:id", authRequired, async (req, res, next) => {
  try {
    const { type, amount, category, note, date } = req.body || {};
    const err = validateTransaction({ type, amount, category, note, date });
    if (err) return res.status(400).json({ message: err });

    const tx = await store.updateTransaction(req.params.id, req.user.id, {
      type,
      amount: Number(amount),
      category: String(category).trim(),
      note: String(note || "").trim().slice(0, 200),
      date: String(date),
    });
    if (!tx) return res.status(404).json({ message: "账单不存在" });
    return res.json(tx);
  } catch (e) {
    next(e);
  }
});

app.delete("/api/transactions/:id", authRequired, async (req, res, next) => {
  try {
    const ok = await store.deleteTransaction(req.params.id, req.user.id);
    if (!ok) return res.status(404).json({ message: "账单不存在" });
    return res.status(204).end();
  } catch (e) {
    next(e);
  }
});

function validateTransaction({ type, amount, category, note, date }) {
  if (type !== "income" && type !== "expense") return "收支类型不合法";
  const n = Number(amount);
  if (!Number.isFinite(n) || n <= 0) return "金额需为大于 0 的数字";
  if (typeof category !== "string" || !category.trim()) return "分类不能为空";
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date))
    return "日期格式应为 YYYY-MM-DD";
  if (note && String(note).length > 200) return "备注过长";
  return null;
}

/* ---------- 预算 ---------- */
app.get("/api/budgets", authRequired, async (req, res, next) => {
  try {
    const { month } = req.query;
    const list = await store.listBudgets(req.user.id, month);
    return res.json(list);
  } catch (e) {
    next(e);
  }
});

app.put("/api/budgets/:month", authRequired, async (req, res, next) => {
  try {
    const month = req.params.month;
    if (!/^\d{4}-\d{2}$/.test(month))
      return res.status(400).json({ message: "月份格式应为 YYYY-MM" });
    const { limit } = req.body || {};
    const n = Number(limit);
    if (!Number.isFinite(n) || n < 0)
      return res.status(400).json({ message: "预算金额不合法" });

    const budget = await store.upsertBudget(req.user.id, month, n);
    return res.json(budget);
  } catch (e) {
    next(e);
  }
});

/* ---------- 统计 ---------- */
app.get("/api/stats/summary", authRequired, async (req, res, next) => {
  try {
    const month = String(req.query.month || "");
    const txs = await store.listTransactions(req.user.id, { month });

    let income = 0;
    let expense = 0;
    const byCategory = {};
    for (const t of txs) {
      if (t.type === "income") income += t.amount;
      else {
        expense += t.amount;
        byCategory[t.category] = (byCategory[t.category] || 0) + t.amount;
      }
    }
    const categoryBreakdown = Object.entries(byCategory)
      .map(([name, value]) => ({ name, value: Number(value.toFixed(2)) }))
      .sort((a, b) => b.value - a.value);

    return res.json({
      income: Number(income.toFixed(2)),
      expense: Number(expense.toFixed(2)),
      balance: Number((income - expense).toFixed(2)),
      count: txs.length,
      categoryBreakdown,
    });
  } catch (e) {
    next(e);
  }
});

/* ---------- 兜底 & 启动 ---------- */
app.use((req, res) => res.status(404).json({ message: "接口不存在" }));

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ message: "服务器内部错误" });
});

if (require.main === module) {
  app.listen(PORT, () => console.log(`后端已启动: http://localhost:${PORT}`));
}

module.exports = app;
