ARG BUILD_FROM=ghcr.io/home-assistant/amd64-base:3.20

# Frontend: CodeMirror 6 bundle (static files only, no runtime Node)
FROM node:22-alpine AS web
WORKDIR /web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

# Backend: single static Go binary
FROM golang:1.24-alpine AS server
WORKDIR /src
COPY server/ ./
RUN CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /code-editor .

FROM $BUILD_FROM
COPY --from=server /code-editor /usr/bin/code-editor
COPY --from=web /web/dist /srv/www
COPY run.sh /run.sh
RUN chmod a+x /run.sh
CMD [ "/run.sh" ]
