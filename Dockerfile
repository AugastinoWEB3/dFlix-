FROM node:22-alpine

WORKDIR /app

COPY package.json ./
RUN npm install --omit=dev

COPY server.ts tsconfig.json ./
COPY src/i18n/languages.ts ./src/i18n/languages.ts

ENV NODE_ENV=production
ENV PORT=8080
EXPOSE 8080

CMD ["node", "server.ts"]
