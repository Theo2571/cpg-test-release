# Build cpg-gen (needs full repo with submodules for analysis)
FROM golang:1.25-alpine AS cpg-builder
RUN apk add --no-cache git
WORKDIR /app
COPY . .
RUN git submodule init && git submodule update --init
RUN go mod download
RUN CGO_ENABLED=0 go build -o cpg-gen .

# Build frontend
FROM node:20-alpine AS frontend-builder
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json* ./
RUN npm ci 2>/dev/null || npm install
COPY frontend/ ./
RUN npm run build

# Build server
FROM golang:1.25-alpine AS server-builder
WORKDIR /app
COPY server/go.mod ./
COPY server/*.go ./
RUN go mod tidy && go mod download
RUN CGO_ENABLED=0 go build -o cpg-server .

# Runtime (needs Go for cpg-gen package loading)
FROM golang:1.25-alpine
RUN apk add --no-cache curl git
WORKDIR /app

COPY --from=cpg-builder /app/cpg-gen /app/
COPY --from=cpg-builder /app/prometheus /app/prometheus
COPY --from=cpg-builder /app/client_golang /app/client_golang
COPY --from=cpg-builder /app/prometheus-adapter /app/prometheus-adapter
COPY --from=server-builder /app/cpg-server /app/
COPY --from=frontend-builder /app/dist /app/dist/

COPY docker-entrypoint.sh /app/

# Submodules will be cloned by entrypoint
ENV CPG_DB=/data/cpg.db
VOLUME /data

EXPOSE 8080

ENTRYPOINT ["/app/docker-entrypoint.sh"]
