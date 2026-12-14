
const express = require("express");
const path = require("path");
const crypto = require("crypto");
const { createClient } = require("@supabase/supabase-js");

const app = express();
const PORT = process.env.PORT || 3000;

const BOT_TOKEN = process.env.BOT_TOKEN || "";
const SUPABASE_URL = process.env.SUPABASE_URL || "";
const SUPABASE_SECRET_KEY = process.env.SUPABASE_SECRET_KEY || "";

const GAME_URL =
  process.env.GAME_URL ||
  process.env.RENDER_EXTERNAL_URL ||
  "https://natraj-adventurex.onrender.com";

const WEBHOOK_SECRET =
  process.env.TELEGRAM_WEBHOOK_SECRET ||
  crypto.randomBytes(32).toString("hex");

if (!BOT_TOKEN || !SUPABASE_URL || !SUPABASE_SECRET_KEY) {
  throw new Error("Missing BOT_TOKEN or Supabase environment variables");
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY);

app.use(express.json({ limit: "30kb" }));
app.use(express.static(path.join(__dirname, "public")));

async function telegram(method, body) {
  const response = await fetch(
    `https://api.telegram.org/bot${BOT_TOKEN}/${method}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    }
  );

  const result = await response.json();

  if (!result.ok) {
    throw new Error(result.description || "Telegram API error");
  }

  return result;
}

// Telegram webhook
app.post("/telegram-webhook", async (req, res) => {
  if (
    req.headers["x-telegram-bot-api-secret-token"] !== WEBHOOK_SECRET
  ) {
    return res.sendStatus(401);
  }

  res.sendStatus(200);

  try {
    const message = req.body.message;
    if (!message || !message.text) return;

    const text = message.text.trim();

    if (/^\/start(?:@\w+)?(?:\s|$)/i.test(text)) {
      await telegram("sendMessage", {
        chat_id: message.chat.id,
        text:
          "🚀 Welcome to NATRAJ ADVENTURE!\n\n" +
          "⛏️ Mine Coins\n" +
          "🎁 Collect Daily Rewards\n" +
          "🏆 Compete on the Leaderboard\n\n" +
          "Ready to play?",
        reply_markup: {
          inline_keyboard: [
            [
              {
                text: "🎮 PLAY NATRAJ ADVENTURE",
                web_app: { url: GAME_URL }
              }
            ]
          ]
        }
      });
    }
  } catch (error) {
    console.error("TELEGRAM WEBHOOK ERROR:", error.message);
  }
});

async function setupTelegramWebhook() {
  const webhookUrl = `${GAME_URL.replace(/\/$/, "")}/telegram-webhook`;

  try {
    await telegram("setWebhook", {
      url: webhookUrl,
      secret_token: WEBHOOK_SECRET
    });

    console.log("Telegram webhook successfully configured");
  } catch (error) {
    console.error("WEBHOOK SETUP ERROR:", error.message);
  }
}

function verifyTelegramInitData(initData) {
  if (!initData || !BOT_TOKEN) return null;

  try {
    const params = new URLSearchParams(initData);
    const hash = params.get("hash");

    if (!hash || !/^[a-f0-9]{64}$/i.test(hash)) return null;

    params.delete("hash");

    const checkString = [...params.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, value]) => `${key}=${value}`)
      .join("\n");

    const secret = crypto
      .createHmac("sha256", "WebAppData")
      .update(BOT_TOKEN)
      .digest();

    const calculated = crypto
      .createHmac("sha256", secret)
      .update(checkString)
      .digest("hex");

    const actualBuffer = Buffer.from(hash, "hex");
    const expectedBuffer = Buffer.from(calculated, "hex");

    if (
      actualBuffer.length !== expectedBuffer.length ||
      !crypto.timingSafeEqual(actualBuffer, expectedBuffer)
    ) return null;

    const authDate = Number(params.get("auth_date") || 0);
    const now = Math.floor(Date.now() / 1000);

    if (!authDate || authDate > now + 60 || now - authDate > 86400) {
      return null;
    }

    const user = JSON.parse(params.get("user") || "{}");
    if (!user.id) return null;

    return {
      id: String(user.id),
      first_name: user.first_name || "Player",
      username: user.username || ""
    };
  } catch (error) {
    console.error("Telegram verification error:", error.message);
    return null;
  }
}

function getUser(req) {
  return verifyTelegramInitData(
    req.headers["x-telegram-init-data"] || ""
  );
}

async function getOrCreatePlayer(user) {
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
      first_name: user.first_name,
      username: user.username,
      coins: 0,
      last_mine: null,
      last_daily: null
    })
    .select("*")
    .single();

  if (insertError) throw insertError;
  return created;
}

function requireTelegram(req, res, next) {
  const user = getUser(req);

  if (!user) {
    return res.status(401).json({
      success: false,
      message: "Telegram verification failed. Open the app from Telegram."
    });
  }

  req.telegramUser = user;
  next();
}

app.get("/api/me", requireTelegram, async (req, res) => {
  try {
    const player = await getOrCreatePlayer(req.telegramUser);
    res.json({ success: true, player });
  } catch (error) {
    console.error("ME ERROR:", error.message);
    res.status(500).json({ success: false, message: "Database error" });
  }
});

app.post("/api/mine", requireTelegram, async (req, res) => {
  try {
    const player = await getOrCreatePlayer(req.telegramUser);
    const now = new Date();

    if (player.last_mine) {
      const elapsed = now.getTime() - new Date(player.last_mine).getTime();

      if (elapsed < 10000) {
        return res.status(429).json({
          success: false,
          message: "Please wait before mining again."
        });
      }
    }

    const { data, error } = await supabase
      .from("players")
      .update({
        coins: Number(player.coins || 0) + 10,
        last_mine: now.toISOString()
      })
      .eq("telegram_id", req.telegramUser.id)
      .select("*")
      .single();

    if (error) throw error;

    res.json({ success: true, player: data, earned: 10 });
  } catch (error) {
    console.error("MINE ERROR:", error.message);
    res.status(500).json({ success: false, message: "Mining failed" });
  }
});

app.post("/api/daily", requireTelegram, async (req, res) => {
  try {
    const player = await getOrCreatePlayer(req.telegramUser);
    const now = new Date();

    if (player.last_daily) {
      const elapsed = now.getTime() - new Date(player.last_daily).getTime();

      if (elapsed < 86400000) {
        return res.status(429).json({
          success: false,
          message: "Daily reward already collected."
        });
      }
    }

    const { data, error } = await supabase
      .from("players")
      .update({
        coins: Number(player.coins || 0) + 100,
        last_daily: now.toISOString()
      })
      .eq("telegram_id", req.telegramUser.id)
      .select("*")
      .single();

    if (error) throw error;

    res.json({ success: true, player: data, earned: 100 });
  } catch (error) {
    console.error("DAILY ERROR:", error.message);
    res.status(500).json({ success: false, message: "Daily reward failed" });
  }
});

app.get("/api/leaderboard", async (req, res) => {
  try {
    const { data, error } = await supabase
      .from("players")
      .select("telegram_id, first_name, username, coins")
      .order("coins", { ascending: false })
      .limit(50);

    if (error) throw error;

    res.json({ success: true, leaderboard: data || [] });
  } catch (error) {
    console.error("LEADERBOARD ERROR:", error.message);
    res.status(500).json({
      success: false,
      message: "Leaderboard unavailable"
    });
  }
});

app.get("/health", (req, res) => {
  res.json({ success: true, status: "Natraj Adventure is running" });
});

app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, () => {
  console.log(`Natraj Adventure server running on port ${PORT}`);
  setupTelegramWebhook();
});
