FROM node:20-alpine

WORKDIR /app

# Copy workspace files
COPY package.json ./
COPY shared/package.json ./shared/
COPY game-engine/package.json ./game-engine/
COPY backend/package.json ./backend/

# Install dependencies
RUN npm install --workspaces

# Copy source code
COPY shared/ ./shared/
COPY game-engine/ ./game-engine/
COPY backend/ ./backend/

# Build
RUN npm run build:shared
RUN npm run build:engine
RUN npm run build:backend

EXPOSE 3000

CMD ["node", "backend/dist/server.js"]
