---
title: "Deploy to Azure"
nav_order: 2
description: "Step-by-step deployment to Azure Container Apps with SSL"
permalink: /deploy/
---

# Deploy to Azure Container Apps
{: .fs-8 }

Complete deployment guide with custom domain and managed TLS certificate.
{: .fs-5 .fw-300 }

---

## Prerequisites

| Requirement | Details |
|---|---|
| Azure CLI | [Install](https://learn.microsoft.com/en-us/cli/azure/install-azure-cli) and run `az login` |
| Azure Subscription | Any subscription with Container Apps access |
| Custom Domain | Optional — for SSL with your own domain |

---

## Step 1: Create Azure Resources

```bash
# Variables — customize these
RESOURCE_GROUP="rg-ai-calculator"
LOCATION="eastus"
ACR_NAME="aicalculatoracr"          # Must be globally unique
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

---

## Step 2: Build & Push Container Image

```bash
# Build directly in ACR (no local Docker needed)
az acr build \
  --registry $ACR_NAME \
  --image ai-calculator:$IMAGE_TAG \
  --file Dockerfile .
```

---

## Step 3: Deploy Container App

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

---

## Step 4: Add Custom Domain with Managed SSL

Azure Container Apps provides **free managed TLS certificates** that auto-renew.

```bash
CUSTOM_DOMAIN="calculator.yourdomain.com"

# Get the verification ID
VERIFICATION_ID=$(az containerapp show \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --query "properties.customDomainVerificationId" -o tsv)

# Get the app FQDN
APP_FQDN=$(az containerapp show \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --query "properties.configuration.ingress.fqdn" -o tsv)

echo "Add these DNS records:"
echo "  CNAME  ${CUSTOM_DOMAIN}        → ${APP_FQDN}"
echo "  TXT    asuid.${CUSTOM_DOMAIN}  → ${VERIFICATION_ID}"
```

After DNS propagation (1–5 min):

```bash
# Add custom domain
az containerapp hostname add \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --hostname $CUSTOM_DOMAIN

# Bind managed certificate
az containerapp ssl upload \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --environment $ENVIRONMENT_NAME \
  --hostname $CUSTOM_DOMAIN \
  --certificate-type ManagedCertificate
```

{: .note }
> Managed certificate provisioning takes 1–5 minutes. The domain returns a 404 until ready.

---

## Cloudflare DNS Tips

If you use **Cloudflare** as your DNS provider:

| When | Proxy Status | Reason |
|---|---|---|
| During cert provisioning | **DNS Only** (grey cloud) | Azure must see raw CNAME |
| After cert is bound | **Proxied** (orange cloud) | Optional, adds Cloudflare features |

Set SSL/TLS mode to **Full** (not "Full Strict"):
```
Cloudflare Dashboard → SSL/TLS → Overview → Full
```

---

## Update & Redeploy

```bash
IMAGE_TAG="v2"

# Rebuild
az acr build --registry $ACR_NAME --image ai-calculator:$IMAGE_TAG --file Dockerfile .

# Update
az containerapp update \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --image "$ACR_NAME.azurecr.io/ai-calculator:$IMAGE_TAG"
```

---

## Cost Estimate

| Resource | Monthly Cost |
|---|---|
| Container Apps (scale-to-zero) | **~$0** idle, ~$5 under load |
| Azure Container Registry (Basic) | **~$5/mo** |
| Custom domain + managed cert | **Free** |
| **Total** | **~$5–10/mo** |

---

[← Home]({{ site.baseurl }}/){: .btn .btn-outline .fs-5 .mb-4 .mb-md-0 .mr-2 }
[API Reference →]({{ site.baseurl }}{% link docs/api.md %}){: .btn .btn-primary .fs-5 .mb-4 .mb-md-0 }
