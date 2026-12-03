const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = process.env.PORT || 3000;
const ROOT_DIR = __dirname;
const DATA_DIR = path.join(ROOT_DIR, "data");
const DB_FILE = path.join(DATA_DIR, "club-db.json");

function ensureDb() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_FILE)) {
    const initial = { teams: [], matches: [], lastSetup: null };
    fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2), "utf8");
  }
}

function readDb() {
  ensureDb();
  try {
    const raw = fs.readFileSync(DB_FILE, "utf8");
    const parsed = JSON.parse(raw);
    return {
      teams: Array.isArray(parsed.teams) ? parsed.teams : [],
      matches: Array.isArray(parsed.matches) ? parsed.matches : [],
      lastSetup: parsed.lastSetup || null,
      playerStats: parsed.playerStats || { batting: [], bowling: [], totalMatches: 0 },
    };
  } catch (e) {
    return { teams: [], matches: [], lastSetup: null, playerStats: { batting: [], bowling: [], totalMatches: 0 } };
  }
}

function writeDb(db) {
  ensureDb();
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), "utf8");
  fs.renameSync(tmpFile, DB_FILE);
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  });
  res.end(JSON.stringify(payload));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (chunk) => {
      data += chunk;
      if (data.length > 5 * 1024 * 1024) {
        reject(new Error("Payload too large"));
      }
    });
    req.on("end", () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch (e) {
        reject(new Error("Invalid JSON"));
      }
    });
    req.on("error", reject);
  });
}

function computeLeaderboard(matches) {
  const battersMap = {};
  const bowlersMap = {};

  function getBatKey(name) {
    return String(name || "").trim().toLowerCase();
  }

  matches.forEach((match) => {
    if (!match || !Array.isArray(match.innings)) return;
    const matchBatSeen = new Set();
    const matchBowlSeen = new Set();

    [1, 2].forEach((innNum) => {
      const inn = match.innings[innNum];
      if (!inn) return;

      const batTeamName =
        match.setup && match.setup.teams && match.setup.teams[inn.battingTeamKey]
          ? match.setup.teams[inn.battingTeamKey].name
          : "Team";
      const bowlTeamName =
        match.setup && match.setup.teams && match.setup.teams[inn.bowlingTeamKey]
          ? match.setup.teams[inn.bowlingTeamKey].name
          : "Team";

      if (inn.batters) {
        Object.values(inn.batters).forEach((b) => {
          if (!b || !b.name) return;
          if (b.balls === 0 && b.runs === 0 && !b.out) return;
          const key = getBatKey(b.name);
          if (!battersMap[key]) {
            battersMap[key] = {
              name: b.name,
              team: batTeamName,
              matches: 0,
              innings: 0,
              notOuts: 0,
              runs: 0,
              balls: 0,
              fours: 0,
              sixes: 0,
              highScore: 0,
              highScoreNotOut: false,
              fifties: 0,
              hundreds: 0,
            };
          }
          const stat = battersMap[key];
          stat.team = batTeamName;
          if (!matchBatSeen.has(key)) {
            stat.matches += 1;
            matchBatSeen.add(key);
          }
          stat.innings += 1;
          if (!b.out) stat.notOuts += 1;
          stat.runs += b.runs || 0;
          stat.balls += b.balls || 0;
          stat.fours += b.fours || 0;
          stat.sixes += b.sixes || 0;
          if ((b.runs || 0) >= 100) stat.hundreds += 1;
          else if ((b.runs || 0) >= 50) stat.fifties += 1;
          if (
            (b.runs || 0) > stat.highScore ||
            ((b.runs || 0) === stat.highScore && !b.out && !stat.highScoreNotOut)
          ) {
            stat.highScore = b.runs || 0;
            stat.highScoreNotOut = !b.out;
          }
        });
      }

      if (inn.bowlers) {
        Object.values(inn.bowlers).forEach((bw) => {
          if (!bw || !bw.name) return;
          if (bw.balls === 0 && bw.runs === 0 && bw.wickets === 0) return;
          const key = getBatKey(bw.name);
          if (!bowlersMap[key]) {
            bowlersMap[key] = {
              name: bw.name,
              team: bowlTeamName,
              matches: 0,
              balls: 0,
              maidens: 0,
              runs: 0,
              wickets: 0,
              wides: 0,
              noBalls: 0,
              bestWickets: -1,
              bestRuns: 9999,
            };
          }
          const stat = bowlersMap[key];
          stat.team = bowlTeamName;
          if (!matchBowlSeen.has(key)) {
            stat.matches += 1;
            matchBowlSeen.add(key);
          }
          stat.balls += bw.balls || 0;
          stat.maidens += bw.maidens || 0;
          stat.runs += bw.runs || 0;
          stat.wickets += bw.wickets || 0;
          stat.wides += bw.wides || 0;
          stat.noBalls += bw.noBalls || 0;

          if (
            (bw.wickets || 0) > stat.bestWickets ||
            ((bw.wickets || 0) === stat.bestWickets && (bw.runs || 0) < stat.bestRuns)
          ) {
            stat.bestWickets = bw.wickets || 0;
            stat.bestRuns = bw.runs || 0;
          }
        });
      }
    });
  });

  const batting = Object.values(battersMap)
    .map((s) => {
      const outs = s.innings - s.notOuts;
      return {
        ...s,
        avg: outs > 0 ? (s.runs / outs).toFixed(2) : s.runs > 0 ? s.runs.toFixed(2) : "0.00",
        sr: s.balls > 0 ? ((s.runs / s.balls) * 100).toFixed(1) : "0.0",
        hsDisplay: `${s.highScore}${s.highScoreNotOut ? "*" : ""}`,
      };
    })
    .sort((a, b) => b.runs - a.runs || parseFloat(b.sr) - parseFloat(a.sr));

  const bowling = Object.values(bowlersMap)
    .map((s) => ({
      ...s,
      overs: `${Math.floor(s.balls / 6)}.${s.balls % 6}`,
      eco: s.balls > 0 ? ((s.runs / s.balls) * 6).toFixed(2) : "0.00",
      bestDisplay: s.bestWickets >= 0 ? `${s.bestWickets}/${s.bestRuns}` : "-",
    }))
    .sort((a, b) => b.wickets - a.wickets || parseFloat(a.eco) - parseFloat(b.eco));

  return { batting, bowling, totalMatches: matches.length };
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const pathname = url.pathname;

  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    });
    res.end();
    return;
  }

  // Health
  if (pathname === "/api/health" && req.method === "GET") {
    return sendJson(res, 200, { ok: true, app: "GullyPro Club Cricket" });
  }

  // Teams
  if (pathname === "/api/teams" && req.method === "GET") {
    const db = readDb();
    return sendJson(res, 200, { teams: db.teams, lastSetup: db.lastSetup });
  }

  if (pathname === "/api/teams" && req.method === "POST") {
    try {
      const body = await readBody(req);
      const name = String(body.name || "").trim();
      const players = Array.isArray(body.players) ? body.players : [];
      if (!name || players.length < 2) {
        return sendJson(res, 400, { error: "Team name and at least 2 players required" });
      }
      const db = readDb();
      let existingIdx = -1;
      if (body.id) {
        existingIdx = db.teams.findIndex((t) => t.id === body.id);
      }
      if (existingIdx < 0) {
        existingIdx = db.teams.findIndex(
          (t) => t.name.toLowerCase() === name.toLowerCase()
        );
      }
      const teamRecord = {
        id: existingIdx >= 0 ? db.teams[existingIdx].id : body.id || `team_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
        name,
        players: players.map((p, i) => ({
          id: p.id || `p_${i + 1}`,
          name: String(p.name || `Player ${i + 1}`).trim(),
          role: p.role || "AR",
          isCaptain: Boolean(p.isCaptain),
        })),
        updatedAt: new Date().toISOString(),
      };
      if (existingIdx >= 0) db.teams[existingIdx] = teamRecord;
      else db.teams.unshift(teamRecord);
      writeDb(db);
      return sendJson(res, 200, { team: teamRecord, teams: db.teams });
    } catch (e) {
      return sendJson(res, 400, { error: e.message });
    }
  }

  // Last setup persistence (auto-load teams for next match)
  if (pathname === "/api/setup" && req.method === "GET") {
    const db = readDb();
    return sendJson(res, 200, { lastSetup: db.lastSetup, teams: db.teams });
  }

  if (pathname === "/api/setup" && req.method === "POST") {
    try {
      const body = await readBody(req);
      const db = readDb();
      db.lastSetup = {
        t1TeamId: body.t1TeamId || null,
        t2TeamId: body.t2TeamId || null,
        overs: Number(body.overs) || 8,
        updatedAt: new Date().toISOString(),
      };
      writeDb(db);
      return sendJson(res, 200, { ok: true, lastSetup: db.lastSetup });
    } catch (e) {
      return sendJson(res, 400, { error: e.message });
    }
  }

  if (pathname.startsWith("/api/teams/") && req.method === "DELETE") {
    const id = decodeURIComponent(pathname.replace("/api/teams/", ""));
    const db = readDb();
    db.teams = db.teams.filter((t) => t.id !== id);
    writeDb(db);
    return sendJson(res, 200, { ok: true, teams: db.teams });
  }

  // Matches
  if (pathname === "/api/matches" && req.method === "GET") {
    const db = readDb();
    const summaries = db.matches.map((m) => {
      const inn1 = m.innings && m.innings[1];
      const inn2 = m.innings && m.innings[2];
      return {
        id: m.id,
        updatedAt: m.updatedAt,
        overs: m.setup ? m.setup.overs : 0,
        t1Name:
          m.setup && m.setup.teams && inn1
            ? m.setup.teams[inn1.battingTeamKey].name
            : "Team 1",
        t1Score: inn1 ? `${inn1.runs}/${inn1.wickets} (${Math.floor(inn1.balls / 6)}.${inn1.balls % 6})` : "0/0",
        t2Name:
          m.setup && m.setup.teams && inn2
            ? m.setup.teams[inn2.battingTeamKey].name
            : "Team 2",
        t2Score: inn2 ? `${inn2.runs}/${inn2.wickets} (${Math.floor(inn2.balls / 6)}.${inn2.balls % 6})` : "0/0",
        winner: m.status ? m.status.winner : null,
        winnerDesc: m.status ? m.status.winnerDesc : "",
      };
    });
    return sendJson(res, 200, { matches: summaries });
  }

  if (pathname.startsWith("/api/matches/") && req.method === "GET") {
    const id = decodeURIComponent(pathname.replace("/api/matches/", ""));
    const db = readDb();
    const match = db.matches.find((m) => m.id === id);
    if (!match) return sendJson(res, 404, { error: "Match not found" });
    return sendJson(res, 200, { match });
  }

  if (pathname === "/api/matches" && req.method === "POST") {
    try {
      const match = await readBody(req);
      if (!match || !match.id) {
        return sendJson(res, 400, { error: "Match id is required" });
      }
      const db = readDb();
      match.updatedAt = new Date().toISOString();
      const idx = db.matches.findIndex((m) => m.id === match.id);
      if (idx >= 0) db.matches[idx] = match;
      else db.matches.unshift(match);
      db.playerStats = computeLeaderboard(db.matches);
      writeDb(db);
      return sendJson(res, 200, { ok: true, id: match.id });
    } catch (e) {
      return sendJson(res, 400, { error: e.message });
    }
  }

  if (pathname.startsWith("/api/matches/") && req.method === "DELETE") {
    const id = decodeURIComponent(pathname.replace("/api/matches/", ""));
    const db = readDb();
    db.matches = db.matches.filter((m) => m.id !== id);
    db.playerStats = computeLeaderboard(db.matches);
    writeDb(db);
    return sendJson(res, 200, { ok: true });
  }

  // Backup full Club DB
  if (pathname === "/api/backup" && req.method === "GET") {
    const db = readDb();
    res.writeHead(200, {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": 'attachment; filename="club-db-backup.json"',
    });
    res.end(JSON.stringify(db, null, 2));
    return;
  }

  // Leaderboard
  if (pathname === "/api/leaderboard" && req.method === "GET") {
    const db = readDb();
    return sendJson(res, 200, computeLeaderboard(db.matches));
  }

  // Serve index.html
  if (pathname === "/" || pathname === "/index.html") {
    const htmlPath = path.join(ROOT_DIR, "index.html");
    fs.readFile(htmlPath, "utf8", (err, content) => {
      if (err) {
        res.writeHead(500);
        return res.end("Error loading index.html");
      }
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(content);
    });
    return;
  }

  res.writeHead(404);
  res.end("Not found");
});

ensureDb();
server.listen(PORT, "0.0.0.0", () => {
  console.log(`🏏 GullyPro Club Cricket Server running at http://localhost:${PORT}`);
});
