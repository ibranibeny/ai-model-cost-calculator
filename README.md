# AI Model Cost Calculator

A self-contained web application that calculates and compares costs for Azure OpenAI models using both **Per-Token (Pay-As-You-Go)** and **Provisioned Throughput Unit (PTU)** pricing. Live pricing is fetched from the [Azure Retail Prices API](https://learn.microsoft.com/en-us/rest/api/cost-management/retail-prices/azure-retail-prices).

**Live Demo**: [https://aicalculator.contoso.day](https://aicalculator.contoso.day/)

![Calculator Screenshot](docs/screenshot.png)

## Features

- **54 Azure OpenAI models** with live pricing (GPT-4o, GPT-4.1, o3, o4-mini, etc.)
- **Side-by-side comparison** of Per-Token vs PTU costs
- **Break-even analysis** — find when PTU becomes cheaper
- **Mobile-responsive** — card layout on small screens
- **Search/filter** models by name
- **CORS proxy** — browser-safe access to Azure Retail Prices API
- **Rate limiting & caching** — 5-min cache, 100 req/15min per IP

## Architecture

### System Overview

The application follows a **client → proxy → API** pattern. The browser-based calculator UI communicates with an Express.js CORS proxy, which in turn fetches live pricing data from Microsoft's public Azure Retail Prices API.

```mermaid
graph LR
    subgraph Client["🌐 Browser"]
        UI["Calculator UI<br/>(Single-page HTML)"]
    end

    subgraph ACA["☁️ Azure Container Apps"]
        direction TB
        Proxy["Express.js Proxy<br/>server.js"]
        Cache["NodeCache<br/>(5-min TTL)"]
        RL["Rate Limiter<br/>(100 req/15min)"]
        Proxy --> Cache
        Proxy --> RL
    end

    subgraph Azure["🔵 Microsoft"]
        API["Azure Retail Prices API<br/>prices.azure.com<br/>(public, no auth)"]
    end

    subgraph DNS["🌍 DNS / TLS"]
        CF["Cloudflare DNS"]
        Cert["Azure Managed<br/>TLS Certificate"]
    end

    UI -->|"HTTPS GET /api/raw?filter=..."| Proxy
    Proxy -->|"GET /api/retail/prices"| API
    CF -->|"CNAME → ACA FQDN"| ACA
    Cert -.->|"Auto-renew"| ACA

    style Client fill:#e8f4fd,stroke:#1976d2
    style ACA fill:#e8f5e9,stroke:#388e3c
    style Azure fill:#fff3e0,stroke:#f57c00
    style DNS fill:#f3e5f5,stroke:#7b1fa2
```

### Why a CORS Proxy?

The Azure Retail Prices API (`prices.azure.com`) does not set `Access-Control-Allow-Origin` headers, so browsers block direct `fetch()` calls from a client-side app. The Express proxy solves this by:

1. **Adding CORS headers** — Allows any origin to call `/api/raw`
2. **Caching responses** — 5-minute TTL reduces redundant API calls (pricing data rarely changes intra-day)
3. **Rate limiting** — Protects the upstream API from abuse (100 requests per 15 min per IP)
4. **Pagination handling** — Follows `NextPageLink` to fetch all matching SKUs in one call

### Request Flow (Sequence)

```mermaid
sequenceDiagram
    participant User as 👤 User
    participant Browser as 🌐 Browser
    participant Proxy as ⚙️ Express Proxy
    participant Cache as 💾 NodeCache
    participant API as 🔵 Azure Prices API

    User->>Browser: Select models & parameters
    Browser->>Proxy: GET /api/raw?filter=serviceName eq 'Azure OpenAI Service'
    
    alt Cache HIT
        Proxy->>Cache: Check cache key
        Cache-->>Proxy: Return cached response
        Proxy-->>Browser: 200 OK (cached data)
    else Cache MISS
        Proxy->>Cache: Check cache key
        Cache-->>Proxy: null
        Proxy->>API: GET https://prices.azure.com/api/retail/prices?$filter=...
        API-->>Proxy: { Items: [...], NextPageLink: "..." }
        
        loop While NextPageLink exists
            Proxy->>API: GET NextPageLink
            API-->>Proxy: { Items: [...], NextPageLink: ... }
        end
        
        Proxy->>Cache: Store (TTL = 5 min)
        Proxy-->>Browser: 200 OK (all items)
    end
    
    Browser->>Browser: Calculate Per-Token & PTU costs
    Browser->>User: Render comparison table
```

### Deployment Architecture

```mermaid
graph TB
    subgraph Dev["👨‍💻 Developer Machine"]
        Code["Source Code"]
        Docker["Dockerfile"]
    end

    subgraph ACR["📦 Azure Container Registry"]
        Image["pricing-proxy:v9<br/>node:20-alpine"]
    end

    subgraph ACAEnv["☁️ Container Apps Environment"]
        direction TB
        App["ai-calculator<br/>0.25 vCPU / 0.5 GiB"]
        Ingress["External Ingress<br/>Port 3000"]
        Scale["Autoscale<br/>0 → 3 replicas"]
        App --- Ingress
        App --- Scale
    end

    subgraph Internet["🌍 Internet"]
        Domain["aicalculator.contoso.day"]
        Users["End Users"]
    end

    Code -->|"az acr build"| ACR
    ACR -->|"Image pull"| ACAEnv
    Domain -->|"CNAME + TLS"| Ingress
    Users -->|"HTTPS"| Domain

    style Dev fill:#fce4ec,stroke:#c62828
    style ACR fill:#e3f2fd,stroke:#1565c0
    style ACAEnv fill:#e8f5e9,stroke:#2e7d32
    style Internet fill:#fff8e1,stroke:#f9a825
```

### Component Details

| Component | Technology | Purpose |
|-----------|-----------|---------|
| **Calculator UI** | Vanilla HTML/CSS/JS | Single-file app with 54+ model cards, sliders, search, side-by-side comparison |
| **Express Proxy** | Node.js 20 + Express 4.18 | CORS proxy, caching, rate limiting, static file serving |
| **NodeCache** | `node-cache` (in-memory) | 5-min TTL cache to reduce upstream API calls |
| **Rate Limiter** | `express-rate-limit` | 100 requests / 15 min per IP |
| **Container** | `node:20-alpine` Docker | Minimal ~180 MB image |
| **Hosting** | Azure Container Apps | Serverless containers, scale-to-zero, managed TLS |
| **DNS** | Cloudflare | DNS proxy, CNAME to ACA FQDN |
| **Pricing Source** | Azure Retail Prices API | Public REST API, no auth required |

### Design Decisions

| Decision | Rationale |
|----------|-----------|
| **Single HTML file for UI** | Zero build step, instant deploy, no framework overhead |
| **In-memory cache (not Redis)** | Simple deployment, single-replica is sufficient for this workload |
| **Scale-to-zero** | Cost = ~$0/mo when idle; container cold-starts in ~2s |
| **No authentication** | Public tool — pricing data is already public |
| **Proxy instead of direct API** | Browser CORS restriction; also enables caching & rate-limiting |

## Quick Start (Local)

```bash
# Clone
git clone https://github.com/<your-org>/ai-model-cost-calculator.git
cd ai-model-cost-calculator

# Install
npm install

# Run
npm start
# → http://localhost:3000
```

## Project Structure

```
ai-model-cost-calculator/
├── server.js           # Express proxy + static file server
├── package.json        # Dependencies (express, axios, cors, etc.)
├── Dockerfile          # Container image (node:20-alpine)
├── .dockerignore       # Excludes node_modules, .git, etc.
├── public/
│   └── index.html      # Calculator UI (single-file HTML app)
├── docs/
│   └── screenshot.png  # (optional) App screenshot
└── README.md           # This file
```

---

## Deploy to Azure Container Apps (with SSL)

### Prerequisites

- [Azure CLI](https://learn.microsoft.com/en-us/cli/azure/install-azure-cli) (`az`) installed
- An Azure subscription
- A custom domain (optional, for SSL with your own domain)

### Step 1: Create Azure Resources

```bash
# Variables — customize these
RESOURCE_GROUP="rg-ai-calculator"
LOCATION="eastus"
ACR_NAME="aicalculatoracr"          # Must be globally unique, lowercase
APP_NAME="ai-calculator"
ENVIRONMENT_NAME="ai-calc-env"
IMAGE_TAG="v1"

# Create resource group
az group create --name $RESOURCE_GROUP --location $LOCATION

# Create Azure Container Registry
az acr create \
  --resource-group $RESOURCE_GROUP \
  --name $ACR_NAME \
  --sku Basic \
  --admin-enabled true

# Create Container Apps environment
az containerapp env create \
  --name $ENVIRONMENT_NAME \
  --resource-group $RESOURCE_GROUP \
  --location $LOCATION
```

### Step 2: Build & Push Container Image

```bash
# Build directly in ACR (no local Docker needed)
az acr build \
  --registry $ACR_NAME \
  --image ai-calculator:$IMAGE_TAG \
  --file Dockerfile .
```

### Step 3: Deploy Container App

```bash
# Get ACR credentials
ACR_PASSWORD=$(az acr credential show --name $ACR_NAME --query "passwords[0].value" -o tsv)

# Create the container app
az containerapp create \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --environment $ENVIRONMENT_NAME \
  --image "$ACR_NAME.azurecr.io/ai-calculator:$IMAGE_TAG" \
  --registry-server "$ACR_NAME.azurecr.io" \
  --registry-username $ACR_NAME \
  --registry-password $ACR_PASSWORD \
  --target-port 3000 \
  --ingress external \
  --min-replicas 0 \
  --max-replicas 3 \
  --cpu 0.25 \
  --memory 0.5Gi

# Get the default FQDN
az containerapp show \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --query "properties.configuration.ingress.fqdn" -o tsv
```

Your app is now live at `https://<app-name>.<environment-id>.<region>.azurecontainerapps.io`

### Step 4: Add Custom Domain with SSL

#### Option A: Azure Managed Certificate (Free, recommended)

Azure Container Apps provides **free managed TLS certificates** that auto-renew.

```bash
CUSTOM_DOMAIN="calculator.yourdomain.com"

# 1. Get the verification ID for your container app
VERIFICATION_ID=$(az containerapp show \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --query "properties.customDomainVerificationId" -o tsv)

# 2. Get the app FQDN
APP_FQDN=$(az containerapp show \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --query "properties.configuration.ingress.fqdn" -o tsv)

echo "Add these DNS records at your registrar/DNS provider:"
echo ""
echo "  CNAME  ${CUSTOM_DOMAIN}        → ${APP_FQDN}"
echo "  TXT    asuid.${CUSTOM_DOMAIN}  → ${VERIFICATION_ID}"
```

**Add those DNS records**, then wait for propagation (1–5 minutes).

```bash
# 3. Add the custom domain to your container app
az containerapp hostname add \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --hostname $CUSTOM_DOMAIN

# 4. Create and bind a managed certificate
az containerapp ssl upload \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --environment $ENVIRONMENT_NAME \
  --hostname $CUSTOM_DOMAIN \
  --certificate-type ManagedCertificate
```

> **Note**: Managed certificate provisioning takes 1–5 minutes. The domain will return a 404 until the certificate is ready.

#### Option B: Bring Your Own Certificate

```bash
# Upload a PFX certificate
az containerapp ssl upload \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --environment $ENVIRONMENT_NAME \
  --hostname $CUSTOM_DOMAIN \
  --certificate-file ./your-cert.pfx \
  --certificate-password "your-pfx-password"
```

### Cloudflare + Azure Container Apps (Important!)

If you use **Cloudflare** as your DNS provider:

1. **During certificate provisioning**: Set the CNAME proxy status to **DNS only** (grey cloud icon). Azure must see the raw CNAME to validate domain ownership.

2. **After certificate is bound**: You can re-enable the Cloudflare proxy (orange cloud) if desired.

3. **SSL mode**: Set Cloudflare SSL/TLS mode to **Full** (not "Full Strict") since Azure manages its own certificate.

```
Cloudflare Dashboard → SSL/TLS → Overview → Full
```

---

## Update & Redeploy

After making changes to the calculator or proxy:

```bash
# Increment the tag
IMAGE_TAG="v2"

# Rebuild in ACR
az acr build \
  --registry $ACR_NAME \
  --image ai-calculator:$IMAGE_TAG \
  --file Dockerfile .

# Update the container app
az containerapp update \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --image "$ACR_NAME.azurecr.io/ai-calculator:$IMAGE_TAG"
```

---

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3000` | Port the server listens on |
| `NODE_ENV` | `production` | Node environment |

No API keys or secrets are required — the Azure Retail Prices API is public.

---

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/` | Calculator UI |
| `GET` | `/health` | Health check (JSON) |
| `GET` | `/api/raw?filter=...` | Proxy to Azure Retail Prices API |
| `GET` | `/api/cache-stats` | Cache hit/miss statistics |

---

## Cost

Running this on Azure Container Apps with `--min-replicas 0`:

| Resource | Estimated Monthly Cost |
|----------|----------------------|
| Container Apps (scale to zero) | **~$0** when idle, ~$5/mo under light use |
| Azure Container Registry (Basic) | **~$5/mo** |
| Custom domain + managed cert | **Free** |
| **Total** | **~$5–10/mo** |

---

## License

MIT
