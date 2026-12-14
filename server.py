
import os
import sqlite3
from datetime import date
from flask import Flask, jsonify, request

app = Flask(__name__)
DB = "natraj_adventure.db"

def db():
    con = sqlite3.connect(DB)
    con.row_factory = sqlite3.Row
    return con

def setup():
    con = db()
    con.execute("""
    CREATE TABLE IF NOT EXISTS players (
        user_id TEXT PRIMARY KEY,
        name TEXT,
        points INTEGER DEFAULT 0,
        last_daily TEXT DEFAULT ''
    )
    """)
    con.commit()
    con.close()

def get_player():
    uid = request.headers.get("x-telegram-user-id")
    name = request.headers.get("x-telegram-user-name", "Player")
    if not uid:
        return None
    con = db()
    con.execute(
        "INSERT OR IGNORE INTO players(user_id,name) VALUES (?,?)",
        (uid, name)
    )
    con.commit()
    player = con.execute(
        "SELECT * FROM players WHERE user_id=?", (uid,)
    ).fetchone()
    con.close()
    return dict(player)

@app.route("/")
def home():
    return "NATRAJ ADVENTURE API RUNNING"

@app.route("/api/me")
def me():
    p = get_player()
    if not p:
        return jsonify(error="Telegram user ID missing"), 401
    p["level"] = min(500, p["points"] // 100 + 1)
    return jsonify(player=p)

@app.route("/api/mine", methods=["POST"])
def mine():
    p = get_player()
    if not p:
        return jsonify(error="Telegram user ID missing"), 401
    con = db()
    con.execute(
        "UPDATE players SET points=points+10 WHERE user_id=?",
        (p["user_id"],)
    )
    con.commit()
    points = con.execute(
        "SELECT points FROM players WHERE user_id=?",
        (p["user_id"],)
    ).fetchone()["points"]
    con.close()
    return jsonify(points=points, level=min(500, points // 100 + 1))

@app.route("/api/daily", methods=["POST"])
def daily():
    p = get_player()
    if not p:
        return jsonify(error="Telegram user ID missing"), 401
    con = db()
    today = date.today().isoformat()
    row = con.execute(
        "SELECT last_daily FROM players WHERE user_id=?",
        (p["user_id"],)
    ).fetchone()
    if row["last_daily"] == today:
        con.close()
        return jsonify(error="Daily reward already claimed"), 400
    con.execute(
        "UPDATE players SET points=points+100,last_daily=? WHERE user_id=?",
        (today, p["user_id"])
    )
    con.commit()
    points = con.execute(
        "SELECT points FROM players WHERE user_id=?",
        (p["user_id"],)
    ).fetchone()["points"]
    con.close()
    return jsonify(points=points, level=min(500, points // 100 + 1))

@app.route("/api/leaderboard")
def leaderboard():
    con = db()
    rows = con.execute(
        "SELECT name,points FROM players ORDER BY points DESC LIMIT 20"
    ).fetchall()
    con.close()
    return jsonify(players=[
        {"rank": i+1, "name": r["name"], "points": r["points"]}
        for i, r in enumerate(rows)
    ])

setup()

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", 10000)))
