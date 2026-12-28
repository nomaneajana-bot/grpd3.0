const http = require("node:http");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

// The server lives in the same repository but never ships inside the app.
config.resolver.blockList = [
  ...[config.resolver.blockList ?? []].flat(),
  new RegExp(`^${__dirname.replace(/[/\\.]/g, "\\$&")}/(server|api|docs|product)/.*`),
];

// `npm run web` sends /api calls to `npm run serve`, as Vercel does online.
config.server.enhanceMiddleware = (metro) => (req, res, next) => {
  if (!req.url.startsWith("/api/")) return metro(req, res, next);
  const up = http.request(
    { port: 3000, path: req.url, method: req.method, headers: req.headers },
    (r) => {
      res.writeHead(r.statusCode, r.headers);
      r.pipe(res);
    },
  );
  up.on("error", () => {
    res.statusCode = 502;
    res.end("Start the server first: npm run serve");
  });
  req.pipe(up);
};

module.exports = config;
