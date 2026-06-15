### Azure Container Apps image for the AI Model Cost Calculator
FROM node:20-alpine

WORKDIR /app

# Install production dependencies only (leverages Docker layer caching)
COPY package*.json ./
RUN npm install --omit=dev

# Copy the proxy server and the static calculator UI
COPY server.js ./
COPY public ./public

# Azure Container Apps routes ingress to this port
ENV PORT=3000
ENV NODE_ENV=production
EXPOSE 3000

CMD ["node", "server.js"]
