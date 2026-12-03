const { isRedisConfigured } = require("../lib/db");

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.status(200).json({
    ok: true,
    app: "GullyPro Club Cricket",
    storage: isRedisConfigured() ? "upstash-redis" : "local-json",
  });
};
