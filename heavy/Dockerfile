# Rewind's heavy routes (uploads, Revi on your own paper, admin crawler) as a plain Node server: the same Next app,
# built in standalone mode by the deploy workflow into heavy/app. Runs as a Cloudflare container (site-worker.ts).
FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 NEXT_TELEMETRY_DISABLED=1
COPY app/ ./
EXPOSE 3000
CMD ["node", "server.js"]
