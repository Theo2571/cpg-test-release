package main

import (
	"encoding/json"
	"log"
	"net/http"
	"os"
	"strings"
	"sync"

	"zombiezen.com/go/sqlite"
	"zombiezen.com/go/sqlite/sqlitex"
)

var dbMu sync.Mutex

func main() {
	dbPath := os.Getenv("CPG_DB")
	if dbPath == "" {
		dbPath = "cpg.db"
	}
	if _, err := os.Stat(dbPath); os.IsNotExist(err) {
		log.Fatalf("Database not found: %s. Run cpg-gen first.", dbPath)
	}

	conn, err := sqlite.OpenConn(dbPath, sqlite.OpenReadOnly)
	if err != nil {
		log.Fatalf("Open DB: %v", err)
	}
	defer conn.Close()

	mux := http.NewServeMux()

	// API: list queries
	mux.HandleFunc("GET /api/queries", func(w http.ResponseWriter, r *http.Request) {
		dbMu.Lock()
		defer dbMu.Unlock()
		var rows []map[string]any
		err := sqlitex.ExecuteTransient(conn, "SELECT name, description FROM queries ORDER BY name",
			&sqlitex.ExecOptions{
				ResultFunc: func(stmt *sqlite.Stmt) error {
					rows = append(rows, map[string]any{
						"name":        stmt.ColumnText(0),
						"description": stmt.ColumnText(1),
					})
					return nil
				},
			})
		if err != nil {
			http.Error(w, err.Error(), 500)
			return
		}
		json.NewEncoder(w).Encode(rows)
	})

	// API: run query with params
	mux.HandleFunc("POST /api/query/{name}", func(w http.ResponseWriter, r *http.Request) {
		dbMu.Lock()
		defer dbMu.Unlock()
		name := r.PathValue("name")
		var params map[string]string
		if err := json.NewDecoder(r.Body).Decode(&params); err != nil && r.ContentLength > 0 {
			http.Error(w, "Invalid JSON", 400)
			return
		}
		if params == nil {
			params = make(map[string]string)
		}

		var sql string
		err := sqlitex.ExecuteTransient(conn, "SELECT sql FROM queries WHERE name = ?",
			&sqlitex.ExecOptions{
				Args: []any{name},
				ResultFunc: func(stmt *sqlite.Stmt) error {
					sql = stmt.ColumnText(0)
					return nil
				},
			})
		if err != nil || sql == "" {
			http.Error(w, "Query not found", 404)
			return
		}

		// Replace :param placeholders
		for k, v := range params {
			sql = strings.ReplaceAll(sql, ":"+k, "'"+strings.ReplaceAll(v, "'", "''")+"'")
		}

		var rows []map[string]any
		err = sqlitex.ExecuteTransient(conn, sql,
			&sqlitex.ExecOptions{
				ResultFunc: func(stmt *sqlite.Stmt) error {
					row := make(map[string]any)
					for i := 0; i < stmt.ColumnCount(); i++ {
						row[stmt.ColumnName(i)] = columnValue(stmt, i)
					}
					rows = append(rows, row)
					return nil
				},
			})
		if err != nil {
			http.Error(w, err.Error(), 500)
			return
		}
		json.NewEncoder(w).Encode(rows)
	})

	// API: schema docs
	mux.HandleFunc("GET /api/schema", func(w http.ResponseWriter, r *http.Request) {
		dbMu.Lock()
		defer dbMu.Unlock()
		var rows []map[string]any
		err := sqlitex.ExecuteTransient(conn, "SELECT category, name, description, example FROM schema_docs ORDER BY category, name",
			&sqlitex.ExecOptions{
				ResultFunc: func(stmt *sqlite.Stmt) error {
					rows = append(rows, map[string]any{
						"category":   stmt.ColumnText(0),
						"name":       stmt.ColumnText(1),
						"description": stmt.ColumnText(2),
						"example":    stmt.ColumnText(3),
					})
					return nil
				},
			})
		if err != nil {
			http.Error(w, err.Error(), 500)
			return
		}
		json.NewEncoder(w).Encode(rows)
	})

	// API: get source code
	mux.HandleFunc("GET /api/source", func(w http.ResponseWriter, r *http.Request) {
		dbMu.Lock()
		defer dbMu.Unlock()
		file := r.URL.Query().Get("file")
		if file == "" {
			http.Error(w, "file param required", 400)
			return
		}
		var content string
		err := sqlitex.ExecuteTransient(conn, "SELECT content FROM sources WHERE file = ?",
			&sqlitex.ExecOptions{
				Args: []any{file},
				ResultFunc: func(stmt *sqlite.Stmt) error {
					content = stmt.ColumnText(0)
					return nil
				},
			})
		if err != nil || content == "" {
			http.Error(w, "Not found", 404)
			return
		}
		w.Header().Set("Content-Type", "text/plain; charset=utf-8")
		w.Write([]byte(content))
	})

	// API: package graph for architecture map
	mux.HandleFunc("GET /api/package-graph", func(w http.ResponseWriter, r *http.Request) {
		dbMu.Lock()
		defer dbMu.Unlock()
		var rows []map[string]any
		err := sqlitex.ExecuteTransient(conn, "SELECT source, target, weight FROM dashboard_package_graph ORDER BY weight DESC",
			&sqlitex.ExecOptions{
				ResultFunc: func(stmt *sqlite.Stmt) error {
					rows = append(rows, map[string]any{
						"source": stmt.ColumnText(0),
						"target": stmt.ColumnText(1),
						"weight": stmt.ColumnInt64(2),
					})
					return nil
				},
			})
		if err != nil {
			http.Error(w, err.Error(), 500)
			return
		}
		json.NewEncoder(w).Encode(rows)
	})

	// API: function neighborhood (call graph)
	mux.HandleFunc("GET /api/function-neighborhood", func(w http.ResponseWriter, r *http.Request) {
		dbMu.Lock()
		defer dbMu.Unlock()
		id := r.URL.Query().Get("id")
		if id == "" {
			http.Error(w, "id param required", 400)
			return
		}
		var rows []map[string]any
		sql := `SELECT 'caller' AS direction, n.id, n.name, n.package, n.file, n.line
  FROM edges e JOIN nodes n ON n.id = e.source
  WHERE e.target = ? AND e.kind = 'call' AND n.kind = 'function'
  UNION ALL
  SELECT 'callee' AS direction, n.id, n.name, n.package, n.file, n.line
  FROM edges e JOIN nodes n ON n.id = e.target
  WHERE e.source = ? AND e.kind = 'call' AND n.kind = 'function'
  ORDER BY direction, name`
		err := sqlitex.ExecuteTransient(conn, sql,
			&sqlitex.ExecOptions{
				Args: []any{id, id},
				ResultFunc: func(stmt *sqlite.Stmt) error {
					rows = append(rows, map[string]any{
						"direction": stmt.ColumnText(0),
						"id":       stmt.ColumnText(1),
						"name":     stmt.ColumnText(2),
						"package":  stmt.ColumnText(3),
						"file":     stmt.ColumnText(4),
						"line":     stmt.ColumnInt64(5),
					})
					return nil
				},
			})
		if err != nil {
			http.Error(w, err.Error(), 500)
			return
		}
		json.NewEncoder(w).Encode(rows)
	})

	// API: call chain (BFS from function)
	mux.HandleFunc("GET /api/call-chain", func(w http.ResponseWriter, r *http.Request) {
		dbMu.Lock()
		defer dbMu.Unlock()
		id := r.URL.Query().Get("id")
		maxDepth := r.URL.Query().Get("depth")
		if maxDepth == "" {
			maxDepth = "3"
		}
		if id == "" {
			http.Error(w, "id param required", 400)
			return
		}
		sql := `WITH RECURSIVE chain(id, depth, path) AS (
  SELECT target, 1, source || ' -> ' || target FROM edges WHERE source = ? AND kind = 'call'
  UNION ALL
  SELECT e.target, chain.depth + 1, chain.path || ' -> ' || e.target
  FROM chain JOIN edges e ON e.source = chain.id AND e.kind = 'call'
  WHERE chain.depth < ` + maxDepth + `
)
SELECT id, depth, path FROM chain`
		var rows []map[string]any
		err := sqlitex.ExecuteTransient(conn, sql,
			&sqlitex.ExecOptions{
				Args: []any{id},
				ResultFunc: func(stmt *sqlite.Stmt) error {
					rows = append(rows, map[string]any{
						"id":    stmt.ColumnText(0),
						"depth": stmt.ColumnInt64(1),
						"path":  stmt.ColumnText(2),
					})
					return nil
				},
			})
		if err != nil {
			http.Error(w, err.Error(), 500)
			return
		}
		json.NewEncoder(w).Encode(rows)
	})

	// API: function detail
	mux.HandleFunc("GET /api/function-detail", func(w http.ResponseWriter, r *http.Request) {
		dbMu.Lock()
		defer dbMu.Unlock()
		id := r.URL.Query().Get("id")
		if id == "" {
			http.Error(w, "id param required", 400)
			return
		}
		var row map[string]any
		err := sqlitex.ExecuteTransient(conn, "SELECT * FROM dashboard_function_detail WHERE function_id = ?",
			&sqlitex.ExecOptions{
				Args: []any{id},
				ResultFunc: func(stmt *sqlite.Stmt) error {
					row = make(map[string]any)
					for i := 0; i < stmt.ColumnCount(); i++ {
						row[stmt.ColumnName(i)] = columnValue(stmt, i)
					}
					return nil
				},
			})
		if err != nil || row == nil {
			http.Error(w, "Not found", 404)
			return
		}
		json.NewEncoder(w).Encode(row)
	})

	// API: symbol search
	mux.HandleFunc("GET /api/search", func(w http.ResponseWriter, r *http.Request) {
		dbMu.Lock()
		defer dbMu.Unlock()
		q := r.URL.Query().Get("q")
		if q == "" {
			http.Error(w, "q param required", 400)
			return
		}
		pattern := "%" + q + "%"
		var rows []map[string]any
		sql := `SELECT id, name, kind, package, file, line FROM nodes 
WHERE kind IN ('function','package','file') AND name LIKE ? 
ORDER BY kind, name LIMIT 50`
		err := sqlitex.ExecuteTransient(conn, sql,
			&sqlitex.ExecOptions{
				Args: []any{pattern},
				ResultFunc: func(stmt *sqlite.Stmt) error {
					rows = append(rows, map[string]any{
						"id":      stmt.ColumnText(0),
						"name":    stmt.ColumnText(1),
						"kind":    stmt.ColumnText(2),
						"package": stmt.ColumnText(3),
						"file":    stmt.ColumnText(4),
						"line":    stmt.ColumnInt64(5),
					})
					return nil
				},
			})
		if err != nil {
			http.Error(w, err.Error(), 500)
			return
		}
		json.NewEncoder(w).Encode(rows)
	})

	// API: functions in a package (for drill-down from package graph)
	mux.HandleFunc("GET /api/package-functions", func(w http.ResponseWriter, r *http.Request) {
		dbMu.Lock()
		defer dbMu.Unlock()
		pkg := r.URL.Query().Get("package")
		if pkg == "" {
			http.Error(w, "package param required", 400)
			return
		}
		var rows []map[string]any
		err := sqlitex.ExecuteTransient(conn, "SELECT function_id, name, file, line, complexity, fan_in, fan_out FROM dashboard_function_detail WHERE package = ? ORDER BY complexity DESC LIMIT 100",
			&sqlitex.ExecOptions{
				Args: []any{pkg},
				ResultFunc: func(stmt *sqlite.Stmt) error {
					rows = append(rows, map[string]any{
						"function_id": stmt.ColumnText(0),
						"name":        stmt.ColumnText(1),
						"file":        stmt.ColumnText(2),
						"line":        stmt.ColumnInt64(3),
						"complexity":  stmt.ColumnInt64(4),
						"fan_in":      stmt.ColumnInt64(5),
						"fan_out":     stmt.ColumnInt64(6),
					})
					return nil
				},
			})
		if err != nil {
			http.Error(w, err.Error(), 500)
			return
		}
		json.NewEncoder(w).Encode(rows)
	})

	// API: package treemap
	mux.HandleFunc("GET /api/package-treemap", func(w http.ResponseWriter, r *http.Request) {
		dbMu.Lock()
		defer dbMu.Unlock()
		var rows []map[string]any
		err := sqlitex.ExecuteTransient(conn, "SELECT package, file_count, function_count, total_loc, total_complexity, avg_complexity FROM dashboard_package_treemap ORDER BY total_complexity DESC",
			&sqlitex.ExecOptions{
				ResultFunc: func(stmt *sqlite.Stmt) error {
					rows = append(rows, map[string]any{
						"package":  stmt.ColumnText(0),
						"file_count": stmt.ColumnInt64(1),
						"function_count": stmt.ColumnInt64(2),
						"total_loc": stmt.ColumnInt64(3),
						"total_complexity": stmt.ColumnInt64(4),
						"avg_complexity": stmt.ColumnFloat(5),
					})
					return nil
				},
			})
		if err != nil {
			http.Error(w, err.Error(), 500)
			return
		}
		json.NewEncoder(w).Encode(rows)
	})

	// API: stats
	mux.HandleFunc("GET /api/stats", func(w http.ResponseWriter, r *http.Request) {
		dbMu.Lock()
		defer dbMu.Unlock()
		var nodes, edges int64
		sqlitex.ExecuteTransient(conn, "SELECT COUNT(*) FROM nodes", &sqlitex.ExecOptions{ResultFunc: func(s *sqlite.Stmt) error { nodes = s.ColumnInt64(0); return nil }})
		sqlitex.ExecuteTransient(conn, "SELECT COUNT(*) FROM edges", &sqlitex.ExecOptions{ResultFunc: func(s *sqlite.Stmt) error { edges = s.ColumnInt64(0); return nil }})
		json.NewEncoder(w).Encode(map[string]any{"nodes": nodes, "edges": edges})
	})

	// Static files (frontend) - SPA fallback for client-side routes
	mux.HandleFunc("GET /", func(w http.ResponseWriter, r *http.Request) {
		path := "dist" + r.URL.Path
		if r.URL.Path == "/" {
			path = "dist/index.html"
		}
		if info, err := os.Stat(path); err == nil && !info.IsDir() {
			http.ServeFile(w, r, path)
			return
		}
		http.ServeFile(w, r, "dist/index.html")
	})

	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	log.Printf("CPG Explorer listening on :%s", port)
	log.Fatal(http.ListenAndServe(":"+port, cors(mux)))
}

func columnValue(stmt *sqlite.Stmt, i int) any {
	switch stmt.ColumnType(i) {
	case sqlite.TypeInteger:
		return stmt.ColumnInt64(i)
	case sqlite.TypeFloat:
		return stmt.ColumnFloat(i)
	case sqlite.TypeText:
		return stmt.ColumnText(i)
	case sqlite.TypeNull:
		return nil
	default:
		return stmt.ColumnText(i)
	}
}

func cors(h http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
		if r.Method == "OPTIONS" {
			w.WriteHeader(204)
			return
		}
		h.ServeHTTP(w, r)
	})
}
