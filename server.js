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

function serveStaticFile(res, filePath, contentType) {
  fs.readFile(filePath, "utf8", (err, content) => {
    if (err) {
      res.writeHead(404);
      return res.end("Not found");
    }
    res.writeHead(200, { "Content-Type": contentType });
    res.end(content);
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

  // Explicit literal paths so Vercel @vercel/nft bundles every static file
  if (pathname === "/" || pathname === "/index.html") {
    return serveStaticFile(res, path.join(__dirname, "index.html"), "text/html; charset=utf-8");
  }
  if (pathname === "/manifest.json") {
    return serveStaticFile(res, path.join(__dirname, "manifest.json"), "application/json; charset=utf-8");
  }
  if (pathname === "/sw.js") {
    return serveStaticFile(res, path.join(__dirname, "sw.js"), "application/javascript; charset=utf-8");
  }
  if (pathname === "/js/pro-features.js") {
    return serveStaticFile(res, path.join(__dirname, "js", "pro-features.js"), "application/javascript; charset=utf-8");
  }
  if (pathname === "/favicon.ico") {
    res.writeHead(204);
    return res.end();
  }

  res.writeHead(404);
  res.end("Not found");
});

if (require.main === module) {
  server.listen(PORT, "0.0.0.0", () => {
    console.log(`🏏 GullyPro Club Cricket Server running at http://localhost:${PORT}`);
  });
}

module.exports = server;
