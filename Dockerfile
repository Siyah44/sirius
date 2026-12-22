FROM node:24-slim

WORKDIR /app

# Lightweight Node-only image (no Python/uv bloat) for fast, reliable Glama & Docker builds
RUN npm install -g mcp-proxy@6.9.0

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY mcp ./mcp
COPY config ./config
COPY scripts ./scripts

ENV NODE_ENV=production

CMD ["mcp-proxy", "--", "node", "mcp/router-server.js"]
