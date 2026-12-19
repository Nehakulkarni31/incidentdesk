import { useCallback, useEffect, useState } from 'react';
import { api } from './api';
import StatsBar from './components/StatsBar';
import IncidentForm from './components/IncidentForm';
import IncidentList from './components/IncidentList';
import IncidentDetail from './components/IncidentDetail';
import Pagination from './components/Pagination';

export default function App() {
  const [data, setData] = useState({ items: [], total: 0, page: 1, pages: 1 });
  const [stats, setStats] = useState({});
  const [filters, setFilters] = useState({ status: '', severity: '', overdue: '', q: '' });
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  // Debounce the search box so we do not hit the API on every keystroke.
  useEffect(() => {
    const t = setTimeout(() => { setFilters((f) => ({ ...f, q: search })); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const load = useCallback(async () => {
    try {
      const params = { page, ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v)) };
      const [list, s] = await Promise.all([api.list(params), api.stats()]);
      setData(list);
      setStats({ ...s, mtta: s.mttaMs, mttr: s.mttrMs });
      setError('');
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [filters, page]);

  useEffect(() => { load(); }, [load]);

  const openDetail = async (id) => {
    try { setSelected(await api.get(id)); setError(''); } catch (e) { setError(e.message); }
  };
  const refreshAfter = (fn) => async (...args) => {
    const result = await fn(...args);
    await load();
    return result;
  };

  const handleCreate = refreshAfter((body) => api.create(body));
  const handleStatus = refreshAfter(async (id, status) => setSelected(await api.changeStatus(id, status)));
  const handleNote = refreshAfter(async (id, message) => setSelected(await api.addNote(id, message)));
  const handleDelete = refreshAfter(async (id) => { await api.remove(id); setSelected(null); });

  const setFilter = (k) => (e) => { setFilters({ ...filters, [k]: e.target.value }); setPage(1); };

  return (
    <main className="container">
      <header>
        <h1>IncidentDesk</h1>
        <p className="muted">Track service incidents, SLAs and response times.</p>
      </header>
      {error && <p role="alert" className="error">{error}</p>}
      <StatsBar stats={stats} />
      <div className="layout">
        <div>
          <IncidentForm onSubmit={handleCreate} />
          <div className="toolbar">
            <input aria-label="Search" placeholder="Search title or service" value={search} onChange={(e) => setSearch(e.target.value)} />
            <select aria-label="Status filter" value={filters.status} onChange={setFilter('status')}>
              <option value="">All statuses</option>
              {['open', 'investigating', 'resolved'].map((s) => <option key={s}>{s}</option>)}
            </select>
            <select aria-label="Severity filter" value={filters.severity} onChange={setFilter('severity')}>
              <option value="">All severities</option>
              {['critical', 'high', 'medium', 'low'].map((s) => <option key={s}>{s}</option>)}
            </select>
            <select aria-label="SLA filter" value={filters.overdue} onChange={setFilter('overdue')}>
              <option value="">All SLAs</option>
              <option value="true">Overdue</option>
            </select>
          </div>
          {loading ? <p>Loading…</p> : <IncidentList items={data.items} onSelect={openDetail} selectedId={selected?._id} />}
          <Pagination page={data.page} pages={data.pages} onChange={setPage} />
        </div>
        {selected && <IncidentDetail incident={selected} onStatus={handleStatus} onNote={handleNote} onDelete={handleDelete} onClose={() => setSelected(null)} />}
      </div>
    </main>
  );
}
