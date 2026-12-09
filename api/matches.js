const { readDb, writeDb, computeLeaderboard } = require("../lib/db");

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");

  if (req.method === "OPTIONS") return res.status(204).end();

  const id = req.query.id || (req.url.split("/api/matches/")[1] || "").split("?")[0];

  if (req.method === "GET") {
    const db = await readDb();
    if (id) {
      const match = db.matches.find((m) => m.id === decodeURIComponent(id));
      if (!match) return res.status(404).json({ error: "Match not found" });
      return res.status(200).json({ match });
    }

    const summaries = db.matches.map((m) => {
      const inn1 = m.innings && m.innings[1];
      const inn2 = m.innings && m.innings[2];
      return {
        id: m.id,
        updatedAt: m.updatedAt,
        overs: m.setup ? m.setup.overs : 0,
        seriesName: m.setup && m.setup.seriesName ? m.setup.seriesName : "Sunday Club Cup",
        t1RawRuns: inn1 ? inn1.runs : 0,
        t1RawBalls: inn1 ? inn1.balls : 0,
        t2RawRuns: inn2 ? inn2.runs : 0,
        t2RawBalls: inn2 ? inn2.balls : 0,
        t1Name:
          m.setup && m.setup.teams && inn1
            ? m.setup.teams[inn1.battingTeamKey].name
            : "Team 1",
        t1Score: inn1
          ? `${inn1.runs}/${inn1.wickets} (${Math.floor(inn1.balls / 6)}.${inn1.balls % 6})`
          : "0/0",
        t2Name:
          m.setup && m.setup.teams && inn2
            ? m.setup.teams[inn2.battingTeamKey].name
            : "Team 2",
        t2Score: inn2
          ? `${inn2.runs}/${inn2.wickets} (${Math.floor(inn2.balls / 6)}.${inn2.balls % 6})`
          : "0/0",
        winner: m.status ? m.status.winner : null,
        winnerDesc: m.status ? m.status.winnerDesc : "",
      };
    });
    return res.status(200).json({ matches: summaries });
  }

  if (req.method === "POST") {
    const match = req.body;
    if (!match || !match.id) {
      return res.status(400).json({ error: "Match id is required" });
    }
    const db = await readDb();
    match.updatedAt = match.updatedAt || new Date().toISOString();
    const idx = db.matches.findIndex((m) => m.id === match.id);
    if (idx >= 0) db.matches[idx] = match;
    else db.matches.unshift(match);
    db.playerStats = computeLeaderboard(db.matches);
    await writeDb(db);
    return res.status(200).json({ ok: true, id: match.id });
  }

  if (req.method === "DELETE") {
    if (!id) return res.status(400).json({ error: "Match id required" });
    const db = await readDb();
    db.matches = db.matches.filter((m) => m.id !== decodeURIComponent(id));
    db.playerStats = computeLeaderboard(db.matches);
    await writeDb(db);
    return res.status(200).json({ ok: true });
  }

  return res.status(405).json({ error: "Method not allowed" });
};
