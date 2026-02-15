# CPG Explorer

Web application for exploring Code Property Graphs (CPG) — call graphs, data flow, package architecture.

---

## Prerequisites

- **Docker** and **Docker Compose** (for the recommended setup)
- Or, for local dev: **Go 1.25+**, **Node.js 18+**

---

## Quick Start (Docker)

1. **Clone the repository** (replace with your repo URL):
   ```bash
   git clone <your-repo-url>
   cd cpg-test-release
   ```

2. **Build and run:**
   ```bash
   docker compose up --build
   ```

3. **Open in browser:** http://localhost:8080

**What to expect:**
- **First run:** Docker builds the image, clones submodules, generates the ~900 MB CPG database. This takes **15–30 minutes**. You'll see logs like "Generating CPG..." — wait until "CPG Explorer listening on :8080".
- **Next runs:** Database is cached in a Docker volume. `docker compose up` starts in **seconds**.

**To stop:** `Ctrl+C` in the terminal, or `docker compose down`.

---

## Local Development (without Docker)

If you want to run the app without Docker:

1. **Clone and init submodules** (replace with your repo URL):
   ```bash
   git clone <your-repo-url>
   cd cpg-test-release
   git submodule update --init
   ```

2. **Generate the CPG database** (15–30 min, one-time):
   ```bash
   go build -o cpg-gen .
   ./cpg-gen -modules "./client_golang:github.com/prometheus/client_golang:client_golang,./prometheus-adapter:sigs.k8s.io/prometheus-adapter:adapter" ./prometheus cpg.db
   ```

3. **Build the server and frontend:**
   ```bash
   cd server && go build -o cpg-server . && cd ..
   cd frontend && npm install && npm run build
   ```

4. **Run the server:**
   ```bash
   CPG_DB=cpg.db ./server/cpg-server
   ```
   Open http://localhost:8080

5. **Optional — dev mode** (frontend hot reload):
   ```bash
   # Terminal 1:
   CPG_DB=cpg.db ./server/cpg-server

   # Terminal 2:
   cd frontend && npm run dev
   ```
   Dev server runs on a different port (e.g. 5173); configure API proxy if needed.

---

## Features

- **Call Graph Explorer** — Search functions, click to load call neighborhood (callers/callees), click nodes to view source. Graph is the central view.
- **Package Architecture Map** — Grid layout of package dependencies (~170 packages), sized by complexity, colored by module. Click a package to drill down into functions.
- **Data Flow Slicer** — Search variables/functions, trace backward or forward slices along DFG edges. **Overlay:** participating lines highlighted in source code.
- **Schema Explorer** — Browse `schema_docs` for tables, node kinds, edge kinds.

---

## Decisions & Trade-offs

| Decision | Rationale |
|----------|------------|
| **React + React Flow** | Graph visualization is central; React Flow handles 10–100 node subgraphs well with pan/zoom, minimap, and smooth edges. |
| **Go backend** | Fits the existing Go toolchain; SQLite is embedded, no extra DB server. |
| **SQLite + mutex** | SQLite connections are not safe for concurrent use. A single connection with a `sync.Mutex` serializes access; avoids connection-pool complexity for a read-only workload. |
| **Focused subgraphs** | Never render full 555k nodes; search → select → load neighborhood (10–60 nodes) keeps UI responsive. |
| **Docker volume for DB** | First run generates DB; subsequent runs reuse it so `docker compose up` is fast. |
| **Resizable panels** | Sidebars and detail panels are resizable via drag handles; improves ergonomics for different screen sizes. |
| **Source overlay for Data Flow** | Slice nodes include `file` and `line`; we collect participating lines and highlight them in the source viewer. Multi-file slices: file selector + per-file highlighting. |
| **Package Map: grid layout** | Force-directed was tried; grid gives predictable layout for ~170 nodes and clearer module grouping. |
| **No fourth module in Docker** | Assignment asked for a fourth module; Docker uses `prometheus`, `client_golang`, `prometheus-adapter` for faster builds. Local dev can add `alertmanager` via `-modules`. |

---
