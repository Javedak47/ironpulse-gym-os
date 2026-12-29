import { useEffect, useMemo, useState } from 'react';
import {
  Copy,
  Download,
  IndianRupee,
  Link2,
  MessageCircle,
  Plus,
  Printer,
  Receipt,
  Trash2
} from 'lucide-react';
import {
  buildUpiAppLinks,
  buildUpiUri,
  buildWhatsAppUrl,
  exportToCsv,
  formatDateShort,
  formatINR,
  isCollectedPayment,
  nextInvoiceNo,
  todayISO
} from '../lib/automation.js';
import { getAuthHeaderToken } from '../firebase.js';
import Modal from './Modal.jsx';
import QrCodeImg from './QrCode.jsx';

export default function BillingView({
  gym,
  members,
  plans,
  payments,
  expenses,
  canDelete = true,
  canViewFinance = true,
  razorpayConfigured = false,
  onSavePayment,
  onUpdatePaymentStatus,
  onSavePlan,
  onDeletePlan,
  onSaveExpense,
  onDeleteExpense,
  onToast
}) {
  const [subTab, setSubTab] = useState('payments');
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [expModalOpen, setExpModalOpen] = useState(false);
  const [invoicePay, setInvoicePay] = useState(null);
  const [creatingLink, setCreatingLink] = useState(false);
  const [paymentLinkUrl, setPaymentLinkUrl] = useState('');

  const triggerPrint = (mode = 'a4') => {
    document.body.dataset.printMode = mode;
    const cleanup = () => {
      delete document.body.dataset.printMode;
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
    setTimeout(cleanup, 2500);
  };

  const handleCreateRazorpayLink = async (inv) => {
    if (!inv) return;
    setCreatingLink(true);
    setPaymentLinkUrl('');
    try {
      const token = await getAuthHeaderToken();
      const resp = await fetch('/api/payments/razorpay/create-link', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          amount: inv.totalAmount,
          invoiceNo: inv.invoiceNo,
          memberName: inv.memberName,
          memberPhone: inv.memberPhone,
          paymentId: inv.id || '',
          memberId: inv.memberId || '',
          upiId: gym?.upiId || '',
          payeeName: gym?.upiPayeeName || gym?.name || 'IronPulse'
        })
      });
      const data = await resp.json().catch(() => ({}));
      if (resp.ok && data.shortUrl) {
        setPaymentLinkUrl(data.shortUrl);
        navigator.clipboard?.writeText(data.shortUrl);
        onToast?.('Razorpay payment link ban gaya & copy ho gaya!', 'ok');
      } else if (data.upiUri) {
        navigator.clipboard?.writeText(data.upiUri);
        onToast?.('Razorpay keys unset — All-UPI payment link copy kar diya!', 'ok');
      } else {
        onToast?.(data.error || 'Payment link create nahi hua (Google Sign-In check karein).', 'err');
      }
    } catch {
      onToast?.('Payment link server se connect nahi hua.', 'err');
    } finally {
      setCreatingLink(false);
    }
  };

  const [payForm, setPayForm] = useState({
    memberId: '',
    planId: '',
    discount: 0,
    gstRate: gym?.gstEnabled ? gym?.gstRate ?? 18 : 0,
    method: 'upi',
    status: 'paid',
    paidNow: '',
    reference: '',
    paidDate: todayISO(),
    extendMembership: true,
    notes: ''
  });

  const [planForm, setPlanForm] = useState({
    name: '',
    durationDays: 30,
    price: 2200,
    gstRate: 18,
    category: 'strength',
    perks: ''
  });

  const [expForm, setExpForm] = useState({
    title: '',
    category: 'rent',
    amount: '',
    date: todayISO(),
    method: 'bank',
    vendor: '',
    notes: ''
  });

  const totals = useMemo(() => {
    const collected = payments.filter(isCollectedPayment);
    const revenue = collected.reduce((s, p) => s + Number(p.totalAmount || 0), 0);
    const gstCollected = collected.reduce((s, p) => s + Number(p.gstAmount || 0), 0);
    const expenseSum = expenses.reduce((s, e) => s + Number(e.amount || 0), 0);
    return { revenue, gstCollected, expenseSum, profit: revenue - expenseSum };
  }, [payments, expenses]);

  const selectedPlan = plans.find((p) => p.id === payForm.planId);
  const previewBase = Number(selectedPlan?.price || 0);
  const previewTaxable = Math.max(0, previewBase - Number(payForm.discount || 0));
  const previewGst = Math.round((previewTaxable * Number(payForm.gstRate || 0)) / 100);
  const previewTotal = previewTaxable + previewGst;

  const openPayModal = () => {
    const m = members[0];
    const p = plans.find((pl) => pl.id === m?.planId) || plans[0];
    setPayForm({
      memberId: m?.id || '',
      planId: p?.id || '',
      discount: 0,
      gstRate: gym?.gstEnabled ? gym?.gstRate ?? 18 : 0,
      method: 'upi',
      status: 'paid',
      paidNow: '',
      reference: '',
      paidDate: todayISO(),
      extendMembership: true,
      notes: ''
    });
    setPayModalOpen(true);
  };

  useEffect(() => {
    if (!canViewFinance && subTab === 'expenses') {
      setSubTab('payments');
    }
  }, [canViewFinance, subTab]);

  const submitPayment = async (e) => {
    e.preventDefault();
    const member = members.find((m) => m.id === payForm.memberId);
    const plan = plans.find((p) => p.id === payForm.planId);
    if (!member || !plan) return;
    const invoiceNo = nextInvoiceNo(payments);
    const safeStatus = ['paid', 'partial', 'pending'].includes(payForm.status) ? payForm.status : 'paid';
    const collected =
      safeStatus === 'paid'
        ? previewTotal
        : safeStatus === 'pending'
          ? 0
          : Math.max(0, Math.min(previewTotal, Number(payForm.paidNow || 0)));
    const payload = {
      invoiceNo,
      memberId: member.id,
      memberName: member.name,
      memberPhone: member.phone,
      planId: plan.id,
      planName: plan.name,
      baseAmount: Number(plan.price || 0),
      discount: Number(payForm.discount || 0),
      gstRate: Number(payForm.gstRate || 0),
      gstAmount: previewGst,
      totalAmount: previewTotal,
      method: payForm.method,
      status: safeStatus,
      paidDate: safeStatus === 'pending' ? '' : payForm.paidDate,
      reference: payForm.reference || `${payForm.method.toUpperCase()}-${invoiceNo}`,
      notes: (payForm.notes || (safeStatus === 'partial' ? `Partial collected ₹${collected}` : safeStatus === 'pending' ? 'Balance pending' : 'Membership renewal')).slice(0, 300),
      createdAt: new Date().toISOString()
    };
    const saved = await onSavePayment(payload, member, plan, payForm.extendMembership, { paidNow: collected });
    if (saved) {
      setPayModalOpen(false);
      setInvoicePay(typeof saved === 'object' && saved?.id ? saved : payload);
    }
  };

  const submitPlan = async (e) => {
    e.preventDefault();
    const ok = await onSavePlan({
      ...planForm,
      durationDays: Number(planForm.durationDays || 30),
      price: Number(planForm.price || 0),
      gstRate: Number(planForm.gstRate || 0),
      active: true,
      createdAt: new Date().toISOString()
    });
    if (ok) {
      setPlanModalOpen(false);
      setPlanForm({ name: '', durationDays: 30, price: 2200, gstRate: 18, category: 'strength', perks: '' });
    }
  };

  const submitExpense = async (e) => {
    e.preventDefault();
    const ok = await onSaveExpense({
      ...expForm,
      amount: Number(expForm.amount || 0),
      createdAt: new Date().toISOString()
    });
    if (ok) {
      setExpModalOpen(false);
      setExpForm({ title: '', category: 'rent', amount: '', date: todayISO(), method: 'bank', vendor: '', notes: '' });
    }
  };

  return (
    <>
      {canViewFinance ? (
        <div className="kpi-grid">
          <div className="kpi-card">
            <div className="kpi-top"><span>Total Collection</span><IndianRupee size={17} color="var(--ok)" aria-hidden="true" /></div>
            <div className="kpi-value">{formatINR(totals.revenue)}</div>
            <div className="kpi-meta">{payments.length} GST invoices issued</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-top"><span>GST Collected</span><Receipt size={17} color="var(--info)" aria-hidden="true" /></div>
            <div className="kpi-value">{formatINR(totals.gstCollected)}</div>
            <div className="kpi-meta">GSTIN: {gym?.gstin || 'Not set'}</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-top"><span>Total Kharch (Expenses)</span><IndianRupee size={17} color="var(--warn)" aria-hidden="true" /></div>
            <div className="kpi-value">{formatINR(totals.expenseSum)}</div>
            <div className="kpi-meta">{expenses.length} recorded bills</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-top"><span>Net Profit</span><IndianRupee size={17} color={totals.profit >= 0 ? 'var(--ok)' : 'var(--danger)'} aria-hidden="true" /></div>
            <div className={`kpi-value ${totals.profit >= 0 ? 'text-ok' : 'text-danger'}`}>{formatINR(totals.profit)}</div>
            <div className="kpi-meta">Margin: {totals.revenue > 0 ? Math.round((totals.profit / totals.revenue) * 100) : 0}%</div>
          </div>
        </div>
      ) : null}

      <div className="panel" style={{ paddingBlock: 12 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <div className="tablist" role="tablist" aria-label="Billing sections">
            <button type="button" role="tab" className="tab-btn" aria-selected={subTab === 'payments'} onClick={() => setSubTab('payments')}>
              Payments &amp; GST Invoices ({payments.length})
            </button>
            <button type="button" role="tab" className="tab-btn" aria-selected={subTab === 'plans'} onClick={() => setSubTab('plans')}>
              Membership Plans ({plans.length})
            </button>
            {canViewFinance ? (
              <button type="button" role="tab" className="tab-btn" aria-selected={subTab === 'expenses'} onClick={() => setSubTab('expenses')}>
                Expenses / Kharch ({expenses.length})
              </button>
            ) : null}
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {subTab === 'payments' ? (
              <>
                {canViewFinance ? (
                  <button type="button" className="btn btn-sm" onClick={() => exportToCsv('ironpulse-invoices.csv', payments)}>
                    <Download size={14} aria-hidden="true" /> CSV
                  </button>
                ) : null}
                <button type="button" className="btn btn-primary btn-sm" onClick={openPayModal}>
                  <Plus size={15} aria-hidden="true" /> Fee Receive + Invoice
                </button>
              </>
            ) : subTab === 'plans' ? (
              canDelete ? (
                <button type="button" className="btn btn-primary btn-sm" onClick={() => setPlanModalOpen(true)}>
                  <Plus size={15} aria-hidden="true" /> Naya Plan
                </button>
              ) : null
            ) : (
              <>
                <button type="button" className="btn btn-sm" onClick={() => exportToCsv('ironpulse-expenses.csv', expenses)}>
                  <Download size={14} aria-hidden="true" /> CSV
                </button>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => setExpModalOpen(true)}>
                  <Plus size={15} aria-hidden="true" /> Kharch Jodein
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {subTab === 'payments' ? (
        <div tabIndex={0} role="region" aria-label="Payments and GST invoices" className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Invoice No.</th>
                <th scope="col">Member</th>
                <th scope="col">Plan</th>
                <th scope="col">Date</th>
                <th scope="col">Method</th>
                <th scope="col">Total (₹)</th>
                <th scope="col">Receipt</th>
              </tr>
            </thead>
            <tbody>
              {[...payments]
                .sort((a, b) => String(b.paidDate || b.createdAt || '').localeCompare(String(a.paidDate || a.createdAt || '')) || String(b.invoiceNo || '').localeCompare(String(a.invoiceNo || '')))
                .map((p) => (
                <tr key={p.id}>
                  <th scope="row" className="tabular">{p.invoiceNo}</th>
                  <td data-label="Member">{p.memberName}</td>
                  <td data-label="Plan">{p.planName}</td>
                  <td data-label="Date" className="tabular">{p.paidDate ? formatDateShort(p.paidDate) : 'Pending'}</td>
                  <td data-label="Method">
                    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                      <span className="badge badge-info">{String(p.method || 'upi').toUpperCase()}</span>
                      <span className={`badge ${p.status === 'paid' ? 'badge-ok' : p.status === 'refunded' ? 'badge-danger' : 'badge-warn'}`}>
                        {p.status || 'paid'}
                      </span>
                    </div>
                  </td>
                  <td data-label="Total" className="tabular">
                    <strong>{formatINR(p.totalAmount)}</strong>
                    <div className="field-hint">GST {p.gstRate || 0}%: {formatINR(p.gstAmount || 0)}</div>
                  </td>
                  <td data-label="Receipt">
                    <div className="row-actions">
                      <button type="button" className="btn btn-sm" onClick={() => setInvoicePay(p)}>
                        <Printer size={14} aria-hidden="true" /> Bill
                      </button>
                      {(p.status === 'pending' || p.status === 'partial') && onUpdatePaymentStatus ? (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => onUpdatePaymentStatus(p, 'paid')}
                        >
                          Mark Paid
                        </button>
                      ) : null}
                      {canDelete && (p.status === 'paid' || p.status === 'partial') && onUpdatePaymentStatus ? (
                        <button
                          type="button"
                          className="btn btn-sm btn-ghost"
                          style={{ color: 'var(--danger)' }}
                          onClick={() => onUpdatePaymentStatus(p, 'refunded')}
                        >
                          Refund
                        </button>
                      ) : null}
                      <a
                        className="icon-btn"
                        href={buildWhatsAppUrl(p.memberPhone, `Namaste ${p.memberName} ji! ${gym?.name || 'IronPulse'} receipt ${p.invoiceNo}: ${p.planName} ke liye ${formatINR(p.totalAmount)} (${p.status || 'paid'}). Dhanyawad!`)}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="WhatsApp receipt"
                        style={{ color: 'var(--whatsapp)' }}
                      >
                        <MessageCircle size={15} aria-hidden="true" />
                      </a>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {subTab === 'plans' ? (
        <div className="grid-3">
          {plans.map((p) => (
            <div key={p.id} className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                <div>
                  <span className="badge badge-info" style={{ marginBlockEnd: 6 }}>{p.category}</span>
                  <h3 style={{ margin: 0, fontSize: '1.08rem' }}>{p.name}</h3>
                </div>
                {canDelete ? (
                  <button type="button" className="icon-btn" onClick={() => onDeletePlan(p)} aria-label={`${p.name} delete`} style={{ color: 'var(--danger)' }}>
                    <Trash2 size={14} aria-hidden="true" />
                  </button>
                ) : null}
              </div>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: '2rem', fontWeight: 800 }} className="tabular">
                {formatINR(p.price)}
                <span style={{ fontFamily: 'var(--font-sans)', fontSize: '0.8rem', fontWeight: 500, color: 'var(--ink-muted)', marginInlineStart: 6 }}>
                  / {p.durationDays} din
                </span>
              </div>
              <p className="field-hint" style={{ margin: 0 }}>{p.perks || 'Full gym access'}</p>
              <span className="field-hint">GST {p.gstRate || 0}% extra invoice mein</span>
            </div>
          ))}
        </div>
      ) : null}

      {subTab === 'expenses' && canViewFinance ? (
        <div tabIndex={0} role="region" aria-label="Gym expenses" className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Kharch</th>
                <th scope="col">Category</th>
                <th scope="col">Vendor</th>
                <th scope="col">Date</th>
                <th scope="col">Amount</th>
                <th scope="col">Action</th>
              </tr>
            </thead>
            <tbody>
              {[...expenses]
                .sort((a, b) => String(b.date || b.createdAt || '').localeCompare(String(a.date || a.createdAt || '')))
                .map((e) => (
                <tr key={e.id}>
                  <th scope="row">{e.title}</th>
                  <td data-label="Category"><span className="badge badge-neutral">{e.category}</span></td>
                  <td data-label="Vendor">{e.vendor || '—'}</td>
                  <td data-label="Date" className="tabular">{formatDateShort(e.date)}</td>
                  <td data-label="Amount" className="tabular text-warn"><strong>{formatINR(e.amount)}</strong></td>
                  <td data-label="Action">
                    {canDelete ? (
                      <button type="button" className="icon-btn" onClick={() => onDeleteExpense(e)} aria-label="Expense delete" style={{ color: 'var(--danger)' }}>
                        <Trash2 size={14} aria-hidden="true" />
                      </button>
                    ) : (
                      <span className="field-hint">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {/* Record Payment Modal */}
      <Modal open={payModalOpen} onClose={() => setPayModalOpen(false)} title="Fee Receive &amp; GST Invoice Banayein">
        <form onSubmit={submitPayment}>
          {!members.length || !plans.length ? (
            <div className="auth-banner" role="alert" style={{ marginBlockEnd: 12 }}>
              <span>
                {!members.length && !plans.length
                  ? 'Invoice banane ke liye pehle kam se kam 1 Member aur 1 Plan add karein.'
                  : !members.length
                    ? 'Abhi koi Member saved nahi hai — pehle Members tab se member add karein.'
                    : 'Abhi koi Membership Plan saved nahi hai — pehle Plans tab se plan add karein.'}
              </span>
            </div>
          ) : null}
          <div className="form-grid">
            <div className="field span-2">
              <label htmlFor="pay-member">Member Chunein *</label>
              <select id="pay-member" required disabled={!members.length} value={payForm.memberId} onChange={(e) => setPayForm({ ...payForm, memberId: e.target.value })}>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>{m.name} ({m.code}) — Due {formatINR(m.dueAmount || 0)}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="pay-plan">Plan *</label>
              <select id="pay-plan" required disabled={!plans.length} value={payForm.planId} onChange={(e) => setPayForm({ ...payForm, planId: e.target.value })}>
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} ({formatINR(p.price)})</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="pay-method">Payment Method</label>
              <select id="pay-method" value={payForm.method} onChange={(e) => setPayForm({ ...payForm, method: e.target.value })}>
                <option value="upi">UPI (All Apps)</option>
                <option value="cash">Cash</option>
                <option value="card">Card / POS</option>
                <option value="bank">Bank Transfer</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="pay-status">Payment Status</label>
              <select id="pay-status" value={payForm.status} onChange={(e) => setPayForm({ ...payForm, status: e.target.value })}>
                <option value="paid">Full Paid</option>
                <option value="partial">Partial Advance (Balance Due)</option>
                <option value="pending">Pending / Credit</option>
              </select>
            </div>
            {payForm.status === 'partial' ? (
              <div className="field">
                <label htmlFor="pay-now">Collected Now (₹)</label>
                <input
                  id="pay-now"
                  type="number"
                  min="1"
                  max={previewTotal}
                  required
                  placeholder={`Max ${previewTotal}`}
                  value={payForm.paidNow}
                  onChange={(e) => setPayForm({ ...payForm, paidNow: e.target.value })}
                />
              </div>
            ) : null}
            <div className="field">
              <label htmlFor="pay-disc">Discount (₹)</label>
              <input id="pay-disc" type="number" min="0" max={previewBase} value={payForm.discount} onChange={(e) => setPayForm({ ...payForm, discount: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="pay-gst">GST %</label>
              <input id="pay-gst" type="number" min="0" max="28" value={payForm.gstRate} onChange={(e) => setPayForm({ ...payForm, gstRate: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="pay-date">Date *</label>
              <input id="pay-date" type="date" required value={payForm.paidDate} onChange={(e) => setPayForm({ ...payForm, paidDate: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="pay-ref">UPI / Ref No.</label>
              <input id="pay-ref" type="text" maxLength={100} placeholder="UTR / Receipt Ref" value={payForm.reference} onChange={(e) => setPayForm({ ...payForm, reference: e.target.value })} />
            </div>
            <div className="field span-2">
              <label className="checkbox-row">
                <input type="checkbox" checked={payForm.extendMembership} onChange={(e) => setPayForm({ ...payForm, extendMembership: e.target.checked })} />
                <span>Payment save hote hi member expiry auto-extend &amp; due clear karein</span>
              </label>
            </div>
          </div>

          <div className="panel" style={{ marginBlockStart: 14, background: 'var(--surface-2)', padding: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.86rem' }}>
              <span>Plan Base: {formatINR(previewBase)} − Discount: {formatINR(payForm.discount)}</span>
              <span>GST ({payForm.gstRate}%): {formatINR(previewGst)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBlockStart: 6, fontSize: '1.1rem', fontWeight: 800 }}>
              <span>Total Payable</span>
              <span className="tabular">{formatINR(previewTotal)}</span>
            </div>
            {gym?.upiId && previewTotal > 0 ? (
              <div className="upi-pay-box" style={{ marginBlockStart: 12, padding: 10 }}>
                <div className="upi-qr-frame">
                  <QrCodeImg
                    value={buildUpiUri({ upiId: gym.upiId, payeeName: gym.upiPayeeName || gym.name, amount: previewTotal, note: selectedPlan?.name || 'Gym Fee', tr: nextInvoiceNo(payments).replace(/[^a-zA-Z0-9-]/g, '') })}
                    size={96}
                    alt="Scan to pay via UPI"
                  />
                </div>
                <div style={{ flex: 1, minInlineSize: 160 }}>
                  <strong style={{ display: 'block', fontSize: '0.88rem' }}>Counter Scan-to-Pay (UPI)</strong>
                  <span className="field-hint">{gym.upiId} • GPay / PhonePe / Paytm</span>
                </div>
              </div>
            ) : null}
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginBlockStart: 16 }}>
            <button type="button" className="btn" onClick={() => setPayModalOpen(false)}>Cancel</button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={!members.length || !plans.length || !payForm.memberId || !payForm.planId}
            >
              Save &amp; {formatINR(previewTotal)} Invoice
            </button>
          </div>
        </form>
      </Modal>

      {/* Printable GST Invoice Modal */}
      <Modal
        open={Boolean(invoicePay)}
        onClose={() => {
          setInvoicePay(null);
          setPaymentLinkUrl('');
        }}
        title="GST Tax Invoice / Receipt"
        wide
        footer={
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="btn"
              onClick={() => {
                setInvoicePay(null);
                setPaymentLinkUrl('');
              }}
            >
              Close
            </button>
            <button type="button" className="btn btn-sm" onClick={() => triggerPrint('thermal58')}>
              <Printer size={14} aria-hidden="true" /> 58mm Thermal
            </button>
            <button type="button" className="btn btn-sm" onClick={() => triggerPrint('thermal80')}>
              <Printer size={14} aria-hidden="true" /> 80mm Thermal
            </button>
            <button type="button" className="btn btn-primary" onClick={() => triggerPrint('a4')}>
              <Printer size={15} aria-hidden="true" /> A4 GST Bill
            </button>
          </div>
        }
      >
        {invoicePay ? (() => {
          const upiPayload = gym?.upiId
            ? {
                upiId: gym.upiId,
                payeeName: gym.upiPayeeName || gym.name,
                amount: invoicePay.totalAmount,
                note: `Invoice ${invoicePay.invoiceNo}`,
                tr: invoicePay.invoiceNo
              }
            : null;
          const upiUri = upiPayload ? buildUpiUri(upiPayload) : '';
          const upiApps = upiPayload ? buildUpiAppLinks(upiPayload) : [];
          return (
            <div className="invoice-sheet">
              <div className="invoice-header">
                <div>
                  <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '1.65rem' }}>
                    {gym?.name || 'IronPulse Fitness Studio'}
                  </h2>
                  <div style={{ fontSize: '0.84rem', color: 'var(--ink-muted)' }}>
                    {gym?.address}, {gym?.city}<br />
                    Phone: {gym?.phone} • GSTIN: {gym?.gstin || 'N/A'}
                  </div>
                </div>
                <div style={{ textAlign: 'end' }}>
                  <div style={{ fontWeight: 800, fontSize: '1.05rem' }}>TAX INVOICE</div>
                  <div className="tabular" style={{ fontSize: '0.86rem' }}>{invoicePay.invoiceNo}</div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--ink-muted)' }}>{formatDateShort(invoicePay.paidDate)}</div>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginBlockEnd: 16, fontSize: '0.9rem' }}>
                <div>
                  <span className="field-hint">Billed To</span>
                  <div style={{ fontWeight: 700 }}>{invoicePay.memberName}</div>
                  <div>{invoicePay.memberPhone}</div>
                </div>
                <div style={{ textAlign: 'end' }}>
                  <span className="field-hint">Payment Mode</span>
                  <div style={{ fontWeight: 700 }}>{String(invoicePay.method).toUpperCase()}</div>
                  <div className="field-hint">Ref: {invoicePay.reference}</div>
                </div>
              </div>

              <table className="data-table" style={{ border: '1px solid var(--border)' }}>
                <thead>
                  <tr>
                    <th scope="col">Description</th>
                    <th scope="col">Base Price</th>
                    <th scope="col">Discount</th>
                    <th scope="col">Taxable</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>{invoicePay.planName}</td>
                    <td className="tabular">{formatINR(invoicePay.baseAmount)}</td>
                    <td className="tabular">{formatINR(invoicePay.discount || 0)}</td>
                    <td className="tabular">{formatINR(Math.max(0, Number(invoicePay.baseAmount) - Number(invoicePay.discount || 0)))}</td>
                  </tr>
                </tbody>
              </table>

              <div className="invoice-totals">
                <div><span>CGST ({(Number(invoicePay.gstRate || 0) / 2).toFixed(1)}%)</span><span className="tabular">{formatINR(Number(invoicePay.gstAmount || 0) / 2)}</span></div>
                <div><span>SGST ({(Number(invoicePay.gstRate || 0) / 2).toFixed(1)}%)</span><span className="tabular">{formatINR(Number(invoicePay.gstAmount || 0) / 2)}</span></div>
                <div className="invoice-grand"><span>Grand Total</span><span className="tabular">{formatINR(invoicePay.totalAmount)}</span></div>
              </div>

              {upiUri ? (
                <div className="upi-pay-box">
                  <div className="upi-qr-frame">
                    <QrCodeImg value={upiUri} size={112} alt="UPI Payment QR Code" />
                  </div>
                  <div style={{ flex: 1, minInlineSize: 180 }}>
                    <strong style={{ display: 'block', fontSize: '0.94rem' }}>Scan &amp; Pay — All UPI Apps Accepted</strong>
                    <div className="field-hint" style={{ marginBlockStart: 2 }}>
                      UPI ID: <strong>{gym.upiId}</strong> • Amount: <strong className="tabular">{formatINR(invoicePay.totalAmount)}</strong>
                    </div>

                    <div className="upi-apps-row no-print" aria-label="Pay using UPI app">
                      {upiApps.map((app) => (
                        <a key={app.id} href={app.href} className="upi-app-btn" title={`Pay with ${app.brand}`}>
                          {app.label}
                        </a>
                      ))}
                    </div>

                    <div className="no-print" style={{ display: 'flex', gap: 8, marginBlockStart: 10, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => {
                          navigator.clipboard?.writeText(gym.upiId);
                          onToast?.('UPI ID copy ho gaya!', 'ok');
                        }}
                      >
                        <Copy size={13} aria-hidden="true" /> Copy UPI ID
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => {
                          navigator.clipboard?.writeText(upiUri);
                          onToast?.('All-UPI pay link copy ho gaya!', 'ok');
                        }}
                      >
                        <Copy size={13} aria-hidden="true" /> Copy UPI Link
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        disabled={creatingLink}
                        onClick={() => handleCreateRazorpayLink(invoicePay)}
                      >
                        <Link2 size={13} aria-hidden="true" /> {creatingLink ? 'Creating...' : razorpayConfigured ? 'Razorpay Link' : 'Pay Link / UPI'}
                      </button>
                      <a
                        className="btn btn-whatsapp btn-sm"
                        href={buildWhatsAppUrl(invoicePay.memberPhone, `Namaste ${invoicePay.memberName} ji! ${gym?.name || 'IronPulse'} Invoice ${invoicePay.invoiceNo}: ${formatINR(invoicePay.totalAmount)}. ${paymentLinkUrl ? `Pay Online: ${paymentLinkUrl}` : `UPI Pay (GPay/PhonePe/Paytm/BHIM): ${upiUri}`}`)}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <MessageCircle size={13} aria-hidden="true" /> WhatsApp Invoice
                      </a>
                    </div>
                    {paymentLinkUrl ? (
                      <div className="field-hint no-print" style={{ marginBlockStart: 6 }}>
                        Payment Link: <a href={paymentLinkUrl} target="_blank" rel="noopener noreferrer">{paymentLinkUrl}</a>
                      </div>
                    ) : null}
                  </div>
                </div>
              ) : null}

              <p className="field-hint" style={{ marginBlockStart: 16 }}>
                Yeh computer-generated invoice hai. Swasth rahein, mast rahein — Team {gym?.name || 'IronPulse'}!
              </p>
            </div>
          );
        })() : null}
      </Modal>

      {/* Plan Modal */}
      <Modal open={planModalOpen} onClose={() => setPlanModalOpen(false)} title="Naya Membership Plan">
        <form onSubmit={submitPlan}>
          <div className="form-grid">
            <div className="field span-2">
              <label htmlFor="pl-name">Plan Name *</label>
              <input id="pl-name" type="text" required maxLength={100} value={planForm.name} onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })} placeholder="Jaise: Couple Gold Quarterly" />
            </div>
            <div className="field">
              <label htmlFor="pl-days">Duration (Days) *</label>
              <input id="pl-days" type="number" min="1" max={3650} step="1" required value={planForm.durationDays} onChange={(e) => setPlanForm({ ...planForm, durationDays: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="pl-price">Price (₹) *</label>
              <input id="pl-price" type="number" min="0" max={7800000} required value={planForm.price} onChange={(e) => setPlanForm({ ...planForm, price: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="pl-cat">Category</label>
              <select id="pl-cat" value={planForm.category} onChange={(e) => setPlanForm({ ...planForm, category: e.target.value })}>
                <option value="strength">Strength</option>
                <option value="cardio">Cardio</option>
                <option value="pt">Personal Training</option>
                <option value="combo">All-Access Combo</option>
                <option value="student">Student</option>
                <option value="couple">Couple</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="pl-gst">GST %</label>
              <input id="pl-gst" type="number" min="0" max="28" value={planForm.gstRate} onChange={(e) => setPlanForm({ ...planForm, gstRate: e.target.value })} />
            </div>
            <div className="field span-2">
              <label htmlFor="pl-perks">Included Perks</label>
              <input id="pl-perks" type="text" maxLength={400} placeholder="Cardio + Locker + Diet Plan" value={planForm.perks} onChange={(e) => setPlanForm({ ...planForm, perks: e.target.value })} />
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginBlockStart: 16 }}>
            <button type="button" className="btn" onClick={() => setPlanModalOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary">Plan Save Karein</button>
          </div>
        </form>
      </Modal>

      {/* Expense Modal */}
      <Modal open={expModalOpen} onClose={() => setExpModalOpen(false)} title="Naya Kharch (Expense) Jodein">
        <form onSubmit={submitExpense}>
          <div className="form-grid">
            <div className="field span-2">
              <label htmlFor="ex-title">Kharch ka Title *</label>
              <input id="ex-title" type="text" required maxLength={140} value={expForm.title} onChange={(e) => setExpForm({ ...expForm, title: e.target.value })} placeholder="Jaise: Electricity Bill" />
            </div>
            <div className="field">
              <label htmlFor="ex-cat">Category</label>
              <select id="ex-cat" value={expForm.category} onChange={(e) => setExpForm({ ...expForm, category: e.target.value })}>
                <option value="rent">Rent</option>
                <option value="salary">Staff Salary</option>
                <option value="electricity">Electricity / AC</option>
                <option value="equipment">Equipment Service</option>
                <option value="supplements">Supplement Stock</option>
                <option value="marketing">Ads / Marketing</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="ex-amt">Amount (₹) *</label>
              <input id="ex-amt" type="number" min="1" max={100000000} required value={expForm.amount} onChange={(e) => setExpForm({ ...expForm, amount: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="ex-date">Date *</label>
              <input id="ex-date" type="date" required value={expForm.date} onChange={(e) => setExpForm({ ...expForm, date: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="ex-vendor">Vendor</label>
              <input id="ex-vendor" type="text" maxLength={120} value={expForm.vendor} onChange={(e) => setExpForm({ ...expForm, vendor: e.target.value })} />
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginBlockStart: 16 }}>
            <button type="button" className="btn" onClick={() => setExpModalOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary">Expense Save Karein</button>
          </div>
        </form>
      </Modal>
    </>
  );
}
