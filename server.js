const express = require("express");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const app = express();
const PORT = process.env.PORT || 3000;
const BOT_TOKEN = process.env.BOT_TOKEN || "";
const DB_FILE = path.join(__dirname, "players.json");

app.use(express.json({ limit: "30kb" }));
app.use(express.static(path.join(__dirname, "public")));

function readDb() {
  try { return JSON.parse(fs.readFileSync(DB_FILE, "utf8")); }
  catch { return {}; }
}
function writeDb(db) {
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}

// Verify Telegram Mini App initData. Set BOT_TOKEN only in your hosting provider's
// private environment variables. Never put it in public HTML or share it.
function verifyTelegramInitData(initData) {
  if (!BOT_TOKEN) return null;
  if (!initData || typeof initData !== "string") return null;
  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  if (!hash) return null;
  params.delete("hash");
  const dataCheckString = [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`).join("\n");
  const secretKey = crypto.createHmac("sha256", "WebAppData").update(BOT_TOKEN).digest();
  const calculated = crypto.createHmac("sha256", secretKey).update(dataCheckString).digest("hex");
  const a = Buffer.from(hash, "hex");
  const b = Buffer.from(calculated, "hex");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  const authDate = Number(params.get("auth_date") || 0);
  if (!authDate || Math.abs(Date.now()/1000 - authDate) > 86400) return null;
  try {
    const user = JSON.parse(params.get("user") || "{}");
    if (!user.id) return null;
    return { id: String(user.id), first_name: user.first_name || "Player",
             username: user.username || "" };
  } catch { return null; }
}

function playerFor(db, user) {
  const now = Date.now();
  if (!db[user.id]) {
    db[user.id] = {
      id: user.id, name: user.first_name, username: user.username,
      points: 0, level: 1, createdAt: now, lastClaimAt: 0,
      lastDailyAt: 0, missions: {}, totalMined: 0
    };
  }
  return db[user.id];
}
function levelFor(player) {
  const days = Math.floor((Date.now() - player.createdAt) / 86400000);
  // 500 levels paced over 180 days; level increases gradually with activity.
  const timeCap = Math.min(500, 1 + Math.floor(days * 499 / 180));
  return Math.min(timeCap, 1 + Math.floor(player.totalMined / 100));
}
function getUser(req) {
  const user = verifyTelegramInitData(req.get("x-telegram-init-data") || "");
  return user;
}

app.get("/api/me", (req, res) => {
  const user = getUser(req);
  if (!user) return res.status(401).json({ error: "Open this game from its Telegram bot." });
  const db = readDb(); const p = playerFor(db, user);
  p.level = levelFor(p); writeDb(db);
  res.json({ player: p, maxLevel: 500, durationDays: 180 });
});

app.post("/api/mine", (req, res) => {
  const user = getUser(req);
  if (!user) return res.status(401).json({ error: "Telegram verification failed." });
  const db = readDb(); const p = playerFor(db, user);
  const now = Date.now();
  if (now - p.lastClaimAt < 10000) return res.status(429).json({ error: "Please wait a few seconds." });
  p.points += 10; p.totalMined += 10; p.lastClaimAt = now;
  p.level = levelFor(p); writeDb(db);
  res.json({ points: p.points, level: p.level, earned: 10 });
});

app.post("/api/daily", (req, res) => {
  const user = getUser(req);
  if (!user) return res.status(401).json({ error: "Telegram verification failed." });
  const db = readDb(); const p = playerFor(db, user);
  const now = Date.now();
  if (now - p.lastDailyAt < 86400000) return res.status(429).json({ error: "Daily reward already claimed." });
  p.points += 100; p.lastDailyAt = now; p.level = levelFor(p); writeDb(db);
  res.json({ points: p.points, level: p.level, earned: 100 });
});

app.get("/api/leaderboard", (req, res) => {
  const db = readDb();
  const players = Object.values(db).sort((a,b) => b.points - a.points).slice(0, 20)
    .map((p, i) => ({ rank: i+1, name: p.name, points: p.points, level: p.level }));
  res.json({ players });
});

app.get("*", (req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));

app.listen(PORT, () => console.log(`Natraj Adventure server running on port ${PORT}`));
