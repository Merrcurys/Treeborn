import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";
import {
  randomBytes,
  randomUUID,
  createHash,
  scrypt,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import { createReadStream, readdirSync, statSync } from "node:fs";
import { extname } from "node:path";

process.umask(0o077);
const db = new DatabaseSync(
  (process.env.DATA_DIR || "/data") + "/treeborn.sqlite",
);
db.exec(
  "PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;",
);
db.exec(`
 CREATE TABLE IF NOT EXISTS trees(
 id TEXT PRIMARY KEY, title TEXT NOT NULL, people INTEGER DEFAULT 0,
 rev INTEGER DEFAULT 0, data BLOB, backup BLOB);
 CREATE TABLE IF NOT EXISTS users(
 id TEXT PRIMARY KEY, login TEXT UNIQUE NOT NULL, hash TEXT NOT NULL,
 role TEXT NOT NULL, tree TEXT REFERENCES trees(id) ON DELETE CASCADE,
 person TEXT, enabled INTEGER DEFAULT 1, lastLogin INTEGER, UNIQUE(tree,person));
 CREATE TABLE IF NOT EXISTS sessions(
 token TEXT PRIMARY KEY, user TEXT REFERENCES users(id) ON DELETE CASCADE,
 expires INTEGER NOT NULL, seen INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS admin_profiles(
 tree TEXT PRIMARY KEY REFERENCES trees(id) ON DELETE CASCADE,
 person TEXT NOT NULL);
`);
const one = (sql, ...args) => db.prepare(sql).get(...args);
const run = (sql, ...args) => db.prepare(sql).run(...args);
const all = (sql, ...args) => db.prepare(sql).all(...args);
const secret = () => randomBytes(18).toString("base64url");
const digest = (value) => createHash("sha256").update(value).digest("hex");
async function hash(password, salt = secret()) {
  const key = await promisify(scrypt)(password, salt, 32, {
    N: 32768,
    r: 8,
    p: 3,
    maxmem: 64 * 1024 * 1024,
  });
  return salt + "." + key.toString("hex");
}
if (process.argv[2] === "reset-admin") {
  const password = secret();
  run(
    "INSERT INTO users(id,login,hash,role) VALUES('admin','admin',?,'admin') ON CONFLICT(id) DO UPDATE SET hash=excluded.hash",
    await hash(password),
  );
  run("DELETE FROM sessions WHERE user='admin'");
  console.log("admin / " + password);
  process.exit(0);
}
if (!one("SELECT id FROM trees LIMIT 1"))
  run("INSERT INTO trees(id,title) VALUES(?,?)", randomUUID(), "Моё дерево");

function check(ok, status = 400, message = "Некорректный запрос") {
  if (!ok) throw Object.assign(new Error(message), { status });
}
async function body(req, limit = 4096) {
  const parts = [];
  let size = 0;
  for await (const part of req) {
    size += part.length;
    check(size <= limit, 413, "Превышен размер запроса");
    parts.push(part);
  }
  return Buffer.concat(parts);
}
function parse(bytes) {
  try {
    return JSON.parse(bytes.toString());
  } catch {
    check(false);
  }
}
async function json(req) {
  const value = parse(await body(req));
  check(value && typeof value === "object");
  return value;
}
// Первая строка содержит опись и данные дерева, далее идут байты вложений.
function manifest(data) {
  if (!data) return { tree: { title: "Моё дерево", people: [], families: [] } };
  const end = data.indexOf(10);
  check(end > 0);
  const { tree, files } = parse(Buffer.from(data.buffer, data.byteOffset, end));
  check(
    typeof tree?.title === "string" &&
      Array.isArray(tree.people) &&
      Array.isArray(tree.families) &&
      Array.isArray(files),
  );
  const ids = new Set();
  for (const p of tree.people) {
    check(
      p?.id &&
        !ids.has(p.id) &&
        Array.isArray(p.files) &&
        ["id", "name", "last", "sex", "born", "died", "place", "note"].every(
          (key) => typeof p[key] === "string",
        ),
    );
    ids.add(p.id);
  }
  for (const family of tree.families) {
    check(
      Array.isArray(family?.parents) &&
        Array.isArray(family.children) &&
        [...family.parents, ...family.children].every((id) => ids.has(id)),
    );
  }
  const paths = new Set();
  let size = end + 1;
  for (const entry of files) {
    check(
      typeof entry?.[0] === "string" &&
        entry[0].startsWith("media/") &&
        Number.isSafeInteger(entry[1]) &&
        entry[1] >= 0,
    );
    check(!paths.has(entry[0]));
    paths.add(entry[0]);
    size += entry[1];
  }
  const hasFile = (f) => paths.has(f?.path);
  check(
    tree.people.every((p) => p.files.every(hasFile)) &&
      Object.values(tree.linkedFiles ?? {}).every(hasFile),
  );
  check(size === data.length);
  return { tree };
}
const attempts = new Map();
let verifying = 0;
const dummy = await hash(secret());
function normalizeLogin(value) {
  check(typeof value === "string");
  return value.trim().normalize("NFC").toLowerCase();
}
function validatePassword(password) {
  check(
    typeof password === "string" &&
      [...password].length >= 15 &&
      [...password].length <= 128 &&
      password.trim() &&
      !/[\r\n]/.test(password),
    400,
    "Пароль должен содержать от 15 до 128 символов без переноса строки",
  );
}
async function verify(name, password, message) {
  check(typeof password === "string");
  const now = Date.now();
  for (const [k, v] of attempts) if (v.until <= now) attempts.delete(k);
  const key = digest(name);
  const rate = attempts.get(key) || { count: 0, until: now + 60000 };
  check(
    ++rate.count <= 8 && verifying < 3 && attempts.size < 2000,
    429,
    "Слишком много попыток. Повторите через минуту.",
  );
  attempts.set(key, rate);
  const account = one("SELECT * FROM users WHERE login=? AND enabled=1", name);
  const expected = account?.hash || dummy;
  verifying++;
  try {
    const actual = await hash(password, expected.split(".")[0]);
    check(
      timingSafeEqual(Buffer.from(actual), Buffer.from(expected)) &&
        account &&
        one(
          "SELECT id FROM users WHERE id=? AND enabled=1 AND hash=?",
          account.id,
          expected,
        ),
      message ? 403 : 401,
      message || "Неверный логин или пароль",
    );
  } finally {
    verifying--;
  }
  attempts.delete(key);
  return account;
}
async function login(req, res) {
  const input = await json(req);
  const account = await verify(normalizeLogin(input.login), input.password);
  const now = Date.now();
  const token = secret() + secret();
  run("DELETE FROM sessions WHERE expires<=?", now);
  run(
    "INSERT INTO sessions VALUES(?,?,?,?)",
    digest(token),
    account.id,
    now + 43200000,
    now,
  );
  run("UPDATE users SET lastLogin=? WHERE id=?", now, account.id);
  cookie(res, token);
  return { ok: true };
}
function cookie(res, token) {
  res.setHeader(
    "Set-Cookie",
    "treeborn=" +
      token +
      "; Path=/; HttpOnly; SameSite=Strict; Max-Age=" +
      (token ? 43200 : 0) +
      (process.env.COOKIE_SECURE === "1" ? "; Secure" : ""),
  );
}
function session(req) {
  const token = digest(
    req.headers.cookie?.match(/(?:^|;\s*)treeborn=([\w-]+)/)?.[1] || "",
  );
  const user = one(
    "SELECT u.id,login,role,tree,person FROM users u JOIN sessions s ON s.user=u.id WHERE token=? AND expires>? AND enabled=1",
    token,
    Date.now(),
  );
  check(
    user && (!req.headers["x-account"] || req.headers["x-account"] === user.id),
    401,
    "Войдите снова",
  );
  return { user, token };
}
function invalidate(id) {
  run("DELETE FROM sessions WHERE user=?", id);
}
function checkCard(tree, person) {
  check(typeof tree === "string" && typeof person === "string");
  const row = one("SELECT data FROM trees WHERE id=?", tree);
  check(
    row &&
      (!person || manifest(row.data).tree.people.some((p) => p.id === person)),
    400,
    "Карточка не найдена. Обновите дерево.",
  );
  check(
    !person ||
      !one("SELECT id FROM users WHERE tree=? AND person=?", tree, person),
    409,
    "У этой карточки уже есть аккаунт",
  );
}
function adminPerson(tree) {
  return one("SELECT person FROM admin_profiles WHERE tree=?", tree)?.person;
}
async function profile(req, token) {
  const { action, tree, person, current, password } = await json(req);
  if (action === "link") {
    session(req);
    checkCard(tree, person);
    if (person)
      run(
        "INSERT INTO admin_profiles VALUES(?,?) ON CONFLICT(tree) DO UPDATE SET person=excluded.person",
        tree,
        person,
      );
    else run("DELETE FROM admin_profiles WHERE tree=?", tree);
    return { ok: true };
  }
  check(action === "password");
  validatePassword(password);
  await verify("admin", current, "Неверный текущий пароль");
  check(current !== password, 400, "Новый пароль совпадает с текущим");
  const encoded = await hash(password);
  session(req);
  run("UPDATE users SET hash=? WHERE id='admin'", encoded);
  run("DELETE FROM sessions WHERE user='admin' AND token<>?", token);
  return { ok: true };
}
async function accounts(req, path) {
  if (req.method === "GET" && path === "/api/users") {
    return all(
      "SELECT u.id,login,role,tree,person,enabled,lastLogin,title,MAX(s.seen) AS seen FROM users u LEFT JOIN trees t ON t.id=u.tree LEFT JOIN sessions s ON s.user=u.id AND s.expires>? GROUP BY u.id ORDER BY login",
      Date.now(),
    );
  }
  check(req.method === "POST" && path === "/api/users");
  const input = await json(req);
  const { id, action, role, tree, person = "" } = input;
  session(req);
  const valid = ["reader", "editor"].includes(role);
  if (action === "create" || action === "reset") {
    const create = action === "create";
    const current =
      !create &&
      typeof id === "string" &&
      id !== "admin" &&
      one("SELECT login FROM users WHERE id=?", id);
    check(create ? valid : current);
    const password = input.password === undefined ? secret() : input.password;
    const login =
      input.login === undefined
        ? create
          ? "user-" + randomBytes(6).toString("hex")
          : current.login
        : normalizeLogin(input.login);
    check(
      /^[\p{L}\p{N}._@+-]{1,64}$/u.test(login),
      400,
      "Логин — до 64 букв, цифр или знаков . _ @ + -",
    );
    validatePassword(password);
    const encoded = await hash(password);
    session(req);
    const owner = one("SELECT id FROM users WHERE login=?", login);
    check(!owner || (!create && owner.id === id), 409, "Этот логин уже занят");
    if (!create) {
      check(
        run("UPDATE users SET login=?, hash=? WHERE id=?", login, encoded, id)
          .changes,
      );
      invalidate(id);
      return { login, password };
    }
    checkCard(tree, person);
    check(
      !person || adminPerson(tree) !== person,
      409,
      "Это карточка администратора",
    );
    run(
      "INSERT INTO users(id,login,hash,role,tree,person) VALUES(?,?,?,?,?,?)",
      randomUUID(),
      login,
      encoded,
      role,
      tree,
      person || null,
    );
    return { login, password };
  }
  check(typeof id === "string" && id !== "admin");
  const current = one("SELECT login FROM users WHERE id=?", id);
  check(current);
  if (action === "role" && valid)
    run("UPDATE users SET role=? WHERE id=?", role, id);
  else if (action === "disable" || action === "enable")
    run(
      "UPDATE users SET enabled=? WHERE id=?",
      Number(action === "enable"),
      id,
    );
  else check(false);
  invalidate(id);
  return { ok: true };
}
async function api(req, res, path) {
  check(req.headers["x-treeborn"] === "1", 403, "Доступ запрещён");
  const method = req.method;
  if (path === "/api/login" && method === "POST") return login(req, res);
  const { user, token } = session(req);
  const admin = user.role === "admin";
  if (path === "/api/session" && method === "GET") {
    run("UPDATE sessions SET seen=? WHERE token=?", Date.now(), token);
    return user;
  }
  if (path === "/api/logout" && method === "POST") {
    run("DELETE FROM sessions WHERE token=?", token);
    cookie(res, "");
    return { ok: true };
  }
  if (path === "/api/users") {
    check(admin, 403, "Только для администратора");
    return accounts(req, path);
  }
  if (path === "/api/profile" && method === "POST") {
    check(admin, 403, "Только для администратора");
    return profile(req, token);
  }
  if (path === "/api/trees" && method === "GET")
    return all(
      "SELECT id,title,people AS count FROM trees WHERE ? OR id=? ORDER BY rowid",
      Number(admin),
      user.tree,
    );
  const create = path === "/api/trees" && method === "POST";
  const match = path.match(/^\/api\/trees\/([\da-f-]+)(\/backup)?$/);
  check(create || match, 404);
  const id = create ? randomUUID() : match[1];
  check(admin || user.tree === id, 403, "Нет доступа к дереву");
  if (method === "GET") {
    const backup = !!match[2];
    check(!backup || admin, 403);
    const row = one(
      "SELECT rev,backup IS NOT NULL AS saved," +
        (backup ? "backup" : "data") +
        " AS bytes FROM trees WHERE id=?",
      id,
    );
    check(row, 404, "Дерево удалено");
    res.setHeader("X-Revision", row.rev);
    if (admin && !backup)
      res.setHeader("X-Profile", encodeURIComponent(adminPerson(id) || ""));
    res.setHeader("X-Backup", row.saved);
    res.setHeader("Content-Type", "application/octet-stream");
    return row.bytes || Buffer.alloc(0);
  }
  check(
    admin || (user.role === "editor" && method === "PUT"),
    403,
    "Недостаточно прав",
  );
  check(!match?.[2]);
  const rev = Number(req.headers["x-revision"]);
  const conflict =
    "Дерево изменено другим пользователем. Сохраните свои правки в ZIP и обновите страницу.";
  if (method === "DELETE") {
    check(
      one("SELECT rev FROM trees WHERE id=?", id)?.rev === rev,
      409,
      conflict,
    );
    db.exec("BEGIN IMMEDIATE");
    try {
      run("DELETE FROM trees WHERE id=?", id);
      if (!one("SELECT id FROM trees LIMIT 1"))
        run(
          "INSERT INTO trees(id,title) VALUES(?,?)",
          randomUUID(),
          "Моё дерево",
        );
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
    return { ok: true };
  }
  check(create || method === "PUT");
  const bytes = await body(req, 512 * 1024 * 1024);
  session(req);
  const { tree } = manifest(bytes);
  if (create) {
    run(
      "INSERT INTO trees(id,title,people,data,rev) VALUES(?,?,?,?,1)",
      id,
      tree.title,
      tree.people.length,
      bytes,
    );
    return { id, rev: 1 };
  }
  const replace = req.headers["x-replace"] === "1";
  check(!replace || admin, 403);
  if (!admin) {
    const current = one("SELECT title,rev FROM trees WHERE id=?", id);
    check(current?.rev === rev, 409, conflict);
    check(
      tree.title === current.title,
      403,
      "Переименовать дерево может только администратор",
    );
  }
  db.exec("BEGIN IMMEDIATE");
  try {
    check(
      run(
        "UPDATE trees SET title=?,people=?,backup=CASE WHEN ? THEN COALESCE(data,zeroblob(0)) ELSE backup END,data=?,rev=rev+1 WHERE id=? AND rev=?",
        tree.title,
        tree.people.length,
        Number(replace),
        bytes,
        id,
        rev,
      ).changes,
      409,
      conflict,
    );
    const ids = new Set(tree.people.map((p) => p.id));
    if (replace || !ids.has(adminPerson(id)))
      run("DELETE FROM admin_profiles WHERE tree=?", id);
    if (replace) {
      run(
        "DELETE FROM sessions WHERE user IN (SELECT id FROM users WHERE tree=?)",
        id,
      );
      run("UPDATE users SET enabled=0 WHERE tree=?", id);
    }
    for (const u of all(
      "SELECT id,person FROM users WHERE tree=? AND person IS NOT NULL",
      id,
    )) {
      if (replace || !ids.has(u.person)) {
        run("UPDATE users SET person=NULL,enabled=0 WHERE id=?", u.id);
        invalidate(u.id);
      }
    }
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  return { id, rev: rev + 1 };
}
const root = process.env.WEB_DIR || "build";
const files = new Set(
  readdirSync(root, { recursive: true }).map(
    (f) => "/" + f.replaceAll("\\", "/"),
  ),
);
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".wasm": "application/wasm",
  ".json": "application/json",
  ".geojson": "application/geo+json",
};
createServer(async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader(
    "Content-Security-Policy",
    "frame-ancestors 'none'; object-src 'none'; base-uri 'none'",
  );
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  try {
    const path = req.url.split("?")[0];
    if (path.startsWith("/api/")) {
      const result = await api(req, res, path);
      res.end(result instanceof Uint8Array ? result : JSON.stringify(result));
      return;
    }
    const file = path === "/" ? "/index.html" : path;
    check(
      ["HEAD", "GET"].includes(req.method) &&
        files.has(file) &&
        statSync(root + file).isFile(),
      404,
    );
    res.setHeader(
      "Content-Type",
      types[extname(file)] || "application/octet-stream",
    );
    if (file.startsWith("/_app/immutable/"))
      res.setHeader("Cache-Control", "public,max-age=31536000,immutable");
    createReadStream(root + file)
      .on("error", () => res.destroy())
      .pipe(res);
  } catch (e) {
    res.statusCode = e.status || 500;
    if (!e.status) console.error(e.code || e.name);
    res.end(JSON.stringify({ error: e.status ? e.message : "Ошибка сервера" }));
  }
}).listen(Number(process.env.PORT || 8080), process.env.HOST || "0.0.0.0");
