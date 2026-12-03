const http = require("http");
const fs = require("fs");
const path = require("path");
const healthHandler = require("./api/health");
const teamsHandler = require("./api/teams");
const setupHandler = require("./api/setup");
const matchesHandler = require("./api/matches");
const leaderboardHandler = require("./api/leaderboard");
const playerHandler = require("./api/player");
const backupHandler = require("./api/backup");

const PORT = process.env.PORT || 3000;
const ROOT_DIR = __dirname;

function wrapRes(res) {
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.json = (data) => {
    if (!res.getHeader("Content-Type")) {
      res.setHeader("Content-Type", "application/json; charset=utf-8");
    }
    res.end(JSON.stringify(data));
  };
  res.send = (data) => {
    res.end(data);
  };
  return res;
}

function readJsonBody(req) {
  return new Promise((resolve) => {
    if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") {
      return resolve({});
    }
    let data = "";
    req.on("data", (c) => (data += c));
    req.on("end", () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch (e) {
        resolve({});
      }
    });
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const pathname = url.pathname;
  req.query = Object.fromEntries(url.searchParams.entries());
  req.body = await readJsonBody(req);
  wrapRes(res);

  if (pathname === "/api/health") return healthHandler(req, res);
  if (pathname === "/api/teams" || pathname.startsWith("/api/teams/")) return teamsHandler(req, res);
  if (pathname === "/api/setup") return setupHandler(req, res);
  if (pathname === "/api/matches" || pathname.startsWith("/api/matches/")) return matchesHandler(req, res);
  if (pathname === "/api/leaderboard") return leaderboardHandler(req, res);
  if (pathname === "/api/player") return playerHandler(req, res);
  if (pathname === "/api/backup") return backupHandler(req, res);

  const staticMap = {
    "/": { file: "index.html", type: "text/html; charset=utf-8" },
    "/index.html": { file: "index.html", type: "text/html; charset=utf-8" },
    "/manifest.json": { file: "manifest.json", type: "application/json; charset=utf-8" },
    "/sw.js": { file: "sw.js", type: "application/javascript; charset=utf-8" },
    "/js/pro-features.js": { file: "js/pro-features.js", type: "application/javascript; charset=utf-8" },
  };

  if (staticMap[pathname]) {
    const entry = staticMap[pathname];
    const filePath = path.join(ROOT_DIR, entry.file);
    fs.readFile(filePath, "utf8", (err, content) => {
      if (err) {
        res.writeHead(404);
        return res.end("Not found");
      }
      res.writeHead(200, { "Content-Type": entry.type });
      res.end(content);
    });
    return;
  }

  res.writeHead(404);
  res.end("Not found");
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`🏏 GullyPro Club Cricket Server running at http://localhost:${PORT}`);
});
