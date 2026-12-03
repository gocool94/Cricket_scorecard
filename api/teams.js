const { readDb, writeDb } = require("../lib/db");

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(204).end();

  if (req.method === "GET") {
    const db = await readDb();
    return res.status(200).json({ teams: db.teams, lastSetup: db.lastSetup });
  }

  if (req.method === "POST") {
    const body = req.body || {};
    const name = String(body.name || "").trim();
    const players = Array.isArray(body.players) ? body.players : [];
    if (!name || players.length < 2) {
      return res.status(400).json({ error: "Team name and at least 2 players required" });
    }

    const db = await readDb();
    let existingIdx = -1;
    if (body.id) existingIdx = db.teams.findIndex((t) => t.id === body.id);
    if (existingIdx < 0) {
      existingIdx = db.teams.findIndex((t) => t.name.toLowerCase() === name.toLowerCase());
    }

    const teamRecord = {
      id:
        existingIdx >= 0
          ? db.teams[existingIdx].id
          : body.id || `team_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      name,
      players: players.map((p, i) => ({
        id: p.id || `p_${i + 1}`,
        name: String(p.name || `Player ${i + 1}`).trim(),
        role: p.role || "AR",
        isCaptain: Boolean(p.isCaptain),
        avatar: p.avatar || "",
      })),
      updatedAt: new Date().toISOString(),
    };

    if (existingIdx >= 0) db.teams[existingIdx] = teamRecord;
    else db.teams.unshift(teamRecord);

    await writeDb(db);
    return res.status(200).json({ team: teamRecord, teams: db.teams });
  }

  if (req.method === "DELETE") {
    const id = req.query.id || (req.url.split("/api/teams/")[1] || "").split("?")[0];
    if (!id) return res.status(400).json({ error: "Team id required" });
    const db = await readDb();
    db.teams = db.teams.filter((t) => t.id !== decodeURIComponent(id));
    await writeDb(db);
    return res.status(200).json({ ok: true, teams: db.teams });
  }

  return res.status(405).json({ error: "Method not allowed" });
};
