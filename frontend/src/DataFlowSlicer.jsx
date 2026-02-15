import { useState } from 'react'
import { ResizablePanel } from './ResizablePanel'
import { runQuery, getSource, search } from './api'

export default function DataFlowSlicer() {
  const [searchQ, setSearchQ] = useState('');
  const [results, setResults] = useState([]);
  const [selected, setSelected] = useState(null);
  const [sliceData, setSliceData] = useState(null);
  const [direction, setDirection] = useState('backward');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [sourceCode, setSourceCode] = useState(null);

  const doSearch = async () => {
    if (!searchQ.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const r = await search(searchQ.trim());
      setResults(r.filter((x) => ['function', 'local', 'parameter', 'result', 'call'].includes(x.kind)));
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const runSlice = async (id) => {
    setSelected(id);
    setLoading(true);
    setError(null);
    try {
      const q = direction === 'backward' ? 'backward_slice' : 'forward_slice';
      const rows = await runQuery(q, { node_id: id });
      setSliceData(rows);

      // Build highlighted lines per file: { file -> Set(line) }
      const linesByFile = {};
      for (const n of rows) {
        if (!n.file) continue;
        if (!linesByFile[n.file]) linesByFile[n.file] = new Set();
        const start = n.line ?? 0;
        const end = n.end_line ?? n.line ?? start;
        for (let L = start; L <= end; L++) linesByFile[n.file].add(L);
      }
      const files = Object.keys(linesByFile);
      if (files.length === 0) {
        setSourceCode(null);
        return;
      }
      const fileCounts = files.map((f) => ({ file: f, count: rows.filter((r) => r.file === f).length }));
      fileCounts.sort((a, b) => b.count - a.count);
      const primary = fileCounts[0].file;
      const filesToLoad = fileCounts.map((x) => x.file);
      const sources = await Promise.all(filesToLoad.map((f) => getSource(f).then((c) => [f, c])));
      const sourceByFile = Object.fromEntries(sources);
      setSourceCode({
        file: primary,
        sourceByFile,
        linesByFile,
        files: fileCounts.map((x) => x.file),
      });
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ display: 'flex', height: '100%' }}>
      <ResizablePanel defaultWidth={200} minWidth={160} maxWidth={400} side="left">
        <div style={sidebarStyle}>
        <h3 style={{ margin: '0 0 12px 0', fontSize: 16 }}>Data Flow Slice</h3>
        <div style={{ display: 'flex', gap: 8, marginBottom: 12, minWidth: 0 }}>
          <input
            placeholder="Search variables/functions..."
            value={searchQ}
            onChange={(e) => setSearchQ(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && doSearch()}
            style={{ flex: 1, minWidth: 0 }}
          />
          <button className="primary" onClick={doSearch} style={{ flexShrink: 0 }}>Search</button>
        </div>
        <div style={{ marginBottom: 12 }}>
          <label style={{ marginRight: 8 }}>Direction:</label>
          <select value={direction} onChange={(e) => setDirection(e.target.value)}>
            <option value="backward">Backward (definitions → use)</option>
            <option value="forward">Forward (use → affected)</option>
          </select>
        </div>
        {error && <div style={{ color: '#f85149', fontSize: 12, marginBottom: 8 }}>{error}</div>}
        {loading && <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>Loading...</div>}
        <div style={{ overflow: 'auto', flex: 1 }}>
          {results.map((r) => (
            <div
              key={r.id}
              style={{ ...resultItemStyle, opacity: selected === r.id ? 1 : 0.9 }}
              onClick={() => runSlice(r.id)}
            >
              <div style={{ fontWeight: 500 }}>{r.name}</div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{r.kind} · {r.package}</div>
            </div>
          ))}
        </div>
        </div>
      </ResizablePanel>

      <div style={{
        flex: 1,
        overflow: 'auto',
        padding: 36,
        minWidth: 0,
        minHeight: '100%',
      }}>
        {sliceData && (
          <>
            <h3 style={{ marginTop: 0, fontSize: 18 }}>Data Flow Slice ({sliceData.length} nodes)</h3>
            <p style={{ color: 'var(--text-muted)', marginBottom: 20, fontSize: 13 }}>
              Nodes in the {direction === 'backward' ? 'backward' : 'forward'} slice — {direction === 'backward' ? 'definitions that flow to' : 'nodes affected by'} the selected node.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, marginBottom: 28 }}>
              {sliceData.slice(0, 80).map((r, i) => (
                <span
                  key={i}
                  style={{
                    padding: '10px 16px',
                    background: 'var(--bg-elevated)',
                    borderRadius: 8,
                    fontSize: 14,
                    fontFamily: 'var(--font-mono)',
                    border: '1px solid var(--border)',
                  }}
                  title={r.id || r.name}
                >
                  {(r.id || r.name || '').toString().slice(0, 50)}
                  {(r.id || r.name || '').toString().length > 50 ? '…' : ''}
                </span>
              ))}
              {sliceData.length > 80 && (
                <span style={{ color: 'var(--text-muted)', alignSelf: 'center' }}>+{sliceData.length - 80} more</span>
              )}
            </div>
          </>
        )}
        {!sliceData && !loading && (
          <div style={{ color: 'var(--text-muted)', textAlign: 'center', marginTop: 120, fontSize: 15 }}>
            Search for a variable or function, then click to trace data flow.
          </div>
        )}
      </div>

      {sourceCode && (
        <ResizablePanel defaultWidth={340} minWidth={280} maxWidth={700} side="right">
          <div style={sourcePanelStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 8, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
              {sourceCode.files.length > 1 ? (
                <select
                  value={sourceCode.file}
                  onChange={(e) => setSourceCode((prev) => ({ ...prev, file: e.target.value }))}
                  style={{ flex: 1, minWidth: 0, maxWidth: 200 }}
                >
                  {sourceCode.files.map((f) => (
                    <option key={f} value={f}>{f}</option>
                  ))}
                </select>
              ) : (
                <strong style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{sourceCode.file}</strong>
              )}
            </div>
            <button onClick={() => setSourceCode(null)}>Close</button>
          </div>
          <SourceWithHighlight
            code={sourceCode.sourceByFile[sourceCode.file] || ''}
            highlightedLines={sourceCode.linesByFile[sourceCode.file]}
          />
          </div>
        </ResizablePanel>
      )}
    </div>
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

function SourceWithHighlight({ code, highlightedLines }) {
  const lines = (code || '').split('\n');
  const highlightSet = highlightedLines || new Set();
  return (
    <pre style={preStyle}>
      {lines.map((line, i) => {
        const lineNum = i + 1;
        const isHighlighted = highlightSet.has(lineNum);
        return (
          <div
            key={i}
            style={{
              display: 'block',
              backgroundColor: isHighlighted ? 'rgba(56, 139, 253, 0.2)' : 'transparent',
              borderLeft: isHighlighted ? '3px solid var(--accent)' : '3px solid transparent',
              paddingLeft: 4,
              marginLeft: -4,
            }}
          >
            <span style={{ color: 'var(--text-muted)', marginRight: 12, userSelect: 'none', width: 32, display: 'inline-block', textAlign: 'right' }}>
              {lineNum}
            </span>
            {line || '\u00a0'}
          </div>
        );
      })}
    </pre>
  );
}
