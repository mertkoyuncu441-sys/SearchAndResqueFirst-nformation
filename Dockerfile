FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY public ./public
COPY server ./server
# Başlangıç verisi (iller, ekip, görseller); çalışma verisi /data biriminde tutulur
COPY data ./seed
ENV NODE_ENV=production PORT=3000 DATA_DIR=/data
EXPOSE 3000
CMD ["sh", "-c", "mkdir -p /data && cp -rn /app/seed/. /data/ && node server/index.js"]
