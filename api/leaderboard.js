const { readDb, computeLeaderboard } = require("../lib/db");

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  if (req.method === "OPTIONS") return res.status(204).end();
  const db = await readDb();
  return res.status(200).json(computeLeaderboard(db.matches));
};
