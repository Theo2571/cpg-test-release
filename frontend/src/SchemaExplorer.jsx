import { useState, useEffect } from 'react'
import { getSchema } from './api'

export default function SchemaExplorer() {
  const [schema, setSchema] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [filter, setFilter] = useState('');

  useEffect(() => {
    getSchema()
      .then(setSchema)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div style={centerStyle}>Loading schema...</div>;
  if (error) return <div style={{ ...centerStyle, color: '#f85149' }}>{error}</div>;

  const categories = [...new Set(schema.map((s) => s.category))];
  const filtered = filter
    ? schema.filter(
        (s) =>
          s.category?.toLowerCase().includes(filter.toLowerCase()) ||
          s.name?.toLowerCase().includes(filter.toLowerCase())
      )
    : schema;

  const byCat = {};
  filtered.forEach((s) => {
    const c = s.category || 'other';
    if (!byCat[c]) byCat[c] = [];
    byCat[c].push(s);
  });

  return (
    <div style={{ height: '100%', overflow: 'auto', padding: 24, maxWidth: 900, margin: '0 auto' }}>
      <h2 style={{ marginTop: 0 }}>Schema Documentation</h2>
      <p style={{ color: 'var(--text-muted)', marginBottom: 20 }}>
        The database is self-documenting. The <code>schema_docs</code> table describes every table and column.
      </p>
      <input
        placeholder="Filter by category or name..."
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
        style={{ marginBottom: 24, width: 320 }}
      />
      {Object.entries(byCat).map(([cat, items]) => (
        <div key={cat} style={{ marginBottom: 32 }}>
          <h3 style={{ fontSize: 14, color: 'var(--accent)', marginBottom: 12 }}>{cat}</h3>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th style={thStyle}>Name</th>
                <th style={thStyle}>Description</th>
                <th style={thStyle}>Example</th>
              </tr>
            </thead>
            <tbody>
              {items.map((s, i) => (
                <tr key={i}>
                  <td style={tdStyle}>
                    <code>{s.name}</code>
                  </td>
                  <td style={tdStyle}>{s.description || '—'}</td>
                  <td style={{ ...tdStyle, fontFamily: 'var(--font-mono)', fontSize: 11 }}>
                    {s.example || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}

const centerStyle = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  height: '100%',
  fontSize: 16,
};

const thStyle = {
  textAlign: 'left',
  padding: '8px 12px',
  borderBottom: '1px solid var(--border)',
  fontSize: 12,
  color: 'var(--text-muted)',
};

const tdStyle = {
  padding: '10px 12px',
  borderBottom: '1px solid var(--border)',
  fontSize: 13,
};
