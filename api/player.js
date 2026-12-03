const { readDb, computePlayerProfile } = require("../lib/db");

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  if (req.method === "OPTIONS") return res.status(204).end();
  const name = req.query.name || "";
  if (!name) return res.status(400).json({ error: "Player name is required" });
  const db = await readDb();
  const profile = computePlayerProfile(db, name);
  if (!profile) return res.status(404).json({ error: "Player not found" });
  return res.status(200).json({ profile });
};
