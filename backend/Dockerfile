# NAAMPATA API for Railway. All dependencies are installed on purpose: the start command runs the Prisma CLI
# (migrate deploy) and the TypeScript seed, which are dev dependencies.
FROM node:22-slim

RUN apt-get update -y && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci

COPY . .
RUN npm run build

ENV NODE_ENV=production
# Railway injects PORT; 4000 is only the local default.
EXPOSE 4000
CMD ["npm", "run", "start:railway"]
