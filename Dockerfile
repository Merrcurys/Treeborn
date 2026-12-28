FROM --platform=$BUILDPLATFORM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json svelte.config.js vite.config.js tsconfig.json ./
RUN npm ci --no-audit --no-fund
COPY src/ src/
COPY static/ static/
RUN npm run build

FROM nginx:stable-alpine
COPY docker/nginx.conf /etc/nginx/nginx.conf
COPY --from=build /app/build/ /srv/treeborn/
USER nginx
EXPOSE 8080
ENTRYPOINT ["nginx", "-g", "daemon off;"]
