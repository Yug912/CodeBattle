# CodeBattle API + judge (Day 5)
# The judge starts sibling containers through the host Docker socket, so the image needs only the docker CLI.
FROM node:22-alpine

RUN apk add --no-cache docker-cli tini
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY src ./src

ENV NODE_ENV=production \
    PORT=4000 \
    JUDGE_MODE=docker
EXPOSE 4000

HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=3 \
  CMD wget -qO- http://127.0.0.1:4000/api/health || exit 1

# tini forwards SIGTERM so graceful shutdown works. Seeding is an idempotent upsert, so it's safe on every boot.
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["sh", "-c", "node src/seed/seed.js && node src/index.js"]
