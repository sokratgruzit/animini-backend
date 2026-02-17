# FROM node:20-slim

# RUN apt-get update && \
#     apt-get install -y ffmpeg && \
#     rm -rf /var/lib/apt/lists/*

# WORKDIR /app

# COPY package*.json ./
# COPY prisma ./prisma/

# RUN npm install
# RUN npx prisma generate

# COPY . .

# CMD ["npm", "run", "dev"]

# production version above for us

# FROM node:20-slim

# RUN apt-get update && \
#     apt-get install -y ffmpeg && \
#     rm -rf /var/lib/apt/lists/*

# WORKDIR /app

# COPY package*.json ./
# COPY prisma ./prisma/

# RUN npm install
# RUN npx prisma generate

# COPY . .

# RUN npm run build

# RUN cp -r src/prompts dist/prompts || mkdir -p dist/prompts && cp src/prompts/* dist/prompts/

# CMD npx prisma migrate deploy && if [ "$IS_WORKER" = "true" ]; then node dist/workers/moderation.js; else node dist/server.js; fi

FROM node:20-slim

RUN apt-get update && \
    apt-get install -y ffmpeg && \
    rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package*.json ./
COPY prisma ./prisma/

RUN npm install
RUN npx prisma generate

COPY . .

RUN npm run build

RUN cp -r src/prompts dist/prompts || mkdir -p dist/prompts && cp src/prompts/* dist/prompts/

# 1. Помечаем проблемную миграцию как примененную (чтобы не было ошибки P3009)
# 2. Накатываем все остальные миграции (migrate deploy)
# 3. Запускаем приложение
CMD npx prisma migrate resolve --applied 20260125033407_initial_schema_with_genres && \
    npx prisma migrate deploy && \
    if [ "$IS_WORKER" = "true" ]; then node dist/workers/moderation.js; else node dist/server.js; fi

