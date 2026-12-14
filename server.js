const express = require('express');
const { createProxyMiddleware } = require('http-proxy-middleware');

const app = express();
const PORT = process.env.PORT || 3000;
const DEFAULT_TARGET = 'https://deadshot.io';

// Add only domains you intentionally allow through your proxy
const ALLOWED_HOSTS = new Set([
  'cinejoy.pk',
  'www.cinejoy.pk',
  'nitro.car',
  'www.nitro.car',
  'www.deadshot.io',
  'deadshot.io',
]);

function getTargetFromReq(req) {
  if (!req.query.url) return DEFAULT_TARGET;
  try {
    const parsed = new URL(req.query.url);
    if (!['http:', 'https:'].includes(parsed.protocol)) return null;
    if (!ALLOWED_HOSTS.has(parsed.hostname)) return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

function attachCommonHandlers(proxyReq, req) {
  if (!getTargetFromReq(req)) {
    proxyReq.destroy(new Error('Blocked or invalid target URL'));
    return;
  }
  proxyReq.setHeader(
    'User-Agent',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
  );
}

function cleanResponseHeaders(proxyRes) {
  delete proxyRes.headers['x-frame-options'];
  delete proxyRes.headers['content-security-policy'];
}

app.use(
  '/fetch',
  createProxyMiddleware({
    router: (req) => getTargetFromReq(req) || DEFAULT_TARGET,
    changeOrigin: true,
    cookieDomainRewrite: '',
    proxyTimeout: 120000,
    timeout: 120000,
    pathRewrite: (path, req) => {
      if (!req.query.url) return path;
      const parsed = new URL(req.query.url);
      return `${parsed.pathname}${parsed.search}` || '/';
    },
    on: {
      proxyReq: attachCommonHandlers,
      proxyRes: cleanResponseHeaders,
      error: (err, req, res) => {
        if (!res.headersSent) {
          res.status(400).send('Invalid or disallowed target URL.');
        }
      },
    },
  })
);

app.use(
  '/',
  createProxyMiddleware({
    target: DEFAULT_TARGET,
    changeOrigin: true,
    cookieDomainRewrite: '',
    proxyTimeout: 120000,
    timeout: 120000,
    on: {
      proxyReq: attachCommonHandlers,
      proxyRes: cleanResponseHeaders,
    },
  })
);

const server = app.listen(PORT, () => {
  console.log(`Proxy running on port ${PORT}`);
});

server.requestTimeout = 120000;
server.headersTimeout = 125000;
