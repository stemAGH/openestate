import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { formatDate, PERMISSIONS } from '@openestate/shared';
import { useAuth } from '../../lib/auth';
import { api } from '../../lib/api';

interface Props {
  bookingId: string;
  bookingNumber: string;
  status: string;
}

export default function BookingMilestone({ bookingId, bookingNumber, status }: Props) {
  const { hasPermission } = useAuth();
  const qc = useQueryClient();
  const [date, setDate] = useState('');
  const [review, setReview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const allot = status === 'BOOKED';
  if (!allot && status !== 'ALLOTTED') return null;
  if (!hasPermission(allot ? PERMISSIONS.POSTSALES_BOOKING_ALLOT : PERMISSIONS.POSTSALES_BOOKING_REGISTER)) return null;
  const label = allot ? 'Allotment' : 'Registration';

  async function save() {
    setSaving(true);
    setError('');
    try {
      await api('/bookings/' + bookingId + (allot ? '/allot' : '/register'), {
        method: 'POST', body: JSON.stringify({ date }),
      });
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['booking', bookingId] }),
        qc.invalidateQueries({ queryKey: ['applicant-360'] }),
      ]);
    } catch (e) {
      setError((e as Error).message);
      setSaving(false);
    }
  }

  return (
    <section className="mt-4 rounded-lg border border-line bg-surface p-4">
      <h2 className="section-title">{label}</h2>
      {review ? (
        <>
          <p className="my-3">Record {label.toLowerCase()} for {bookingNumber} on {formatDate(date)}?</p>
          <button className="btn-primary" disabled={saving} onClick={save}>Confirm {label.toLowerCase()}</button>
          <button className="ml-4 text-sm" disabled={saving} onClick={() => { setReview(false); setError(''); }}>Back</button>
        </>
      ) : (
        <div className="mt-2 flex flex-wrap items-end gap-3">
          <label className="text-sm">{label} date
            <input className="input mt-1" type="date" value={date} onChange={e => setDate(e.target.value)} />
          </label>
          <button className="btn-primary" disabled={!date} onClick={() => setReview(true)}>Review {label.toLowerCase()}</button>
        </div>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
    </section>
  );
}
