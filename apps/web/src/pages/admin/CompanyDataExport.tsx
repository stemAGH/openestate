import { useState } from 'react';
import { downloadFile } from '../../lib/api';

export default function CompanyDataExport() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function download() {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await downloadFile('/company/export', 'openestate-company-data.zip');
      setMessage('Your browser has started downloading the ZIP.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The download failed. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-2xl space-y-5">
      <div>
        <h1 className="page-title">Export Company Data</h1>
        <p className="mt-2 text-sm text-slate-600">
          Download your company’s business records to keep a copy or move to another system.
        </p>
      </div>
      <section className="space-y-4 rounded-md border border-slate-200 bg-white p-4 sm:p-6">
        <h2 className="section-title">CSV archive</h2>
        <p className="text-sm text-slate-700">
          One ZIP includes leads, customers, projects, bookings, payment history, broker commissions,
          and other business records. Each dataset has its own CSV with record IDs to match related rows.
        </p>
        <p className="text-sm text-slate-700">
          Customer phone numbers are masked if your account cannot view full numbers.
          Store the ZIP securely; it contains personal and financial information.
          Uploaded files and sign-in credentials are not included. This is not a restorable backup.
        </p>
        <button type="button" className="btn-primary w-full sm:w-auto" onClick={download} disabled={busy}>
          {busy ? 'Preparing CSV ZIP…' : 'Download CSV ZIP'}
        </button>
        {message && <p className="text-sm text-slate-700" role="status">{message}</p>}
        {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
      </section>
    </div>
  );
}
