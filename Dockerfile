# Dùng image chính thức của Playwright (đã có sẵn Chromium + dependencies)
FROM mcr.microsoft.com/playwright:v1.47.0-noble

WORKDIR /app

# Copy package files trước để cache layer
COPY package.json ./
RUN npm install --omit=dev

# Copy source
COPY server.js tool.js ./
COPY public ./public

# Playwright image đã set sẵn PLAYWRIGHT_BROWSERS_PATH
ENV NODE_ENV=production
ENV PORT=3000

EXPOSE 3000

CMD ["node", "server.js"]