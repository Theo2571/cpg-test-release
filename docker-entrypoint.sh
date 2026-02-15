#!/bin/sh
set -e

DB_PATH="${CPG_DB:-/data/cpg.db}"
MODULES_ARG="./client_golang:github.com/prometheus/client_golang:client_golang,./prometheus-adapter:sigs.k8s.io/prometheus-adapter:adapter"

if [ ! -f "$DB_PATH" ]; then
  echo "Database not found. Generating CPG from pre-cloned submodules (this may take 15-30 minutes)..."
  
  mkdir -p "$(dirname "$DB_PATH")"
  ./cpg-gen -modules "$MODULES_ARG" ./prometheus "$DB_PATH" || {
    echo "CPG generation failed. If submodules are missing, ensure they are cloned."
    echo "You can run manually: git submodule update --init && ./cpg-gen -modules '$MODULES_ARG' ./prometheus $DB_PATH"
    exit 1
  }
  echo "CPG database generated successfully."
else
  echo "Using existing database at $DB_PATH"
fi

export CPG_DB="$DB_PATH"
exec ./cpg-server
