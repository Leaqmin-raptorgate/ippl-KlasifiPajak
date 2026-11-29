FROM node:22-bookworm-slim AS dependencies

USER node
WORKDIR /app

COPY --chown=node:node package.json package-lock.json ./
RUN npm ci

FROM dependencies AS build
COPY --chown=node:node . .
ENV VITE_API_BASE_URL=""
RUN npm run build

FROM nginx:stable-alpine AS runtime
ENV API_PROXY_TARGET=http://api:8000 \
    NGINX_ENVSUBST_FILTER=^API_PROXY_TARGET$
COPY --from=build /app/dist/ /usr/share/nginx/html/
COPY nginx/casaos.conf.template /etc/nginx/templates/default.conf.template
EXPOSE 8080

FROM dependencies AS development
EXPOSE 5173

CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0", "--port", "5173"]
