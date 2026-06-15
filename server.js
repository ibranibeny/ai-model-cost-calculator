// Azure Retail Prices API Proxy — Container Apps deployment
// Provides a CORS-enabled passthrough so a browser can read
// live Azure retail prices, which the upstream API does not expose via CORS.
// Run locally with: node server.js   (listens on PORT, default 3000)

const express = require('express');
const axios = require('axios');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const NodeCache = require('node-cache');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const AZURE_PRICES_URL = 'https://prices.azure.com/api/retail/prices';

// 5 minute cache to limit upstream calls
const cache = new NodeCache({ stdTTL: 300, checkperiod: 60 });

// Rate limit: 100 requests / 15 min / IP
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: 'Too many requests from this IP, please try again later.'
});

app.use(cors());            // permissive CORS — public, read-only pricing data
app.use(express.json());
app.use(limiter);

// Health probe (used by Container Apps ingress / readiness)
app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    service: 'Azure Pricing API Proxy',
    timestamp: new Date().toISOString(),
    version: '1.0.0'
  });
});

// Raw passthrough: accepts an exact OData $filter and returns ALL matching
// items, following NextPageLink. This is what the calculator front-end calls.
app.get('/api/raw', async (req, res) => {
  try {
    const filter = req.query.filter;
    if (!filter) {
      return res.status(400).json({ error: "Missing 'filter' query parameter" });
    }

    const cacheKey = `raw:${filter}`;
    const cached = cache.get(cacheKey);
    if (cached) return res.json({ ...cached, source: 'cache' });

    const items = [];
    let url = AZURE_PRICES_URL;
    let params = { '$filter': filter, '$top': 1000 };
    let guard = 0;

    while (url && guard < 10) {
      const response = await axios.get(url, { params, timeout: 10000 });
      (response.data.Items || []).forEach(i => items.push(i));
      url = response.data.NextPageLink || null;
      params = undefined; // NextPageLink already carries the query string
      guard++;
    }

    const payload = {
      items,
      count: items.length,
      timestamp: new Date().toISOString(),
      filterUsed: filter
    };
    cache.set(cacheKey, payload);
    res.json({ ...payload, source: 'azure-api' });
  } catch (error) {
    const statusCode = error.response ? error.response.status : 502;
    res.status(statusCode).json({
      error: 'Failed to fetch from Azure Retail Prices API',
      details: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

// Cache stats (handy for debugging)
app.get('/api/cache-stats', (req, res) => {
  const stats = cache.getStats();
  res.json({ hits: stats.hits, misses: stats.misses, keys: stats.keys });
});

// Serve the calculator UI (and any other static assets) from ./public.
// Placed AFTER API routes so /health and /api/* always resolve first.
app.use(express.static(path.join(__dirname, 'public')));

// 404
app.use((req, res) => {
  res.status(404).json({
    error: 'Endpoint not found',
    availableEndpoints: ['GET /  (calculator UI)', 'GET /health', 'GET /api/raw?filter=...', 'GET /api/cache-stats']
  });
});

app.listen(PORT, () => {
  console.log(`Azure Pricing Proxy listening on port ${PORT}`);
});

module.exports = app;
