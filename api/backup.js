const { readDb, writeDb, computeLeaderboard } = require("../lib/db");

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(204).end();

  if (req.method === "GET") {
    const db = await readDb();
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="club-db-backup.json"');
    return res.status(200).send(JSON.stringify(db, null, 2));
  }

  if (req.method === "POST") {
    const body = req.body;
    if (!body || typeof body !== "object") {
      return res.status(400).json({ error: "Invalid backup JSON" });
    }
    const db = {
      teams: Array.isArray(body.teams) ? body.teams : [],
      matches: Array.isArray(body.matches) ? body.matches : [],
      lastSetup: body.lastSetup || null,
      playerStats: computeLeaderboard(Array.isArray(body.matches) ? body.matches : []),
    };
    await writeDb(db);
    return res.status(200).json({ ok: true, teams: db.teams.length, matches: db.matches.length });
  }

  return res.status(405).json({ error: "Method not allowed" });
};
