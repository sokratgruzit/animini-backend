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

CMD npx prisma migrate deploy && if [ "$IS_WORKER" = "true" ]; then node dist/workers/moderation.js; else node dist/server.js; fi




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

# # Ensure prompts are in dist
# RUN mkdir -p dist/prompts && (cp -r src/prompts/* dist/prompts/ || true)

# # Force reset database to clear all data and sync new schema
# CMD npx prisma db push --force-reset && \
#     if [ "$IS_WORKER" = "true" ]; then \
#       node dist/workers/moderation.js; \
#     else \
#       node dist/server.js; \
#     fi