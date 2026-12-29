FROM --platform=$BUILDPLATFORM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json svelte.config.js vite.config.js tsconfig.json ./
COPY src/app.html src/app.html
RUN npm ci --no-audit --no-fund
COPY src/ src/
COPY static/ static/
RUN VITE_TREEBORN_SERVER=1 npm run build

FROM node:24-alpine
WORKDIR /app
RUN mkdir /data && chown node:node /data
COPY docker/server.mjs ./
COPY --from=build /app/build/ build/
USER node
VOLUME /data
EXPOSE 8080
CMD ["node", "server.mjs"]
