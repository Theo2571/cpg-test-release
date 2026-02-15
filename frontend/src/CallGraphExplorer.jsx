import { useState, useCallback } from 'react'
import { ResizablePanel } from './ResizablePanel'
import ReactFlow, {
  Background,
  Controls,
  MiniMap,
  useNodesState,
  useEdgesState,
  addEdge,
  MarkerType,
  ReactFlowProvider,
  Panel,
  Handle,
  Position,
} from 'reactflow'
import 'reactflow/dist/style.css'
import { getFunctionNeighborhood, getCallChain, getSource, search } from './api'

function FunctionNode({ data }) {
  const isCenter = data.isCenter;
  return (
    <div
      style={{
        padding: '10px 14px',
        background: isCenter ? 'var(--accent)' : 'var(--bg-elevated)',
        border: `1px solid ${isCenter ? 'var(--accent)' : 'var(--border)'}`,
        borderRadius: '8px',
        minWidth: 180,
        color: isCenter ? '#fff' : 'var(--text)',
      }}
    >
      <Handle type="target" position={Position.Left} id="in" />
      <Handle type="source" position={Position.Right} id="out" />
      <div style={{ fontWeight: 600, marginBottom: 4 }}>{data.label}</div>
      <div style={{ fontSize: 10, opacity: 0.85 }}>{data.package || ''}</div>
      {data.file && (
        <div style={{ fontSize: 10, opacity: 0.7 }}>{data.file}:{data.line}</div>
      )}
    </div>
  );
}

const nodeTypes = { function: FunctionNode };

function CallGraphExplorerInner() {
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [searchQ, setSearchQ] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [sourceCode, setSourceCode] = useState(null);
  const [selectedNode, setSelectedNode] = useState(null);
  const [error, setError] = useState(null);

  const onConnect = useCallback(
    (params) => setEdges((eds) => addEdge(params, eds)),
    [setEdges]
  );

  const doSearch = async () => {
    if (!searchQ.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const r = await search(searchQ.trim());
      setResults(r.filter((x) => x.kind === 'function'));
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const loadNeighborhood = async (id, name, pkg, file, line) => {
    setLoading(true);
    setError(null);
    setSourceCode(null);
    setSelectedNode({ id, name, pkg, file, line });
    try {
      const neighborhood = await getFunctionNeighborhood(id);
      const nodeMap = new Map();
      const center = {
        id,
        type: 'function',
        position: { x: 400, y: 250 },
        data: { label: name, package: pkg, file, line, isCenter: true },
      };
      nodeMap.set(id, center);

      let yCaller = 50;
      let yCallee = 450;
      const newEdges = [];

      for (const row of neighborhood) {
        const nid = row.id;
        if (!nodeMap.has(nid)) {
          const pos = row.direction === 'caller'
            ? { x: 100, y: yCaller }
            : { x: 700, y: yCallee };
          nodeMap.set(nid, {
            id: nid,
            type: 'function',
            position: pos,
            data: {
              label: row.name,
              package: row.package,
              file: row.file,
              line: row.line,
              isCenter: false,
            },
          });
          if (row.direction === 'caller') yCaller += 80;
          else yCallee += 80;
        }
        const strokeColor = row.direction === 'caller' ? '#f0883e' : '#56d364';
        const edge = {
          id: `${row.direction}-${row.id}-${id}`,
          source: row.direction === 'caller' ? nid : id,
          target: row.direction === 'caller' ? id : nid,
          sourceHandle: 'out',
          targetHandle: 'in',
          type: 'smoothstep',
          markerEnd: { type: MarkerType.ArrowClosed, color: strokeColor },
          style: {
            stroke: strokeColor,
            strokeWidth: 4,
            strokeOpacity: 1,
          },
          className: row.direction,
        };
        newEdges.push(edge);
      }

      setNodes(Array.from(nodeMap.values()));
      setEdges(newEdges);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const loadSource = async (file) => {
    if (!file) return;
    setLoading(true);
    try {
      const code = await getSource(file);
      setSourceCode({ file, code });
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const onNodeClick = useCallback((_, node) => {
    const d = node.data;
    if (d.file) loadSource(d.file);
  }, []);

  return (
    <div style={{ display: 'flex', height: '100%' }}>
      <ResizablePanel defaultWidth={240} minWidth={180} maxWidth={450} side="left">
        <div style={sidebarStyle}>
        <h3 style={{ margin: '0 0 12px 0', fontSize: 16 }}>Search & Explore</h3>
        <div style={{ display: 'flex', gap: 8, marginBottom: 12, minWidth: 0 }}>
          <input
            placeholder="Search functions..."
            value={searchQ}
            onChange={(e) => setSearchQ(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && doSearch()}
            style={{ flex: 1, minWidth: 0 }}
          />
          <button className="primary" onClick={doSearch} style={{ flexShrink: 0 }}>Search</button>
        </div>
        {error && <div style={{ color: '#f85149', fontSize: 12, marginBottom: 8 }}>{error}</div>}
        {loading && <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>Loading...</div>}
        <div style={{ overflow: 'auto', flex: 1 }}>
          {results.map((r) => (
            <div
              key={r.id}
              style={resultItemStyle}
              onClick={() => loadNeighborhood(r.id, r.name, r.package, r.file, r.line)}
            >
              <div style={{ fontWeight: 500 }}>{r.name}</div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{r.package}</div>
            </div>
          ))}
        </div>
        </div>
      </ResizablePanel>

      <div style={{ flex: 1, position: 'relative', minWidth: 0 }}>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          onNodeClick={onNodeClick}
          nodeTypes={nodeTypes}
          defaultEdgeOptions={{
            style: { stroke: '#58a6ff', strokeWidth: 4, strokeOpacity: 1 },
            type: 'smoothstep',
          }}
          fitView
          fitViewOptions={{ padding: 0.2 }}
        >
          <Background color="var(--border)" gap={16} />
          <Controls />
          <MiniMap
            nodeColor={(n) => (n.data.isCenter ? 'var(--accent)' : 'var(--bg-elevated)')}
            maskColor="rgba(0,0,0,0.6)"
          />
          <Panel position="top-left">
            <div style={{ background: 'var(--bg-panel)', padding: 8, borderRadius: 8, fontSize: 12 }}>
              Click a search result to load call graph. Click a node to view source.
            </div>
          </Panel>
        </ReactFlow>
      </div>

      {sourceCode && (
        <ResizablePanel defaultWidth={380} minWidth={280} maxWidth={700} side="right">
          <div style={sourcePanelStyle}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <strong>{sourceCode.file}</strong>
              <button onClick={() => setSourceCode(null)}>Close</button>
            </div>
            <pre style={preStyle}>{sourceCode.code}</pre>
          </div>
        </ResizablePanel>
      )}
    </div>
  );
}

export default function CallGraphExplorer() {
  return (
    <ReactFlowProvider>
      <CallGraphExplorerInner />
    </ReactFlowProvider>
  );
}

const sidebarStyle = {
  width: '100%',
  height: '100%',
  background: 'var(--bg-panel)',
  borderRight: '1px solid var(--border)',
  padding: 16,
  display: 'flex',
  flexDirection: 'column',
  minWidth: 0,
  overflow: 'hidden',
};

const resultItemStyle = {
  padding: '10px 12px',
  marginBottom: 6,
  background: 'var(--bg-elevated)',
  borderRadius: 6,
  cursor: 'pointer',
};

const sourcePanelStyle = {
  width: '100%',
  height: '100%',
  background: 'var(--bg-panel)',
  borderLeft: '1px solid var(--border)',
  padding: 16,
  overflow: 'hidden',
  display: 'flex',
  flexDirection: 'column',
  minWidth: 0,
};

const preStyle = {
  margin: 0,
  fontSize: 11,
  fontFamily: 'var(--font-mono)',
  overflow: 'auto',
  flex: 1,
  whiteSpace: 'pre',
};
