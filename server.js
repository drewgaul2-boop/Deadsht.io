const express = require('express');
const { createProxyMiddleware } = require('http-proxy-middleware');

const app = express();
const PORT = process.env.PORT || 3000;

// Change this to switch your main default site (e.g., 'https://kour.io', 'https://krunker.io', 'https://shellshock.io')
const DEFAULT_TARGET = 'https://shellshock.io';

// Base domains allowed (automatically permits subdomains like *.kour.io)
const ALLOWED_BASE_DOMAINS = [
  'kour.io',
  'krunker.io',
  'shellshock.io',
  'venge.io',
  'deadshot.io',
];

function isHostAllowed(hostname) {
  const host = hostname.toLowerCase();
  return ALLOWED_BASE_DOMAINS.some(
    (domain) => host === domain || host.endsWith(`.${domain}`)
  );
}

function resolveTarget(req) {
  if (!req.query.url) {
    return {
      origin: DEFAULT_TARGET,
      path: req.originalUrl,
    };
  }

  try {
    const parsed = new URL(req.query.url);
    if (!['http:', 'https:'].includes(parsed.protocol)) return null;
    if (!isHostAllowed(parsed.hostname)) return null;

    return {
      origin: parsed.origin,
      path: `${parsed.pathname}${parsed.search}` || '/',
    };
  } catch {
    return null;
  }
}

app.use((req, res, next) => {
  const target = resolveTarget(req);
  if (!target) {
    return res.status(400).send('Invalid or disallowed target URL.');
  }
  req.proxyTarget = target;
  next();
});

const proxy = createProxyMiddleware({
  router: (req) => req.proxyTarget.origin,
  pathRewrite: (path, req) => req.proxyTarget.path,
  changeOrigin: true,
  ws: true,
  cookieDomainRewrite: '',
  proxyTimeout: 60000,
  timeout: 60000,
  on: {
    proxyReq: (proxyReq) => {
      proxyReq.setHeader(
        'User-Agent',
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
      );
    },
    proxyRes: (proxyRes) => {
      delete proxyRes.headers['x-frame-options'];
      delete proxyRes.headers['content-security-policy'];
    },
    error: (err, req, res) => {
      if (res && !res.headersSent) {
        res.status(502).send('Proxy error connecting to target.');
      }
    },
  },
});

app.use('/', proxy);

const server = app.listen(PORT, () => {
  console.log(`Proxy running on port ${PORT}`);
});

// Enable WebSocket upgrades on the HTTP server
server.on('upgrade', proxy.upgrade);
server.requestTimeout = 60000;
server.headersTimeout = 65000;
