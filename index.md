---
title: Home
nav_order: 1
description: "Azure OpenAI Per-Token vs PTU cost calculator with live pricing"
permalink: /
---

# AI Model Cost Calculator
{: .fs-9 }

Compare Azure OpenAI model costs using **Per-Token (Pay-As-You-Go)** vs **Provisioned Throughput Unit (PTU)** pricing — powered by live data from the Azure Retail Prices API.
{: .fs-5 .fw-300 }

[Live Calculator](https://aicalculator.contoso.day){: .btn .btn-primary .fs-5 .mb-4 .mb-md-0 .mr-2 }
[View on GitHub](https://github.com/ibranibeny/ai-model-cost-calculator){: .btn .fs-5 .mb-4 .mb-md-0 }

---

## What It Does

A self-contained web application that helps you make informed decisions about Azure OpenAI pricing:

- **54+ Azure OpenAI models** with real-time pricing (GPT-4o, GPT-4.1, o3, o4-mini, etc.)
- **Side-by-side comparison** of Per-Token vs PTU costs
- **Break-even analysis** — find exactly when PTU becomes cheaper
- **Mobile-responsive** — card layout on small screens
- **Search & filter** models by name
- **No API keys required** — uses publicly available Azure Retail Prices API

---

## Architecture at a Glance

| Component | Technology | Purpose |
|---|---|---|
| 🌐 Calculator UI | Vanilla HTML/CSS/JS | Single-file app — model cards, sliders, comparison |
| ⚙️ CORS Proxy | Node.js 20 + Express 4.18 | Proxy + caching + rate limiting |
| 💾 Cache | NodeCache (in-memory) | 5-min TTL, reduces upstream API calls |
| 🛡️ Rate Limiter | express-rate-limit | 100 req / 15 min per IP |
| 📦 Container | node:20-alpine Docker | ~180 MB minimal image |
| ☁️ Hosting | Azure Container Apps | Scale-to-zero, managed TLS |
| 🌍 DNS | Cloudflare | CNAME proxy to ACA |
| 🔵 Data Source | Azure Retail Prices API | Public REST, no auth required |

---

## System Architecture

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
        API["Azure Retail Prices API<br/>prices.azure.com"]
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

---

## Request Flow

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
            API-->>Proxy: { Items: [...] }
        end
        
        Proxy->>Cache: Store (TTL = 5 min)
        Proxy-->>Browser: 200 OK (all items)
    end
    
    Browser->>Browser: Calculate Per-Token & PTU costs
    Browser->>User: Render comparison table
```

---

## Quick Start

| Step | Command |
|---|---|
| Clone | `git clone https://github.com/ibranibeny/ai-model-cost-calculator.git` |
| Install | `cd ai-model-cost-calculator && npm install` |
| Run | `npm start` → [http://localhost:3000](http://localhost:3000) |

{: .note }
> No API keys or secrets are required. The Azure Retail Prices API is public.

---

## Deployment

```mermaid
graph TB
    subgraph Dev["👨‍💻 Developer"]
        Code["Source Code"]
        Docker["Dockerfile"]
    end

    subgraph ACR["📦 Azure Container Registry"]
        Image["pricing-proxy:v9<br/>node:20-alpine"]
    end

    subgraph ACAEnv["☁️ Container Apps Environment"]
        App["ai-calculator<br/>0.25 vCPU / 0.5 GiB"]
        Ingress["External Ingress<br/>Port 3000"]
        Scale["Autoscale<br/>0 → 3 replicas"]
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

See [Deploy to Azure]({{ site.baseurl }}{% link docs/deploy.md %}) for full step-by-step instructions.

---

## Key Design Decisions

- **Single HTML file for UI** — Zero build step, instant deploy, no framework overhead
- **In-memory cache (not Redis)** — Simple deployment; single replica is sufficient
- **Scale-to-zero** — Cost ≈ $0/mo when idle; cold-start ~2s
- **No authentication** — Public tool; pricing data is already public
- **CORS proxy** — Browsers block direct API calls; proxy adds caching + rate limiting

{: .tip }
> Running cost is **~$5–10/mo** total (ACR Basic + Container Apps under light load).

---

## TABLE OF CONTENTS

- [Deploy to Azure]({{ site.baseurl }}{% link docs/deploy.md %})
- [API Reference]({{ site.baseurl }}{% link docs/api.md %})
- [Architecture Details]({{ site.baseurl }}{% link docs/architecture.md %})
- [GitHub Repo](https://github.com/ibranibeny/ai-model-cost-calculator)
