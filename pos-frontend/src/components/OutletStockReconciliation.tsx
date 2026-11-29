import { useEffect, useState } from 'react';
import { getApiErrorMessage, posApi } from '../services/api';
import type { Branch } from '../types';

type StockResult = Awaited<ReturnType<typeof posApi.getOutletStockReconciliation>>;

export function OutletStockReconciliation({ outlets }: { outlets: Branch[] }) {
  const [selected, setSelected] = useState('');
  const branchId = outlets.some(b => b.id === selected) ? selected : outlets[0]?.id;
  const [input, setInput] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState<{ key: string; data?: StockResult; error?: string }>();
  const key = [branchId, search, page, refresh].join('|');
  const current = result?.key === key ? result : undefined;

  useEffect(() => {
    if (!branchId) return;
    let cancelled = false;
    posApi.getOutletStockReconciliation(branchId, search, page).then(data => {
      if (!cancelled) setResult({ key, data });
    }).catch(error => {
      if (!cancelled) setResult({ key, error: getApiErrorMessage(error, 'Could not load outlet stock.') });
    });
    return () => { cancelled = true; };
  }, [branchId, search, page, key]);

  if (!branchId) return <p className="px-4 pb-4 text-sm text-slate-500">Add a selling outlet to view its reported stock.</p>;

  return <div className="space-y-3 px-4 pb-4 text-sm">
    <p className="text-xs text-slate-600">Compare the last quantity reported by an outlet with the quantity recorded at HQ. Counts use stock units.</p>
    <form className="flex flex-wrap items-end gap-2" onSubmit={e => { e.preventDefault(); setPage(1); setSearch(input.trim()); setRefresh(n => n + 1); }}>
      <label className="text-xs font-semibold">Outlet<select className="mt-1 block rounded-lg border p-2" value={branchId}
        onChange={e => { setSelected(e.target.value); setPage(1); }}>
        {outlets.map(branch => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
      </select></label>
      <label className="text-xs font-semibold">Product or SKU<input className="mt-1 block rounded-lg border p-2"
        value={input} onChange={e => setInput(e.target.value)} /></label>
      <button className="rounded-lg bg-teal-700 px-3 py-2 text-xs font-semibold text-white">Apply</button>
    </form>
    {!current && <p role="status" className="text-slate-500">Loading outlet stock…</p>}
    {current?.error && <p role="alert" className="text-rose-700">{current.error}</p>}
    {current?.data && (
      current.data.rows.length === 0 ? <p className="text-slate-500">No stock counts match this outlet and search.</p> :
      <>
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full min-w-[610px] text-left text-xs">
            <thead className="bg-slate-100"><tr>{['Product', 'Outlet count', 'HQ count', 'Difference', 'Reported at'].map(label =>
              <th scope="col" key={label} className="px-3 py-2">{label}</th>)}</tr></thead>
            <tbody>{current.data.rows.map(row => <tr key={row.productId} className="border-t">
              <th scope="row" className="px-3 py-2">{row.productName}{row.sku && <span className="ml-2 font-normal text-slate-500">{row.sku}</span>}</th>
              <td className="px-3 py-2">{row.reportedQuantity?.toLocaleString() ?? 'Awaiting sync'}</td>
              <td className="px-3 py-2">{row.recordedQuantity?.toLocaleString() ?? 'Uncounted'}</td>
              <td className="px-3 py-2">{row.recordedQuantity == null || row.reportedQuantity == null ? '—' : (row.reportedQuantity - row.recordedQuantity).toLocaleString()}</td>
              <td className="px-3 py-2">{row.reportedAt ? new Date(row.reportedAt).toLocaleString() : '—'}</td>
            </tr>)}</tbody>
          </table>
        </div>
        {(page > 1 || current.data.hasNext) && <div className="flex items-center gap-3 text-xs">
          <button className="disabled:opacity-40" disabled={page <= 1} onClick={() => setPage(n => n - 1)}>Previous</button>
          <span>Page {page}</span>
          <button className="disabled:opacity-40" disabled={!current.data.hasNext} onClick={() => setPage(n => n + 1)}>Next</button>
        </div>}
      </>
    )}
  </div>;
}
