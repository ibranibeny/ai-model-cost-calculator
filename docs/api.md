---
title: "API Reference"
nav_order: 3
description: "REST API endpoints for the pricing proxy"
permalink: /api/
---

# API Reference
{: .fs-8 }

The Express.js proxy exposes these endpoints.
{: .fs-5 .fw-300 }

---

## Endpoints

| Method | Path | Description |
|---|---|---|
| `GET` | `/` | Calculator UI (static HTML) |
| `GET` | `/health` | Health check |
| `GET` | `/api/raw` | Proxy to Azure Retail Prices API |
| `GET` | `/api/cache-stats` | Cache hit/miss statistics |

---

## GET /health

Returns server status.

**Response:**
```json
{
  "status": "ok",
  "version": "1.0.0",
  "uptime": 3600
}
```

---

## GET /api/raw

Proxies requests to `https://prices.azure.com/api/retail/prices` with CORS headers, caching, and automatic pagination.

**Query Parameters:**

| Parameter | Required | Description |
|---|---|---|
| `filter` | Yes | OData filter string (passed directly to Azure API) |

**Example:**
```
GET /api/raw?filter=serviceName eq 'Azure OpenAI Service' and priceType eq 'Consumption'
```

**Response:** Full paginated response from Azure Retail Prices API:
```json
{
  "Items": [
    {
      "retailPrice": 0.0000025,
      "unitOfMeasure": "1 Token",
      "armRegionName": "eastus",
      "meterName": "GPT-4o Input",
      "productName": "Azure OpenAI",
      "skuName": "Standard",
      ...
    }
  ],
  "Count": 54
}
```

{: .note }
> The proxy follows all `NextPageLink` URLs and returns a combined response with all items. Responses are cached for 5 minutes.

---

## GET /api/cache-stats

Returns cache performance metrics.

**Response:**
```json
{
  "hits": 142,
  "misses": 23,
  "keys": 5,
  "hitRate": "86.1%"
}
```

---

## Rate Limiting

All endpoints are rate-limited to **100 requests per 15 minutes** per IP address.

When exceeded, returns:
```
HTTP 429 Too Many Requests
```

---

## Environment Variables

| Variable | Default | Description |
|---|---|---|
| `PORT` | `3000` | Server listen port |
| `NODE_ENV` | `production` | Node environment |

{: .tip }
> No API keys or secrets are required. The Azure Retail Prices API is public and requires no authentication.

---

[← Deploy]({{ site.baseurl }}{% link docs/deploy.md %}){: .btn .btn-outline .fs-5 .mb-4 .mb-md-0 .mr-2 }
[Architecture →]({{ site.baseurl }}{% link docs/architecture.md %}){: .btn .btn-primary .fs-5 .mb-4 .mb-md-0 }
