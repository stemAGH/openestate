import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { istDateInput, formatInr, payCommissionPaymentSchema, pickForSchema } from '@openestate/shared';
import { api } from '../../lib/api';
import { useApiMutation } from '../../lib/hooks';
import { useAuth } from '../../lib/auth';

export default function CommissionPayments() {
  const [brokerId, setBrokerId] = useState('');
  const { data, isError, isLoading } = useQuery<{ id: string; name: string }[]>({
    queryKey: ['commission-brokers'],
    queryFn: () => api('/commission-payments/brokers'),
  });
  return (
    <div className="space-y-4">
      <h1 className="page-title">Commission payments</h1>
      {isLoading && <p>Loading brokers…</p>}
      {isError && <p role="alert">Could not load brokers.</p>}
      {data?.length === 0 && <p>No brokers with commission entries yet.</p>}
      {!!data?.length && (
        <label className="block text-sm">Broker
          <select className="input mt-1" value={brokerId} onChange={e => setBrokerId(e.target.value)}>
            <option value="">Select a broker</option>
            {data.map(b => <option key={b.id} value={b.id}>{b.name} · {b.id}</option>)}
          </select>
        </label>
      )}
      {brokerId && <CommissionPanel key={brokerId} brokerId={brokerId} />}
    </div>
  );
}

interface CommissionPayment {
  id: string;
  amountPaise: string;
  status: string;
  mode: string | null;
  createdAt: string;
}

export function CommissionPanel({ brokerId }: { brokerId: string }) {
  const { hasPermission } = useAuth();
  const [error, setError] = useState('');
  const canCreatePayment = hasPermission('accounts.commission.create');
  const canApprovePayment = hasPermission('accounts.commission.approve');
  const canPayPayment = hasPermission('accounts.commission.pay');
  const { data: balance, refetch: refetchBalance } = useQuery<{ balancePaise: string }>({
    queryKey: ['broker-balance', brokerId],
    queryFn: () => api(`/commission-payments/brokers/${brokerId}/balance`),
    enabled: !!brokerId,
  });

  const { data: payments, refetch: refetchPayments } = useQuery<CommissionPayment[]>({
    queryKey: ['broker-payments', brokerId],
    queryFn: () => api(`/commission-payments/brokers/${brokerId}`),
    enabled: !!brokerId,
  });

  // ── Commission payment lifecycle (keyboard-first: focused request input, Tab to Request, Enter submits) ──
  const [requestRupees, setRequestRupees] = useState('');
  const requestMutation = useApiMutation<unknown, Record<string, unknown>>('POST', '/commission-payments');
  const approveMutation = useApiMutation<unknown, { id: string }>('POST', (b) => `/commission-payments/${b.id}/approve`);
  const [payingId, setPayingId] = useState<string | null>(null);
  const [payMode, setPayMode] = useState('NEFT');
  const [payDate, setPayDate] = useState(() => istDateInput(new Date()));
  // Direct api() call, not useApiMutation: the pay() endpoint's body is
  // .strict() (payCommissionPaymentSchema) and must NOT include the payment
  // id (that's a URL param), whereas useApiMutation's generic body-becomes-
  // JSON-payload shape has no way to exclude a field used only for the URL.
  // pickForSchema projects onto payCommissionPaymentSchema's own declared
  // keys rather than hand-listing them, so this stays correct automatically
  // if the schema ever grows a field — the same helper used for the
  // UserForm/Masters update-payload bugs, applied here for consistency.

  async function handleRequest(e?: React.FormEvent) {
    e?.preventDefault();
    setError('');
    try {
      await requestMutation.mutateAsync({ brokerId, amountPaise: String(Math.round(Number(requestRupees) * 100)) });
      setRequestRupees('');
      refetchPayments();
      refetchBalance();
    } catch (err) {
      setError((err as Error).message);
    }
  }
  async function handleApprove(id: string) {
    setError('');
    try {
      await approveMutation.mutateAsync({ id });
      refetchPayments();
    } catch (err) {
      setError((err as Error).message);
    }
  }
  async function handlePay(id: string) {
    setError('');
    try {
      await api(`/commission-payments/${id}/pay`, {
        method: 'POST',
        body: JSON.stringify(pickForSchema(payCommissionPaymentSchema, { mode: payMode, paymentDate: payDate })),
      });
      setPayingId(null);
      refetchPayments();
      refetchBalance();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-semibold text-slate-800">Commission</h2>
        {error && <p role="alert">{error}</p>}
        <p className="mt-1 text-lg font-semibold text-slate-900">
          Outstanding: {balance ? formatInr(BigInt(balance.balancePaise)) : '—'}
        </p>

        {canCreatePayment && (
          <form onSubmit={handleRequest} className="mt-3 flex items-end gap-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Request payment (₹)</label>
              <input
                tabIndex={1}
                autoFocus
                type="number"
                value={requestRupees}
                onChange={(e) => setRequestRupees(e.target.value)}
                className="mt-1 w-40 rounded-md border border-slate-300 px-2 py-1.5 text-sm"
              />
            </div>
            <button tabIndex={2} type="submit" disabled={!requestRupees} className="rounded-md bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50">
              Request
            </button>
          </form>
        )}

        <div className="mt-4 space-y-2">
          {payments?.map((p) => (
            <div key={p.id} className="flex items-center justify-between rounded-md bg-slate-50 p-2 text-sm">
              <span>
                {formatInr(BigInt(p.amountPaise))} — <span className="font-medium">{p.status}</span>
              </span>
              <div className="flex items-center gap-2">
                {p.status === 'REQUESTED' && canApprovePayment && (
                  <button onClick={() => handleApprove(p.id)} className="text-xs text-emerald-600 hover:text-emerald-800">Approve</button>
                )}
                {p.status === 'APPROVED' && canPayPayment && payingId !== p.id && (
                  <button onClick={() => setPayingId(p.id)} className="text-xs text-blue-600 hover:text-blue-800">Pay</button>
                )}
                {p.status === 'APPROVED' && payingId === p.id && (
                  <div className="flex items-center gap-1">
                    <select value={payMode} onChange={(e) => setPayMode(e.target.value)} className="rounded-md border border-slate-300 px-1 py-0.5 text-xs">
                      <option value="NEFT">NEFT</option>
                      <option value="RTGS">RTGS</option>
                      <option value="CHEQUE">CHEQUE</option>
                      <option value="CASH">CASH</option>
                    </select>
                    <input type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} className="rounded-md border border-slate-300 px-1 py-0.5 text-xs" />
                    <button onClick={() => handlePay(p.id)} className="text-xs font-medium text-emerald-600 hover:text-emerald-800">Confirm</button>
                  </div>
                )}
              </div>
            </div>
          ))}
          {payments && payments.length === 0 && <p className="text-sm text-slate-400">No payments yet</p>}
        </div>
      </section>
  );
}
