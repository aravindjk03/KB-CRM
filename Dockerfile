FROM node:22-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app

FROM base AS build
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci
COPY . .
RUN npm run build

FROM base AS run
ENV NODE_ENV=production PORT=3000
COPY --from=build /app ./
EXPOSE 3000
# Applies pending migrations, then starts the web app. The worker service overrides the command.
CMD ["sh", "-c", "npx prisma migrate deploy && npm start"]
