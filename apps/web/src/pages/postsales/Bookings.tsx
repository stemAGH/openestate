import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { BOOKING_STATUS, formatDate } from '@openestate/shared';
import { api } from '../../lib/api';

interface Booking {
  id: string;
  bookingNumber: string;
  status: string;
  bookingDate: string;
  unit: { number: string };
}

export default function Bookings() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const { data, isError, isLoading } = useQuery<{ data: Booking[]; hasMore: boolean }>({
    queryKey: ['bookings', status, page],
    queryFn: () => api('/bookings?page=' + page + (status ? '&status=' + status : '')),
  });
  return (
    <section className="space-y-4">
      <h1 className="page-title">Bookings</h1>
      <label className="block max-w-xs text-sm">Booking status
        <select className="input mt-1" value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}>
          <option value="">All statuses</option>
          {Object.values(BOOKING_STATUS).map(s => <option key={s}>{s}</option>)}
        </select>
      </label>
      {isLoading && <p>Loading bookings…</p>}
      {isError && <p role="alert">Could not load bookings. Please try again.</p>}
      {data && !data.data.length && <p>No matching bookings in your team.</p>}
      {data && data.data.length > 0 && (
        <ul className="divide-y rounded-lg border border-line bg-surface">
          {data.data.map(b => (
            <li key={b.id}>
              <Link className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-slate-50" to={'/postsales/bookings/' + b.id + '/installments'}>
                <strong className="text-blue-700">{b.bookingNumber}</strong>
                <span>Unit {b.unit.number}</span><span>{formatDate(b.bookingDate)}</span><span>{b.status}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <div className="flex items-center gap-4 text-sm">
        <button disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
        <span>Page {page}</span>
        <button disabled={!data?.hasMore} onClick={() => setPage(page + 1)}>Next</button>
      </div>
    </section>
  );
}
