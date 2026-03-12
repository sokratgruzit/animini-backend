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

# CMD npx prisma migrate deploy && if [ "$IS_WORKER" = "true" ]; then node dist/workers/moderation.js; else node dist/server.js; fi

CMD npx prisma migrate reset --force && \
    npx prisma migrate deploy && \
    npx ts-node prisma/seed.ts && \
    (if [ "$IS_WORKER" = "true" ]; then node dist/workers/moderation.js; else node dist/server.js; fi)
