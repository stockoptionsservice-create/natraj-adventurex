
const express = require("express");
const path = require("path");
const crypto = require("crypto");
const fs = require("fs");
const { createClient } = require("@supabase/supabase-js");

const app = express();
const PORT = process.env.PORT || 3000;
const BOT_TOKEN = process.env.BOT_TOKEN || "";
const DB_FILE = path.join(__dirname, "players.json");

if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY) {
  throw new Error("Missing Supabase environment variables");
}

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SECRET_KEY
);

app.use(express.json({ limit: "30kb" }));
app.use(express.static(path.join(__dirname, "public")));

function verifyTelegramInitData(initData) {
  if (!BOT_TOKEN || !initData) return null;

  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  if (!hash) return null;

  params.delete("hash");

  const checkString = [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join("\n");

  const secret = crypto
    .createHmac("sha256", "WebAppData")
    .update(BOT_TOKEN)
    .digest();

  const calculated = crypto
    .createHmac("sha256", secret)
    .update(checkString)
    .digest("hex");

  const a = Buffer.from(hash, "hex");
  const b = Buffer.from(calculated, "hex");

  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  const authDate = Number(params.get("auth_date") || 0);
  if (!authDate || Date.now() / 1000 - authDate > 86400) return null;

  try {
    const user = JSON.parse(params.get("user") || "{}");
    if (!user.id) return null;

    return {
      id: String(user.id),
      first_name: user.first_name || "Player",
      username: user.username || ""
    };
  } catch {
    return null;
  }
}

function getUser(req) {
  return verifyTelegramInitData(
    req.get("x-telegram-init-data") || ""
  );
}

function levelFor(player) {
  const createdAt = new Date(player.created_at).getTime();
  const days = Math.max(
    0,
    Math.floor((Date.now() - createdAt) / 86400000)
  );
  const timeCap = Math.min(500, 1 + Math.floor(days * 499 / 180));

  return Math.min(
    timeCap,
    1 + Math.floor(Number(player.total_mined || 0) / 100)
  );
}

async function getPlayer(user) {
  const { data, error } = await supabase
    .from("players")
    .select("*")
    .eq("telegram_id", user.id)
    .maybeSingle();

  if (error) throw error;
  if (data) return data;

  const { data: created, error: insertError } = await supabase
    .from("players")
    .insert({
      telegram_id: user.id,
      name: user.first_name,
      username: user.username,
      points: 0,
      level: 1,
      total_mined: 0
    })
    .select()
    .single();

  if (insertError) throw insertError;
  return created;
}

async function updatePlayer(id, changes) {
  const { data, error } = await supabase
    .from("players")
    .update(changes)
    .eq("telegram_id", id)
    .select()
    .single();

  if (error) throw error;
  return data;
}

// Import old player records without overwriting existing Supabase records.
async function migrateOldPlayers() {
  try {
    if (!fs.existsSync(DB_FILE)) return;

    const oldDb = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
    const records = Object.values(oldDb).map(p => ({
      telegram_id: String(p.id),
      name: p.name || "Player",
      username: p.username || "",
      points: Number(p.points || 0),
      level: Number(p.level || 1),
      total_mined: Number(p.totalMined || 0),
      last_claim_at: p.lastClaimAt
        ? new Date(p.lastClaimAt).toISOString()
        : null,
      last_daily_at: p.lastDailyAt
        ? new Date(p.lastDailyAt).toISOString()
        : null,
      created_at: p.createdAt
        ? new Date(p.createdAt).toISOString()
        : new Date().toISOString()
    }));

    if (records.length) {
      const { error } = await supabase
        .from("players")
        .upsert(records, {
          onConflict: "telegram_id",
          ignoreDuplicates: true
        });

      if (error) throw error;
      console.log("Old player import checked.");
    }
  } catch (error) {
    console.error("Old player import error:", error.message);
  }
}

app.get("/api/me", async (req, res) => {
  try {
    const user = getUser(req);
    if (!user) {
      return res.status(401).json({
        error: "Open this game from its Telegram bot."
      });
    }

    const p = await getPlayer(user);
    const level = levelFor(p);

    if (level !== p.level) {
      await updatePlayer(user.id, { level });
    }

    res.json({
      player: {
        id: p.telegram_id,
        name: p.name,
        username: p.username,
        points: p.points,
        level,
        totalMined: p.total_mined
      },
      maxLevel: 500,
      durationDays: 180
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not load player." });
  }
});

app.post("/api/mine", async (req, res) => {
  try {
    const user = getUser(req);
    if (!user) {
      return res.status(401).json({
        error: "Telegram verification failed."
      });
    }

    const p = await getPlayer(user);
    const now = Date.now();
    const last = p.last_claim_at
      ? new Date(p.last_claim_at).getTime()
      : 0;

    if (now - last < 10000) {
      return res.status(429).json({
        error: "Please wait a few seconds."
      });
    }

    const totalMined = Number(p.total_mined) + 10;
    const updated = await updatePlayer(user.id, {
      points: Number(p.points) + 10,
      total_mined: totalMined,
      last_claim_at: new Date(now).toISOString()
    });

    const level = levelFor(updated);
    if (level !== updated.level) {
      await updatePlayer(user.id, { level });
    }

    res.json({
      points: updated.points,
      level,
      earned: 10
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Mining failed. Please try again." });
  }
});

app.post("/api/daily", async (req, res) => {
  try {
    const user = getUser(req);
    if (!user) {
      return res.status(401).json({
        error: "Telegram verification failed."
      });
    }

    const p = await getPlayer(user);
    const now = Date.now();
    const last = p.last_daily_at
      ? new Date(p.last_daily_at).getTime()
      : 0;

    if (now - last < 86400000) {
      return res.status(429).json({
        error: "Daily reward already claimed."
      });
    }

    const updated = await updatePlayer(user.id, {
      points: Number(p.points) + 100,
      last_daily_at: new Date(now).toISOString()
    });

    res.json({
      points: updated.points,
      level: updated.level,
      earned: 100
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Daily reward failed." });
  }
});

app.get("/api/leaderboard", async (req, res) => {
  try {
    const { data, error } = await supabase
      .from("players")
      .select("name, points, level")
      .order("points", { ascending: false })
      .limit(20);

    if (error) throw error;

    res.json({
      players: data.map((p, i) => ({
        rank: i + 1,
        name: p.name,
        points: p.points,
        level: p.level
      }))
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      error: "Leaderboard unavailable."
    });
  }
});

app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

async function startServer() {
  await migrateOldPlayers();

  app.listen(PORT, () => {
    console.log("Natraj Adventure server running on port " + PORT);
  });
}

startServer().catch(error => {
  console.error("Server startup failed:", error);
  process.exit(1);
});
