const API = '/api';

export async function getQueries() {
  const r = await fetch(`${API}/queries`);
  if (!r.ok) throw new Error(r.statusText);
  return r.json();
}

export async function runQuery(name, params = {}) {
  const r = await fetch(`${API}/query/${encodeURIComponent(name)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  if (!r.ok) throw new Error(r.statusText);
  return r.json();
}

export async function getSource(file) {
  const r = await fetch(`${API}/source?file=${encodeURIComponent(file)}`);
  if (!r.ok) throw new Error(r.statusText);
  return r.text();
}

export async function getPackageGraph() {
  const r = await fetch(`${API}/package-graph`);
  if (!r.ok) throw new Error(r.statusText);
  return r.json();
}

export async function getFunctionNeighborhood(id) {
  const r = await fetch(`${API}/function-neighborhood?id=${encodeURIComponent(id)}`);
  if (!r.ok) throw new Error(r.statusText);
  return r.json();
}

export async function getCallChain(id, depth = 3) {
  const r = await fetch(`${API}/call-chain?id=${encodeURIComponent(id)}&depth=${depth}`);
  if (!r.ok) throw new Error(r.statusText);
  return r.json();
}

export async function getFunctionDetail(id) {
  const r = await fetch(`${API}/function-detail?id=${encodeURIComponent(id)}`);
  if (!r.ok) throw new Error(r.statusText);
  return r.json();
}

export async function search(q) {
  const r = await fetch(`${API}/search?q=${encodeURIComponent(q)}`);
  if (!r.ok) throw new Error(r.statusText);
  return r.json();
}

export async function getStats() {
  const r = await fetch(`${API}/stats`);
  if (!r.ok) throw new Error(r.statusText);
  return r.json();
}

export async function getPackageTreemap() {
  const r = await fetch(`${API}/package-treemap`);
  if (!r.ok) throw new Error(r.statusText);
  return r.json();
}

export async function getPackageFunctions(packageName) {
  const r = await fetch(`${API}/package-functions?package=${encodeURIComponent(packageName)}`);
  if (!r.ok) throw new Error(r.statusText);
  return r.json();
}

export async function getSchema() {
  const r = await fetch(`${API}/schema`);
  if (!r.ok) throw new Error(r.statusText);
  return r.json();
}
