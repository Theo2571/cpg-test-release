import { useState, useEffect, useCallback } from 'react'
import { ResizablePanel } from './ResizablePanel'
import ReactFlow, {
  Background,
  Controls,
  MiniMap,
  useNodesState,
  useEdgesState,
  MarkerType,
  ReactFlowProvider,
  Panel,
} from 'reactflow'
import 'reactflow/dist/style.css'
import { getPackageGraph, getPackageTreemap, getPackageFunctions } from './api'

const GRID_COLS = 10;
const GRID_SPACING = 160;

function PackageNode({ data }) {
  const label = (data.label || '').length > 12 ? (data.label || '').slice(0, 10) + '…' : (data.label || '');
  const h = Math.max(48, Math.min(80, 40 + (data.complexity || 0) / 80));
  return (
    <div
      style={{
        width: 100,
        height: h,
        borderRadius: 8,
        background: data.color || 'var(--accent)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: 11,
        fontWeight: 600,
        textAlign: 'center',
        padding: '6px 8px',
        color: '#fff',
        boxShadow: '0 2px 8px rgba(0,0,0,0.3)',
        cursor: 'pointer',
      }}
      title={data.fullName || data.label}
    >
      {label}
    </div>
  );
}

const nodeTypes = { package: PackageNode };

const MODULE_COLORS = {
  scrape: '#f0883e',
  storage: '#56d364',
  discovery: '#58a6ff',
  tsdb: '#bc8cff',
  web: '#79c0ff',
  config: '#7ee787',
  rules: '#ffa657',
  adapter: '#d2a8ff',
  client_golang: '#a5d6ff',
  alertmanager: '#ff7b72',
};

function getColor(pkg) {
  for (const [mod, color] of Object.entries(MODULE_COLORS)) {
    if (pkg.startsWith(mod) || pkg.includes(mod)) return color;
  }
  return 'var(--border)';
}

function PackageArchitectureInner() {
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showAll, setShowAll] = useState(false);
  const [selectedPackage, setSelectedPackage] = useState(null);
  const [packageFunctions, setPackageFunctions] = useState([]);
  const [functionsLoading, setFunctionsLoading] = useState(false);

  const onNodeClick = useCallback((_, node) => {
    const pkg = node.id;
    setSelectedPackage(pkg);
    setFunctionsLoading(true);
    setPackageFunctions([]);
    getPackageFunctions(pkg)
      .then(setPackageFunctions)
      .catch(() => setPackageFunctions([]))
      .finally(() => setFunctionsLoading(false));
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const [graph, treemap] = await Promise.all([
          getPackageGraph(),
          getPackageTreemap(),
        ]);
        const treemapByPkg = {};
        treemap.forEach((t) => { treemapByPkg[t.package] = t; });

        const pkgWeight = {};
        graph.forEach((e) => {
          pkgWeight[e.source] = (pkgWeight[e.source] || 0) + e.weight;
          pkgWeight[e.target] = (pkgWeight[e.target] || 0) + e.weight;
        });

        const pkgList = Object.keys(pkgWeight)
          .sort((a, b) => (pkgWeight[b] || 0) - (pkgWeight[a] || 0));
        const limit = showAll ? pkgList.length : 60;
        const selected = pkgList.slice(0, limit);
        const selectedSet = new Set(selected);

        const positions = {};
        selected.forEach((p, i) => {
          const col = i % GRID_COLS;
          const row = Math.floor(i / GRID_COLS);
          positions[p] = { x: col * GRID_SPACING, y: row * GRID_SPACING };
        });

        const nodeList = selected.map((p) => {
          const tm = treemapByPkg[p];
          return {
            id: p,
            type: 'package',
            position: positions[p],
            data: {
              label: p.split('/').pop() || p,
              fullName: p,
              weight: pkgWeight[p] || 0,
              complexity: tm?.total_complexity || 0,
              color: getColor(p),
            },
          };
        });

        const filteredEdges = graph.filter((e) => selectedSet.has(e.source) && selectedSet.has(e.target));
        const sortedEdges = [...filteredEdges].sort((a, b) => b.weight - a.weight).slice(0, 80);
        const edgeList = sortedEdges.map((e, i) => ({
          id: `e-${i}`,
          source: e.source,
          target: e.target,
          type: 'smoothstep',
          markerEnd: { type: MarkerType.ArrowClosed, color: '#79c0ff' },
          style: { stroke: '#79c0ff', strokeWidth: 2, opacity: 0.9 },
        }));

        if (!cancelled) {
          setNodes(nodeList);
          setEdges(edgeList);
        }
      } catch (e) {
        if (!cancelled) setError(e.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [showAll]);

  if (loading) return <div style={centerStyle}>Loading package graph...</div>;
  if (error) return <div style={{ ...centerStyle, color: '#f85149' }}>{error}</div>;

  return (
    <div style={{ display: 'flex', width: '100%', height: '100%' }}>
      <div style={{ flex: 1, position: 'relative' }}>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onNodeClick={onNodeClick}
          nodeTypes={nodeTypes}
          fitView
          fitViewOptions={{ padding: 0.15, maxZoom: 1.2 }}
        >
          <Background color="var(--border)" gap={16} />
          <Controls />
          <MiniMap nodeColor={(n) => n.data.color || 'var(--bg-elevated)'} maskColor="rgba(0,0,0,0.6)" />
          <Panel position="top-left">
            <div style={{ background: 'var(--bg-panel)', padding: 12, borderRadius: 8, fontSize: 13 }}>
              <strong>Package Dependency Graph</strong>
              <p style={{ margin: '8px 0 0', opacity: 0.8 }}>
                Click a package to see its functions. Node size = complexity. Colors = module.
              </p>
              <button
                onClick={() => setShowAll((v) => !v)}
                style={{ marginTop: 10, fontSize: 12 }}
              >
                {showAll ? 'Top 60 packages' : 'Show all packages'}
              </button>
            </div>
          </Panel>
        </ReactFlow>
      </div>

      {selectedPackage && (
        <ResizablePanel defaultWidth={320} minWidth={260} maxWidth={600} side="right">
          <div style={{
            width: '100%',
            height: '100%',
            background: 'var(--bg-panel)',
            borderLeft: '1px solid var(--border)',
            padding: 16,
            overflow: 'auto',
            display: 'flex',
            flexDirection: 'column',
            minWidth: 0,
          }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <strong style={{ fontSize: 14 }}>{selectedPackage}</strong>
            <button onClick={() => setSelectedPackage(null)} style={{ fontSize: 12 }}>Close</button>
          </div>
          <h4 style={{ margin: '0 0 8px', fontSize: 12, color: 'var(--text-muted)' }}>Functions</h4>
          {functionsLoading && <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>Loading...</div>}
          {!functionsLoading && packageFunctions.length === 0 && (
            <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>No functions found</div>
          )}
          {!functionsLoading && packageFunctions.length > 0 && (
            <div style={{ overflow: 'auto', flex: 1 }}>
              {packageFunctions.map((f) => (
                <div
                  key={f.function_id}
                  style={{
                    padding: '8px 10px',
                    marginBottom: 6,
                    background: 'var(--bg-elevated)',
                    borderRadius: 6,
                    fontSize: 12,
                    fontFamily: 'var(--font-mono)',
                    cursor: 'default',
                  }}
                  title={`${f.file}:${f.line} · complexity: ${f.complexity}`}
                >
                  <div style={{ fontWeight: 500 }}>{f.name}</div>
                  <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                    {f.file}:{f.line} · cc:{f.complexity} · in:{f.fan_in} out:{f.fan_out}
                  </div>
                </div>
              ))}
            </div>
          )}
          </div>
        </ResizablePanel>
      )}
    </div>
  );
}

export default function PackageArchitecture() {
  return (
    <ReactFlowProvider>
      <PackageArchitectureInner />
    </ReactFlowProvider>
  );
}

const centerStyle = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  height: '100%',
  fontSize: 16,
};
