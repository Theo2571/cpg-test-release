import { useState } from 'react'
import { BrowserRouter, Routes, Route, Link, useLocation } from 'react-router-dom'
import CallGraphExplorer from './CallGraphExplorer'
import PackageArchitecture from './PackageArchitecture'
import DataFlowSlicer from './DataFlowSlicer'
import SchemaExplorer from './SchemaExplorer'

function Nav() {
  const loc = useLocation();
  const is = (path) => loc.pathname === path || loc.pathname.startsWith(path + '/');
  return (
    <nav style={navStyle}>
      <Link to="/" style={linkStyle(is('/'))}>Call Graph</Link>
      <Link to="/packages" style={linkStyle(is('/packages'))}>Package Map</Link>
      <Link to="/dataflow" style={linkStyle(is('/dataflow'))}>Data Flow</Link>
      <Link to="/schema" style={linkStyle(is('/schema'))}>Schema</Link>
    </nav>
  );
}

const navStyle = {
  display: 'flex',
  gap: '8px',
  padding: '12px 20px',
  background: 'var(--bg-panel)',
  borderBottom: '1px solid var(--border)',
};

const linkStyle = (active) => ({
  color: active ? 'var(--accent)' : 'var(--text-muted)',
  textDecoration: 'none',
  fontWeight: active ? 600 : 400,
  padding: '6px 12px',
  borderRadius: '6px',
});

function Layout({ children }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh' }}>
      <Nav />
      <div style={{ flex: 1, overflow: 'hidden' }}>{children}</div>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Layout>
        <Routes>
          <Route path="/" element={<CallGraphExplorer />} />
          <Route path="/packages" element={<PackageArchitecture />} />
          <Route path="/dataflow" element={<DataFlowSlicer />} />
          <Route path="/schema" element={<SchemaExplorer />} />
        </Routes>
      </Layout>
    </BrowserRouter>
  );
}
