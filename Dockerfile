ARG CORE_IMAGE=webcurl:428c5d0
FROM node:22-bookworm-slim AS ui
WORKDIR /ui
COPY package*.json ./
RUN npm ci --no-audit --no-fund
COPY index.html app.js style.css ./
RUN npm run build

FROM ${CORE_IMAGE}
ARG CORE_VERSION=v1.5.0
LABEL webcurl.core=${CORE_VERSION}
COPY --chown=node:node search-adapter.mjs /app/build/search.js
COPY --chown=node:node logo.svg index.html app.js dashboard.mjs shot.mjs history.mjs status.mjs exa.mjs server.mjs /app/
COPY --from=ui --chown=node:node /ui/dist/style.css /app/dist/style.css
ENTRYPOINT ["node","server.mjs"]
