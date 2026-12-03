const fs = require("fs");
const path = require("path");

const DB_KEY = "gullypro:club_db:v1";
const DATA_DIR = path.join(process.cwd(), "data");
const DB_FILE = path.join(DATA_DIR, "club-db.json");

let redisClient = null;

function getRedis() {
  if (redisClient) return redisClient;
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (url && token) {
    const { Redis } = require("@upstash/redis");
    redisClient = new Redis({ url, token });
    return redisClient;
  }
  return null;
}

const DEFAULT_TEAMS = [
  {
    id: "team_suresh_bhawa",
    name: "Suresh Bhawa Team",
    players: [
      { id: "sb_p1", name: "Illayaraja", role: "BAT", isCaptain: false },
      { id: "sb_p2", name: "Raghu Bank", role: "BAT", isCaptain: false },
      { id: "sb_p3", name: "Mobile suresh", role: "AR", isCaptain: false },
      { id: "sb_p4", name: "Dhaya", role: "BAT", isCaptain: false },
      { id: "sb_p5", name: "Rajan", role: "AR", isCaptain: false },
      { id: "sb_p6", name: "SriRangan", role: "WK", isCaptain: false },
      { id: "sb_p7", name: "Silambarasan", role: "AR", isCaptain: false },
      { id: "sb_p8", name: "Suresh", role: "AR", isCaptain: true },
      { id: "sb_p9", name: "Sankar", role: "BOWL", isCaptain: false },
      { id: "sb_p10", name: "Bala", role: "BOWL", isCaptain: false },
    ],
    updatedAt: "2026-12-03T00:00:00.000Z",
  },
  {
    id: "team_raj_bhawa",
    name: "Raj bhawa Team",
    players: [
      { id: "rb_p1", name: "Sivakumar sir", role: "BAT", isCaptain: true },
      { id: "rb_p2", name: "Prasanth", role: "BAT", isCaptain: false },
      { id: "rb_p3", name: "Gokul", role: "AR", isCaptain: false },
      { id: "rb_p4", name: "Raghu senior", role: "BAT", isCaptain: false },
      { id: "rb_p5", name: "Kiruba", role: "AR", isCaptain: false },
      { id: "rb_p6", name: "Vinoth", role: "WK", isCaptain: false },
      { id: "rb_p7", name: "Mani", role: "AR", isCaptain: false },
      { id: "rb_p8", name: "Kishore", role: "BOWL", isCaptain: false },
      { id: "rb_p9", name: "Ajit", role: "BOWL", isCaptain: false },
      { id: "rb_p10", name: "Suman", role: "BOWL", isCaptain: false },
    ],
    updatedAt: "2026-12-03T00:00:00.000Z",
  },
];

function emptyDb() {
  return {
    teams: JSON.parse(JSON.stringify(DEFAULT_TEAMS)),
    matches: [],
    lastSetup: {
      t1TeamId: "team_suresh_bhawa",
      t2TeamId: "team_raj_bhawa",
      overs: 8,
    },
    playerStats: { batting: [], bowling: [], totalMatches: 0 },
  };
}

function normalizeDb(parsed) {
  if (!parsed || typeof parsed !== "object") return emptyDb();
  const teams = Array.isArray(parsed.teams) && parsed.teams.length > 0
    ? parsed.teams
    : JSON.parse(JSON.stringify(DEFAULT_TEAMS));
  return {
    teams,
    matches: Array.isArray(parsed.matches) ? parsed.matches : [],
    lastSetup: parsed.lastSetup || {
      t1TeamId: teams[0]?.id || "team_suresh_bhawa",
      t2TeamId: teams[1]?.id || "team_raj_bhawa",
      overs: 8,
    },
    playerStats: parsed.playerStats || { batting: [], bowling: [], totalMatches: 0 },
  };
}

async function readDb() {
  const redis = getRedis();
  if (redis) {
    try {
      const data = await redis.get(DB_KEY);
      if (!data) return emptyDb();
      return normalizeDb(typeof data === "string" ? JSON.parse(data) : data);
    } catch (e) {
      console.error("Redis read error:", e.message);
      return emptyDb();
    }
  }

  // Local file fallback
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!fs.existsSync(DB_FILE)) {
      const init = emptyDb();
      fs.writeFileSync(DB_FILE, JSON.stringify(init, null, 2), "utf8");
      return init;
    }
    const raw = fs.readFileSync(DB_FILE, "utf8");
    return normalizeDb(JSON.parse(raw));
  } catch (e) {
    return emptyDb();
  }
}

async function writeDb(db) {
  const normalized = normalizeDb(db);
  const redis = getRedis();
  if (redis) {
    await redis.set(DB_KEY, normalized);
    return;
  }

  // Local file fallback
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(normalized, null, 2), "utf8");
  fs.renameSync(tmpFile, DB_FILE);
}

function isRedisConfigured() {
  return Boolean(
    (process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN) ||
      (process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN)
  );
}

function computeLeaderboard(matches) {
  const battersMap = {};
  const bowlersMap = {};

  function getKey(name) {
    return String(name || "").trim().toLowerCase();
  }

  (matches || []).forEach((match) => {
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
          const key = getKey(b.name);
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
          const key = getKey(bw.name);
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

  // Compute MVP Leaderboard (+1 run, +2 four, +3 six, +25 wicket, +10 maiden)
  const mvpMap = {};
  batting.forEach((b) => {
    const k = getKey(b.name);
    mvpMap[k] = {
      name: b.name,
      team: b.team,
      matches: b.matches,
      runs: b.runs,
      wickets: 0,
      points: b.runs + b.fours * 2 + b.sixes * 3,
    };
  });
  bowling.forEach((bw) => {
    const k = getKey(bw.name);
    if (!mvpMap[k]) {
      mvpMap[k] = { name: bw.name, team: bw.team, matches: bw.matches, runs: 0, wickets: 0, points: 0 };
    }
    mvpMap[k].wickets = bw.wickets;
    mvpMap[k].points += bw.wickets * 25 + bw.maidens * 10;
  });
  const mvp = Object.values(mvpMap).sort((a, b) => b.points - a.points || b.runs - a.runs);

  return { batting, bowling, mvp, totalMatches: (matches || []).length };
}

function computePlayerProfile(db, playerName) {
  const key = String(playerName || "").trim().toLowerCase();
  if (!key) return null;

  const lb = computeLeaderboard(db.matches);
  const batting = lb.batting.find((b) => b.name.trim().toLowerCase() === key) || null;
  const bowling = lb.bowling.find((bw) => bw.name.trim().toLowerCase() === key) || null;

  let role = "AR";
  let isCaptain = false;
  let avatar = "";
  let teamName = (batting && batting.team) || (bowling && bowling.team) || "Club Boys";

  for (const t of db.teams || []) {
    const found = (t.players || []).find((p) => p.name.trim().toLowerCase() === key);
    if (found) {
      role = found.role || "AR";
      isCaptain = Boolean(found.isCaptain);
      avatar = found.avatar || "";
      teamName = t.name;
      break;
    }
  }

  const matchLog = [];
  const vsBowlerMap = {};
  const vsBatterMap = {};

  (db.matches || []).forEach((m) => {
    if (!m || !Array.isArray(m.innings)) return;
    let batPerf = null;
    let bowlPerf = null;
    let vsTeam = "";

    [1, 2].forEach((innNum) => {
      const inn = m.innings[innNum];
      if (!inn) return;
      const batT = m.setup?.teams?.[inn.battingTeamKey]?.name || "Team";
      const bowlT = m.setup?.teams?.[inn.bowlingTeamKey]?.name || "Team";

      if (inn.batters) {
        const b = Object.values(inn.batters).find((x) => x.name.trim().toLowerCase() === key);
        if (b && (b.balls > 0 || b.runs > 0 || b.out)) {
          batPerf = {
            runs: b.runs,
            balls: b.balls,
            fours: b.fours,
            sixes: b.sixes,
            out: b.out,
            dismissal: b.dismissal || "not out",
          };
          vsTeam = `vs ${bowlT}`;
        }
      }
      if (inn.bowlers) {
        const bw = Object.values(inn.bowlers).find((x) => x.name.trim().toLowerCase() === key);
        if (bw && (bw.balls > 0 || bw.runs > 0 || bw.wickets > 0)) {
          bowlPerf = {
            overs: `${Math.floor(bw.balls / 6)}.${bw.balls % 6}`,
            maidens: bw.maidens,
            runs: bw.runs,
            wickets: bw.wickets,
          };
          if (!vsTeam) vsTeam = `vs ${batT}`;
        }
      }

      // Compute Head-to-Head Rivalries from ball history
      (inn.history || []).forEach((h) => {
        if (!h.batterId || !h.bowlerId) return;
        const bObj = inn.batters && inn.batters[h.batterId];
        const bwObj = inn.bowlers && inn.bowlers[h.bowlerId];
        if (!bObj || !bwObj) return;
        const bKey = bObj.name.trim().toLowerCase();
        const bwKey = bwObj.name.trim().toLowerCase();

        if (bKey === key && h.isLegal) {
          if (!vsBowlerMap[bwKey]) vsBowlerMap[bwKey] = { opponent: bwObj.name, runs: 0, balls: 0, outs: 0 };
          vsBowlerMap[bwKey].balls += 1;
          if (h.type === "run" || h.type === "run+wicket") vsBowlerMap[bwKey].runs += h.val || 0;
          if (h.type === "wicket" || h.type === "run+wicket") vsBowlerMap[bwKey].outs += 1;
        }
        if (bwKey === key && h.isLegal) {
          if (!vsBatterMap[bKey]) vsBatterMap[bKey] = { opponent: bObj.name, runs: 0, balls: 0, outs: 0 };
          vsBatterMap[bKey].balls += 1;
          if (h.type === "run" || h.type === "run+wicket") vsBatterMap[bKey].runs += h.val || 0;
          if (h.type === "wicket" || h.type === "run+wicket") vsBatterMap[bKey].outs += 1;
        }
      });
    });

    if (batPerf || bowlPerf) {
      matchLog.push({
        matchId: m.id,
        date: m.updatedAt || null,
        vsTeam,
        result: m.status?.winnerDesc || (m.status?.winner ? `${m.status.winner} won` : "In Progress"),
        batting: batPerf,
        bowling: bowlPerf,
      });
    }
  });

  const vsBowlers = Object.values(vsBowlerMap).sort((a, b) => b.balls - a.balls).slice(0, 6);
  const vsBatters = Object.values(vsBatterMap).sort((a, b) => b.balls - a.balls).slice(0, 6);

  return {
    name: (batting && batting.name) || (bowling && bowling.name) || playerName,
    team: teamName,
    role,
    isCaptain,
    avatar,
    batting,
    bowling,
    matchLog,
    rivalries: { vsBowlers, vsBatters },
  };
}

module.exports = {
  readDb,
  writeDb,
  isRedisConfigured,
  computeLeaderboard,
  computePlayerProfile,
};
