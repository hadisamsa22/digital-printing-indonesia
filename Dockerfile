FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY src ./src
COPY public ./public
COPY public-panel ./public-panel
COPY kode-sumber.tar.gz ./
USER node
CMD ["node","src/server.js"]
