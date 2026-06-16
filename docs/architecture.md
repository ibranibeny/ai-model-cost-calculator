---
title: "Architecture"
nav_order: 4
description: "Detailed system architecture and design decisions"
permalink: /architecture/
---

# Architecture
{: .fs-8 }

Detailed technical architecture of the AI Model Cost Calculator.
{: .fs-5 .fw-300 }

---

## System Overview

```mermaid
graph TB
    %% Styling
    classDef user fill:#E3F2FD,stroke:#1565C0,stroke-width:2px,color:#0D47A1
    classDef cloudflare fill:#FFF3E0,stroke:#E65100,stroke-width:2px,color:#BF360C
    classDef azure fill:#E8EAF6,stroke:#283593,stroke-width:2px,color:#1A237E
    classDef container fill:#E8F5E9,stroke:#2E7D32,stroke-width:2px,color:#1B5E20
    classDef api fill:#FCE4EC,stroke:#880E4F,stroke-width:2px,color:#880E4F
    classDef registry fill:#F3E5F5,stroke:#6A1B9A,stroke-width:2px,color:#4A148C
    classDef endpoint fill:#FFFDE7,stroke:#F57F17,stroke-width:2px,color:#E65100

    %% Nodes
    Browser["🌐 Browser<br/><i>Desktop & Mobile</i>"]:::user

    subgraph CF["☁️ Cloudflare"]
        DNS["DNS Resolution<br/><b>aicalculator.contoso.day</b>"]:::cloudflare
        Edge["Edge TLS<br/><i>SSL/TLS Full Mode</i>"]:::cloudflare
    end

    subgraph AZ["Microsoft Azure — East US"]
        subgraph ENV["Container Apps Environment"]
            subgraph APP["🐳 ai-calculator"]
                Ingress["Ingress Controller<br/><i>HTTPS :443</i><br/>Managed SSL Certificate"]:::azure
                subgraph SVC["Express.js Server :3000"]
                    Health["GET /health<br/><i>Readiness Probe</i>"]:::endpoint
                    StaticUI["GET /<br/><i>Calculator UI</i>"]:::endpoint
                    ProxyAPI["GET /api/raw<br/><i>CORS Proxy</i>"]:::endpoint
                    CacheStats["GET /api/cache-stats"]:::endpoint
                end
                RateLimit["⚡ Rate Limiter<br/><i>100 req / 15 min</i>"]:::container
                Cache["💾 NodeCache<br/><i>5-min TTL</i>"]:::container
            end
        end
        ACR["📦 Azure Container Registry<br/><b>ca807911167cacr.azurecr.io</b><br/><i>pricing-proxy:v9</i>"]:::registry
    end

    PricesAPI["🏢 Azure Retail Prices API<br/><b>prices.azure.com</b><br/><i>Public, No Auth Required</i>"]:::api

    %% Connections
    Browser -->|"HTTPS Request"| DNS
    DNS --> Edge
    Edge -->|"Origin Pull"| Ingress
    Ingress --> Health
    Ingress --> StaticUI
    Ingress --> RateLimit
    RateLimit --> ProxyAPI
    ProxyAPI --> Cache
    Cache -->|"Cache Miss<br/>+ Pagination"| PricesAPI
    ACR -.->|"Image Pull"| APP

    %% Styling subgraphs
    style CF fill:#FFF8E1,stroke:#FF6F00,stroke-width:2px
    style AZ fill:#E3F2FD,stroke:#0D47A1,stroke-width:2px
    style ENV fill:#E8EAF6,stroke:#3949AB,stroke-width:1px
    style APP fill:#F1F8E9,stroke:#33691E,stroke-width:1px
    style SVC fill:#FFFFFF,stroke:#66BB6A,stroke-width:1px,stroke-dasharray:5
```

## Deployment Flow

```mermaid
flowchart LR
    classDef source fill:#ECEFF1,stroke:#37474F,stroke-width:2px
    classDef build fill:#E8F5E9,stroke:#2E7D32,stroke-width:2px
    classDef deploy fill:#E3F2FD,stroke:#1565C0,stroke-width:2px
    classDef live fill:#FFF3E0,stroke:#E65100,stroke-width:2px

    A["📝 Source Code<br/>GitHub"]:::source
    B["🔨 ACR Build<br/>az acr build"]:::build
    C["📦 Container Registry<br/>pricing-proxy:vN"]:::build
    D["🚀 Container App<br/>az containerapp update"]:::deploy
    E["🌍 Live<br/>aicalculator.contoso.day"]:::live

    A -->|"git push"| B
    B --> C
    C -->|"--image :vN"| D
    D -->|"Managed SSL"| E
```

## Request Sequence

```mermaid
sequenceDiagram
    autonumber
    participant 🌐 as Browser
    participant ☁️ as Cloudflare
    participant 🐳 as Container App
    participant 💾 as Cache
    participant 🏢 as Azure Prices API

    rect rgb(227, 242, 253)
        Note over 🌐,🐳: Initial Page Load
        🌐->>☁️: GET https://aicalculator.contoso.day/
        ☁️->>🐳: Forward (TLS Full)
        🐳-->>🌐: index.html (Calculator UI)
    end

    rect rgb(232, 245, 233)
        Note over 🌐,🏢: Pricing Data Fetch
        🌐->>☁️: GET /api/raw?filter=serviceName eq 'Azure OpenAI'
        ☁️->>🐳: Forward
        🐳->>🐳: Rate limit ✓ (100/15min)
        🐳->>💾: Check cache
        alt Cache Hit (< 5 min old)
            💾-->>🐳: Cached response
        else Cache Miss
            🐳->>🏢: GET prices.azure.com + paginate
            🏢-->>🐳: Items[]
            🐳->>💾: Store (TTL=5min)
        end
        🐳-->>☁️: JSON {items, count, source}
        ☁️-->>🌐: Pricing data
    end

    rect rgb(255, 243, 224)
        Note over 🌐: Client-side Rendering
        🌐->>🌐: Calculate Per-Token vs PTU costs
        🌐->>🌐: Render comparison table + chart
    end
```

## Components

| Component | Technology | Purpose |
|-----------|-----------|---------|
| Calculator UI | Single-file HTML + Chart.js | Model selection, cost calculation, comparison table |
| CORS Proxy | Express.js (Node 20) | Bypass browser CORS restrictions for Azure Prices API |
| Cache | node-cache (in-memory) | 5-min TTL to reduce upstream API calls |
| Rate Limiter | express-rate-limit | 100 requests / 15 min per IP |
| Container | Docker (node:20-alpine) | Lightweight runtime (~50MB) |
| Hosting | Azure Container Apps | Serverless containers, scale 0→3, managed SSL |
| DNS/CDN | Cloudflare | DNS resolution, optional edge caching |
| Image Store | Azure Container Registry | Container image storage and build |

---

## Design Decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| UI approach | Single HTML file | No build step, instant deploys, easy to modify |
| Server runtime | Node 20 Alpine | Lightweight (~50MB), fast startup for scale-to-zero |
| Cache layer | In-memory NodeCache | No external dependencies, sufficient for single-instance |
| Authentication | None required | Azure Retail Prices API is public |
| Hosting | Container Apps (Consumption) | Scale-to-zero = ~$0 when idle |
| DNS | Cloudflare Free | Fast propagation, optional edge proxy |

---

## Security Model

| Principle | Implementation |
|---|---|
| No secrets | Azure Retail Prices API requires no auth |
| No user data | Calculator is stateless, stores nothing |
| Rate limiting | Prevents upstream API abuse |
| HTTPS only | Container Apps enforces TLS |
| No cookies/tracking | Pure static calculation tool |

---

## Infrastructure Cost

| Component | SKU | Monthly Cost |
|---|---|---|
| Container Apps | Consumption (0.25 vCPU) | ~$0 idle, ~$5 active |
| Container Registry | Basic | ~$5 |
| Custom Domain + TLS | Managed certificate | Free |
| Cloudflare DNS | Free plan | $0 |
| **Total** | | **~$5–10/mo** |

{: .tip }
> With `--min-replicas 0`, the container scales to zero when idle. You only pay for ACR storage (~$5/mo).

---

[← API Reference]({{ site.baseurl }}{% link docs/api.md %}){: .btn .btn-outline .fs-5 .mb-4 .mb-md-0 }
