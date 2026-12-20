# Web-Curl Dashboard

A self-hosted Indonesian-language dashboard and authenticated HTTP bridge for
[rayss868/MCP-Web-Curl](https://github.com/rayss868/MCP-Web-Curl).
The Basecoat UI includes web search, research, extraction, crawling, document
parsing, API requests, downloads, a screenshot gallery and paginated search history.

## Build and run

Use Docker and Git on Linux. The base image builds upstream v1.5.0 separately.

```sh
git clone https://github.com/rayss868/MCP-Web-Curl.git ../webcurl-core
git -C ../webcurl-core checkout 428c5d0edcf5153738198c6b4bf3fcbabe97baa6
docker build -f Dockerfile.base -t webcurl:428c5d0 ../webcurl-core
docker build -t webcurl-dashboard .
mkdir -p shares
sudo chown 1000 shares
sudo chmod 700 shares
export MCP_TOKEN="$(openssl rand -hex 32)"
docker run --rm -p 127.0.0.1:8080:8080 --read-only \
  --tmpfs /tmp --tmpfs /app/logs:uid=1000 --tmpfs /app/screenshots:uid=1000 \
  --tmpfs /app/user_data:uid=1000 -v "$PWD/shares:/shares" \
  -e MCP_TOKEN -e DASHBOARD_ORIGIN=http://localhost:8080 webcurl-dashboard
```

Keep the generated token in a password manager. Open http://localhost:8080
and sign in with that token. MCP clients use POST /mcp with bearer authentication.
GET /health reports readiness. Pass EXA_API_KEY and EXA_API_KEY_2 as optional
environment variables for paid fallback when keyless Exa hits a quota limit.

## Privacy and deployment

- Use a trusted private environment. Restrict outbound access to internal networks and
  metadata services. Put remote access behind TLS and set DASHBOARD_ORIGIN to the
  exact browser origin without a trailing slash.
- The browser stores the token in localStorage until logout. All token holders
  share the gallery and SQLite history, including complete query parameters and
  search results. Avoid sensitive queries. Delete records manually.
- Dashboard screenshots persist until deleted, with a 256 MB gallery limit.
  Public sharing links expire after 24 hours. Protect and back up /shares.
- The optional Linux updater in ops/ requires a trusted Docker operator.
  Customize the sample systemd unit, source directory and service user.
  Configure DOKPLOY_API_URL, DOKPLOY_API_KEY, DOKPLOY_COMPOSE_ID and WEBCURL_SHARES
  in a protected host environment file. The last variable points to the host
  directory mounted at /shares. The updater expects a webcurl-bridge image and
  local port 18877 mapped to container port 8080. All dashboard token holders
  can trigger an upgrade. Release checks run every six hours.

For frontend development use Node 22, `npm ci` and `npm run build`.
