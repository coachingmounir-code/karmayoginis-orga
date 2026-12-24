FROM node:22-alpine

WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm ci --omit=dev

COPY index.html style.css app.js logo.svg logo.png ./
COPY karmayoga-erneut ./karmayoga-erneut
COPY uebersicht ./uebersicht
COPY server ./server

RUN mkdir -p /app/data

ENV NODE_ENV=production
ENV PORT=3000
ENV HOST=0.0.0.0

EXPOSE 3000

CMD ["node", "server/index.js"]
