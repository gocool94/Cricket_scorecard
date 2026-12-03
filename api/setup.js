const { readDb, writeDb } = require("../lib/db");

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(204).end();

  if (req.method === "GET") {
    const db = await readDb();
    return res.status(200).json({ lastSetup: db.lastSetup, teams: db.teams });
  }

  if (req.method === "POST") {
    const body = req.body || {};
    const db = await readDb();
    db.lastSetup = {
      t1TeamId: body.t1TeamId || null,
      t2TeamId: body.t2TeamId || null,
      overs: Number(body.overs) || 8,
      updatedAt: new Date().toISOString(),
    };
    await writeDb(db);
    return res.status(200).json({ ok: true, lastSetup: db.lastSetup });
  }

  return res.status(405).json({ error: "Method not allowed" });
};
