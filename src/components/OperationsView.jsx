import { useState } from 'react';
import {
  CalendarClock,
  Edit2,
  Minus,
  Plus,
  ShoppingBag,
  Trash2
} from 'lucide-react';
import {
  calculateTrainerPayout,
  formatDateShort,
  formatINR,
  todayISO
} from '../lib/automation.js';
import Modal from './Modal.jsx';

export default function OperationsView({
  trainers,
  classes,
  equipment,
  products,
  plans = [],
  members = [],
  payments = [],
  onSaveTrainer,
  onDeleteTrainer,
  onSaveClass,
  onDeleteClass,
  onUpdateClassBook,
  onSaveEquipment,
  onDeleteEquipment,
  onUpdateEquipmentCondition,
  onSaveProduct,
  onDeleteProduct,
  onSellProduct,
  canDelete = true,
  trainerOnly = false
}) {
  const [subTab, setSubTab] = useState(trainerOnly ? 'classes' : 'trainers');
  const [modalType, setModalType] = useState('');
  const [editingItem, setEditingItem] = useState(null);
  const [saleMethod, setSaleMethod] = useState('upi');
  const [saleMemberId, setSaleMemberId] = useState('');

  const [trForm, setTrForm] = useState({ name: '', phone: '', specialty: 'Strength', shift: '06:00 – 14:00', salary: 25000, commissionPct: 18, ptClients: 4, status: 'active' });
  const [clForm, setClForm] = useState({ name: '', trainerName: trainers[0]?.name || '', daySchedule: 'Mon • Wed • Fri', timeSlot: '07:00 – 08:00 AM', room: 'Studio A', capacity: 16 });
  const [eqForm, setEqForm] = useState({ name: '', zone: 'Cardio Deck', quantity: 1, condition: 'good', nextServiceDate: todayISO(), vendor: '', notes: '' });
  const [prForm, setPrForm] = useState({ name: '', category: 'protein', price: 2499, costPrice: 1800, stock: 5, minStock: 3, unit: 'tub' });

  const close = () => {
    setModalType('');
    setEditingItem(null);
  };

  const openNew = () => {
    setEditingItem(null);
    if (subTab === 'trainers') {
      setTrForm({ name: '', phone: '', specialty: 'Strength', shift: '06:00 – 14:00', salary: 25000, commissionPct: 18, ptClients: 0, status: 'active' });
    } else if (subTab === 'classes') {
      setClForm({ name: '', trainerName: trainers[0]?.name || '', daySchedule: 'Mon • Wed • Fri', timeSlot: '07:00 – 08:00 AM', room: 'Studio A', capacity: 16 });
    } else if (subTab === 'equipment') {
      setEqForm({ name: '', zone: 'Cardio Deck', quantity: 1, condition: 'good', nextServiceDate: todayISO(), vendor: '', notes: '' });
    } else if (subTab === 'pos') {
      setPrForm({ name: '', category: 'protein', price: 2499, costPrice: 1800, stock: 5, minStock: 3, unit: 'tub' });
    }
    setModalType(subTab);
  };

  const openEditTrainer = (t) => {
    setEditingItem(t);
    setTrForm({
      name: t.name || '',
      phone: t.phone || '',
      specialty: t.specialty || 'Strength',
      shift: t.shift || '06:00 – 14:00',
      salary: t.salary ?? 0,
      commissionPct: t.commissionPct ?? 0,
      ptClients: t.ptClients ?? 0,
      status: t.status || 'active'
    });
    setModalType('trainers');
  };

  const openEditClass = (c) => {
    setEditingItem(c);
    setClForm({
      name: c.name || '',
      trainerName: c.trainerName || '',
      daySchedule: c.daySchedule || '',
      timeSlot: c.timeSlot || '',
      room: c.room || '',
      capacity: c.capacity ?? 16
    });
    setModalType('classes');
  };

  const openEditEq = (eq) => {
    setEditingItem(eq);
    setEqForm({
      name: eq.name || '',
      zone: eq.zone || '',
      quantity: eq.quantity ?? 1,
      condition: eq.condition || 'good',
      nextServiceDate: eq.nextServiceDate || todayISO(),
      vendor: eq.vendor || '',
      notes: eq.notes || ''
    });
    setModalType('equipment');
  };

  const openEditProd = (p) => {
    setEditingItem(p);
    setPrForm({
      name: p.name || '',
      category: p.category || 'protein',
      price: p.price ?? 0,
      costPrice: p.costPrice ?? 0,
      stock: p.stock ?? 0,
      minStock: p.minStock ?? 3,
      unit: p.unit || 'tub'
    });
    setModalType('pos');
  };

  const submitTrainer = async (e) => {
    e.preventDefault();
    const payload = {
      ...trForm,
      salary: Number(trForm.salary || 0),
      commissionPct: Number(trForm.commissionPct || 0),
      ptClients: Math.max(0, Math.round(Number(trForm.ptClients || 0))),
      rating: editingItem?.rating ?? 4.8,
      status: trForm.status || 'active'
    };
    if (!editingItem) payload.createdAt = new Date().toISOString();
    else if (editingItem.createdAt) payload.createdAt = editingItem.createdAt;
    const ok = await onSaveTrainer(payload, editingItem?.id);
    if (ok) close();
  };

  const submitClass = async (e) => {
    e.preventDefault();
    const bookedCount = Number(editingItem?.bookedCount || 0);
    const capacity = Math.max(bookedCount, Math.max(1, Math.round(Number(clForm.capacity || 15))));
    const payload = {
      ...clForm,
      capacity,
      bookedCount,
      status: editingItem?.status === 'cancelled' ? 'cancelled' : bookedCount >= capacity ? 'full' : 'open'
    };
    if (!editingItem) payload.createdAt = new Date().toISOString();
    else if (editingItem.createdAt) payload.createdAt = editingItem.createdAt;
    const ok = await onSaveClass(payload, editingItem?.id);
    if (ok) close();
  };

  const submitEq = async (e) => {
    e.preventDefault();
    const payload = {
      ...eqForm,
      quantity: Math.max(1, Math.round(Number(eqForm.quantity || 1))),
      lastServiceDate: editingItem?.lastServiceDate || todayISO()
    };
    if (!editingItem) payload.createdAt = new Date().toISOString();
    else if (editingItem.createdAt) payload.createdAt = editingItem.createdAt;
    const ok = await onSaveEquipment(payload, editingItem?.id);
    if (ok) close();
  };

  const submitProd = async (e) => {
    e.preventDefault();
    const payload = {
      ...prForm,
      price: Number(prForm.price || 0),
      costPrice: Number(prForm.costPrice || 0),
      stock: Math.max(0, Math.round(Number(prForm.stock || 0))),
      minStock: Math.max(0, Math.round(Number(prForm.minStock ?? 3))),
      unit: String(prForm.unit || 'unit').trim().slice(0, 30) || 'unit',
      soldCount: Number(editingItem?.soldCount || 0)
    };
    if (!editingItem) payload.createdAt = new Date().toISOString();
    else if (editingItem.createdAt) payload.createdAt = editingItem.createdAt;
    const ok = await onSaveProduct(payload, editingItem?.id);
    if (ok) close();
  };

  return (
    <>
      <div className="panel" style={{ paddingBlock: 10 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <div className="tablist" role="tablist" aria-label="Gym operations">
            {!trainerOnly ? (
              <button type="button" role="tab" className="tab-btn" aria-selected={subTab === 'trainers'} onClick={() => setSubTab('trainers')}>
                Trainers &amp; Staff ({trainers.length})
              </button>
            ) : null}
            <button type="button" role="tab" className="tab-btn" aria-selected={subTab === 'classes'} onClick={() => setSubTab('classes')}>
              Group Classes ({classes.length})
            </button>
            {!trainerOnly ? (
              <>
                <button type="button" role="tab" className="tab-btn" aria-selected={subTab === 'equipment'} onClick={() => setSubTab('equipment')}>
                  Equipment ({equipment.length})
                </button>
                <button type="button" role="tab" className="tab-btn" aria-selected={subTab === 'pos'} onClick={() => setSubTab('pos')}>
                  Supplement POS ({products.length})
                </button>
              </>
            ) : null}
          </div>
          {!trainerOnly || subTab === 'classes' ? (
            <button type="button" className="btn btn-primary btn-sm" onClick={openNew}>
              <Plus size={14} aria-hidden="true" />
              {subTab === 'trainers' ? 'Trainer Jodein' : subTab === 'classes' ? 'Nayi Class' : subTab === 'equipment' ? 'Machine Add' : 'Product Add'}
            </button>
          ) : null}
        </div>
      </div>

      {subTab === 'trainers' && !trainerOnly ? (
        <div className="grid-2">
          {trainers.map((t) => {
            const payout = calculateTrainerPayout(t, { plans, members, payments });
            return (
              <div key={t.id} className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div className="avatar-circle">{String(t.name || 'T').slice(0, 2).toUpperCase()}</div>
                    <div>
                      <h3 style={{ margin: 0, fontSize: '1.02rem' }}>{t.name}</h3>
                      <span className="field-hint">{t.specialty} • {t.shift}</span>
                    </div>
                  </div>
                  <div className="row-actions">
                    <button type="button" className="icon-btn" onClick={() => openEditTrainer(t)} aria-label={`${t.name} edit karein`}>
                      <Edit2 size={14} aria-hidden="true" />
                    </button>
                    {canDelete && onDeleteTrainer ? (
                      <button type="button" className="icon-btn" onClick={() => onDeleteTrainer(t)} aria-label={`Delete ${t.name}`} style={{ color: 'var(--danger)' }}>
                        <Trash2 size={14} aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, padding: 10, borderRadius: 8, background: 'var(--surface-2)', fontSize: '0.82rem' }}>
                  <div><span className="field-hint">Salary</span><div className="tabular"><strong>{formatINR(payout.salary)}</strong></div></div>
                  <div>
                    <span className="field-hint">PT Comm. ({payout.commissionPct}%)</span>
                    <div className="tabular"><strong>{formatINR(payout.commission)}</strong></div>
                  </div>
                  <div>
                    <span className="field-hint">{payout.source === 'actual' ? 'Actual Payout' : 'Est. Payout'}</span>
                    <div className="tabular text-ok"><strong>{formatINR(payout.total)}</strong></div>
                  </div>
                </div>
                <div className="field-hint">Phone: {t.phone || '—'} • PT Clients: {payout.ptClients} • Rating: ★ {t.rating || 4.8}</div>
              </div>
            );
          })}
        </div>
      ) : null}

      {subTab === 'classes' ? (
        <div className="grid-2">
          {classes.map((c) => {
            const pct = Math.min(100, Math.round((Number(c.bookedCount || 0) / Math.max(Number(c.capacity || 1), 1)) * 100));
            const full = Number(c.bookedCount || 0) >= Number(c.capacity || 1);
            const cancelled = c.status === 'cancelled';
            return (
              <div key={c.id} className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: 8 }}>
                      <CalendarClock size={16} color="var(--brand)" aria-hidden="true" /> {c.name}
                    </h3>
                    <span className="field-hint">{c.daySchedule} • {c.timeSlot} • {c.room}</span>
                  </div>
                  <div className="row-actions" style={{ alignItems: 'center' }}>
                    <span className={`badge ${cancelled ? 'badge-neutral' : full ? 'badge-danger' : 'badge-ok'}`}>
                      {cancelled ? 'Cancelled' : full ? 'Full' : 'Open'}
                    </span>
                    <button type="button" className="icon-btn" onClick={() => openEditClass(c)} aria-label={`${c.name} edit karein`}>
                      <Edit2 size={14} aria-hidden="true" />
                    </button>
                    {onDeleteClass ? (
                      <button type="button" className="icon-btn" onClick={() => onDeleteClass(c)} aria-label={`${c.name} delete karein`} style={{ color: 'var(--danger)' }}>
                        <Trash2 size={14} aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem' }}>
                  <span>Coach: <strong>{c.trainerName || '—'}</strong></span>
                  <span className="tabular"><strong>{c.bookedCount}/{c.capacity}</strong> booked</span>
                </div>
                <div className={`bar-meter ${full ? 'danger' : 'ok'}`}>
                  <span style={{ inlineSize: `${pct}%` }} />
                </div>
                <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                  <button type="button" className="btn btn-sm" disabled={cancelled || Number(c.bookedCount) <= 0} onClick={() => onUpdateClassBook(c, -1)}>
                    <Minus size={14} aria-hidden="true" /> Cancel
                  </button>
                  <button type="button" className="btn btn-primary btn-sm" disabled={cancelled || full} onClick={() => onUpdateClassBook(c, 1)}>
                    <Plus size={14} aria-hidden="true" /> Slot Book
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      {subTab === 'equipment' ? (
        <div tabIndex={0} role="region" aria-label="Equipment inventory" className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Machine</th>
                <th scope="col">Zone</th>
                <th scope="col">Qty</th>
                <th scope="col">Next Service</th>
                <th scope="col">Condition</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {equipment.map((eq) => (
                <tr key={eq.id}>
                  <th scope="row">
                    <div>{eq.name}</div>
                    <span className="field-hint">{eq.vendor} • {eq.notes || '—'}</span>
                  </th>
                  <td data-label="Zone">{eq.zone}</td>
                  <td data-label="Qty" className="tabular">{eq.quantity}</td>
                  <td data-label="Next Service" className="tabular">{formatDateShort(eq.nextServiceDate)}</td>
                  <td data-label="Condition">
                    <span className={`badge ${eq.condition === 'good' ? 'badge-ok' : eq.condition === 'needs_service' ? 'badge-warn' : 'badge-danger'}`}>
                      {String(eq.condition).replace(/_/g, ' ')}
                    </span>
                  </td>
                  <td data-label="Actions">
                    <div className="row-actions" style={{ alignItems: 'center' }}>
                      <select
                        aria-label={`${eq.name} condition`}
                        value={eq.condition}
                        onChange={(e) => onUpdateEquipmentCondition(eq, e.target.value)}
                        style={{ minBlockSize: 34, inlineSize: 138 }}
                      >
                        <option value="good">Good</option>
                        <option value="needs_service">Needs Service</option>
                        <option value="out_of_order">Out of Order</option>
                      </select>
                      <button type="button" className="icon-btn" onClick={() => openEditEq(eq)} aria-label={`${eq.name} edit karein`}>
                        <Edit2 size={14} aria-hidden="true" />
                      </button>
                      {onDeleteEquipment ? (
                        <button type="button" className="icon-btn" onClick={() => onDeleteEquipment(eq)} aria-label={`${eq.name} delete karein`} style={{ color: 'var(--danger)' }}>
                          <Trash2 size={14} aria-hidden="true" />
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {subTab === 'pos' ? (
        <>
          <div className="panel" style={{ paddingBlock: 12 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between' }}>
              <span className="field-hint" style={{ margin: 0 }}>
                Har Quick Sale stock ghata kar <strong>Payments &amp; GST Invoices</strong> mein auto-book hoti hai.
              </span>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <select
                  aria-label="POS customer"
                  value={saleMemberId}
                  onChange={(e) => setSaleMemberId(e.target.value)}
                  style={{ inlineSize: 185 }}
                >
                  <option value="">Walk-in Customer</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>{m.name} ({m.code})</option>
                  ))}
                </select>
                <select
                  aria-label="POS payment mode"
                  value={saleMethod}
                  onChange={(e) => setSaleMethod(e.target.value)}
                  style={{ inlineSize: 125 }}
                >
                  <option value="upi">UPI</option>
                  <option value="cash">Cash</option>
                  <option value="card">Card</option>
                  <option value="bank">Bank</option>
                </select>
              </div>
            </div>
          </div>
          <div className="grid-3">
            {products.map((p) => {
              const low = Number(p.stock) <= Number(p.minStock ?? 3);
              return (
                <div key={p.id} className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                    <div>
                      <span className="badge badge-neutral" style={{ marginBlockEnd: 6 }}>{p.category}</span>
                      <h3 style={{ margin: 0, fontSize: '1rem' }}>{p.name}</h3>
                    </div>
                    <div className="row-actions" style={{ alignItems: 'center' }}>
                      <span className={`badge ${low ? 'badge-danger' : 'badge-ok'}`}>
                        {p.stock} {p.unit}
                      </span>
                      <button type="button" className="icon-btn" onClick={() => openEditProd(p)} aria-label={`${p.name} edit karein`}>
                        <Edit2 size={14} aria-hidden="true" />
                      </button>
                      {onDeleteProduct ? (
                        <button type="button" className="icon-btn" onClick={() => onDeleteProduct(p)} aria-label={`${p.name} delete karein`} style={{ color: 'var(--danger)' }}>
                          <Trash2 size={14} aria-hidden="true" />
                        </button>
                      ) : null}
                    </div>
                  </div>
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.85rem', fontWeight: 800 }} className="tabular">
                    {formatINR(p.price)}
                  </div>
                  <span className="field-hint">
                    Sold: {p.soldCount || 0} • Margin: {formatINR(Number(p.price) - Number(p.costPrice || 0))} / unit
                  </span>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={Number(p.stock) <= 0}
                    onClick={() => onSellProduct(p, { method: saleMethod, memberId: saleMemberId })}
                  >
                    <ShoppingBag size={14} aria-hidden="true" /> Quick Sale + Invoice (−1 Stock)
                  </button>
                </div>
              );
            })}
          </div>
        </>
      ) : null}

      {/* Trainer Modal */}
      <Modal open={modalType === 'trainers'} onClose={close} title={editingItem ? 'Trainer Edit Karein' : 'Naya Trainer / Staff Jodein'}>
        <form onSubmit={submitTrainer}>
          <div className="form-grid">
            <div className="field"><label htmlFor="tr-name">Naam *</label><input id="tr-name" type="text" required maxLength={120} value={trForm.name} onChange={(e) => setTrForm({ ...trForm, name: e.target.value })} /></div>
            <div className="field"><label htmlFor="tr-ph">Phone *</label><input id="tr-ph" type="tel" required maxLength={30} pattern="[0-9+() -]*[0-9][0-9+() -]*" title="Valid phone number" value={trForm.phone} onChange={(e) => setTrForm({ ...trForm, phone: e.target.value })} /></div>
            <div className="field"><label htmlFor="tr-sp">Specialty *</label><input id="tr-sp" type="text" required maxLength={120} value={trForm.specialty} onChange={(e) => setTrForm({ ...trForm, specialty: e.target.value })} /></div>
            <div className="field"><label htmlFor="tr-sh">Shift</label><input id="tr-sh" type="text" maxLength={80} value={trForm.shift} onChange={(e) => setTrForm({ ...trForm, shift: e.target.value })} /></div>
            <div className="field"><label htmlFor="tr-sal">Salary (₹)</label><input id="tr-sal" type="number" min="0" max={10000000} value={trForm.salary} onChange={(e) => setTrForm({ ...trForm, salary: e.target.value })} /></div>
            <div className="field"><label htmlFor="tr-com">PT Commission %</label><input id="tr-com" type="number" min="0" max="100" value={trForm.commissionPct} onChange={(e) => setTrForm({ ...trForm, commissionPct: e.target.value })} /></div>
            <div className="field"><label htmlFor="tr-pt">Active PT Clients</label><input id="tr-pt" type="number" min="0" max={10000} step="1" value={trForm.ptClients} onChange={(e) => setTrForm({ ...trForm, ptClients: e.target.value })} /></div>
            <div className="field">
              <label htmlFor="tr-st">Status</label>
              <select id="tr-st" value={trForm.status} onChange={(e) => setTrForm({ ...trForm, status: e.target.value })}>
                <option value="active">Active</option>
                <option value="on_leave">On Leave</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginBlockStart: 16 }}>
            <button type="button" className="btn" onClick={close}>Cancel</button>
            <button type="submit" className="btn btn-primary">{editingItem ? 'Update Trainer' : 'Save Trainer'}</button>
          </div>
        </form>
      </Modal>

      {/* Class Modal */}
      <Modal open={modalType === 'classes'} onClose={close} title={editingItem ? 'Group Class Edit Karein' : 'Nayi Group Class Schedule'}>
        <form onSubmit={submitClass}>
          <div className="form-grid">
            <div className="field"><label htmlFor="cl-name">Class Name *</label><input id="cl-name" type="text" required maxLength={120} value={clForm.name} onChange={(e) => setClForm({ ...clForm, name: e.target.value })} /></div>
            <div className="field"><label htmlFor="cl-tr">Trainer</label><input id="cl-tr" type="text" maxLength={120} value={clForm.trainerName} onChange={(e) => setClForm({ ...clForm, trainerName: e.target.value })} /></div>
            <div className="field"><label htmlFor="cl-day">Days</label><input id="cl-day" type="text" maxLength={80} value={clForm.daySchedule} onChange={(e) => setClForm({ ...clForm, daySchedule: e.target.value })} /></div>
            <div className="field"><label htmlFor="cl-time">Time Slot</label><input id="cl-time" type="text" maxLength={60} value={clForm.timeSlot} onChange={(e) => setClForm({ ...clForm, timeSlot: e.target.value })} /></div>
            <div className="field"><label htmlFor="cl-room">Room / Zone</label><input id="cl-room" type="text" maxLength={60} value={clForm.room} onChange={(e) => setClForm({ ...clForm, room: e.target.value })} /></div>
            <div className="field">
              <label htmlFor="cl-cap">Capacity</label>
              <input id="cl-cap" type="number" min={Math.max(1, Number(editingItem?.bookedCount || 0))} max={5000} step="1" required value={clForm.capacity} onChange={(e) => setClForm({ ...clForm, capacity: e.target.value })} />
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginBlockStart: 16 }}>
            <button type="button" className="btn" onClick={close}>Cancel</button>
            <button type="submit" className="btn btn-primary">{editingItem ? 'Update Class' : 'Save Class'}</button>
          </div>
        </form>
      </Modal>

      {/* Equipment Modal */}
      <Modal open={modalType === 'equipment'} onClose={close} title={editingItem ? 'Machine Edit Karein' : 'Machine / Equipment Add'}>
        <form onSubmit={submitEq}>
          <div className="form-grid">
            <div className="field"><label htmlFor="eq-name">Machine Name *</label><input id="eq-name" type="text" required maxLength={120} value={eqForm.name} onChange={(e) => setEqForm({ ...eqForm, name: e.target.value })} /></div>
            <div className="field"><label htmlFor="eq-zone">Zone *</label><input id="eq-zone" type="text" required maxLength={60} value={eqForm.zone} onChange={(e) => setEqForm({ ...eqForm, zone: e.target.value })} /></div>
            <div className="field"><label htmlFor="eq-qty">Quantity</label><input id="eq-qty" type="number" min="1" max={10000} step="1" value={eqForm.quantity} onChange={(e) => setEqForm({ ...eqForm, quantity: e.target.value })} /></div>
            <div className="field"><label htmlFor="eq-svc">Next Service Date</label><input id="eq-svc" type="date" value={eqForm.nextServiceDate} onChange={(e) => setEqForm({ ...eqForm, nextServiceDate: e.target.value })} /></div>
            <div className="field"><label htmlFor="eq-ven">Vendor</label><input id="eq-ven" type="text" maxLength={120} value={eqForm.vendor} onChange={(e) => setEqForm({ ...eqForm, vendor: e.target.value })} /></div>
            <div className="field"><label htmlFor="eq-cond">Condition</label><select id="eq-cond" value={eqForm.condition} onChange={(e) => setEqForm({ ...eqForm, condition: e.target.value })}><option value="good">Good</option><option value="needs_service">Needs Service</option><option value="out_of_order">Out of Order</option></select></div>
            <div className="field span-2"><label htmlFor="eq-notes">Notes</label><input id="eq-notes" type="text" maxLength={300} value={eqForm.notes} onChange={(e) => setEqForm({ ...eqForm, notes: e.target.value })} /></div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginBlockStart: 16 }}>
            <button type="button" className="btn" onClick={close}>Cancel</button>
            <button type="submit" className="btn btn-primary">{editingItem ? 'Update Equipment' : 'Save Equipment'}</button>
          </div>
        </form>
      </Modal>

      {/* Product Modal */}
      <Modal open={modalType === 'pos'} onClose={close} title={editingItem ? 'Product Edit Karein' : 'Supplement / Store Product Add'}>
        <form onSubmit={submitProd}>
          <div className="form-grid">
            <div className="field"><label htmlFor="pd-name">Product Name *</label><input id="pd-name" type="text" required maxLength={120} value={prForm.name} onChange={(e) => setPrForm({ ...prForm, name: e.target.value })} /></div>
            <div className="field"><label htmlFor="pd-cat">Category</label><select id="pd-cat" value={prForm.category} onChange={(e) => setPrForm({ ...prForm, category: e.target.value })}><option value="protein">Protein</option><option value="creatine">Creatine</option><option value="preworkout">Pre-Workout</option><option value="bcaa">BCAA</option><option value="gear">Gear</option><option value="drink">Energy Drink</option></select></div>
            <div className="field"><label htmlFor="pd-pr">Selling Price (₹)</label><input id="pd-pr" type="number" min="0" max={7800000} required value={prForm.price} onChange={(e) => setPrForm({ ...prForm, price: e.target.value })} /></div>
            <div className="field"><label htmlFor="pd-cp">Cost Price (₹)</label><input id="pd-cp" type="number" min="0" max={10000000} value={prForm.costPrice} onChange={(e) => setPrForm({ ...prForm, costPrice: e.target.value })} /></div>
            <div className="field"><label htmlFor="pd-st">Stock Qty</label><input id="pd-st" type="number" min="0" max={1000000} step="1" required value={prForm.stock} onChange={(e) => setPrForm({ ...prForm, stock: e.target.value })} /></div>
            <div className="field"><label htmlFor="pd-min">Low-Stock Alert At</label><input id="pd-min" type="number" min="0" max={100000} step="1" value={prForm.minStock} onChange={(e) => setPrForm({ ...prForm, minStock: e.target.value })} /></div>
            <div className="field span-2"><label htmlFor="pd-unit">Unit (tub / jar / pcs)</label><input id="pd-unit" type="text" maxLength={30} value={prForm.unit} onChange={(e) => setPrForm({ ...prForm, unit: e.target.value })} /></div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginBlockStart: 16 }}>
            <button type="button" className="btn" onClick={close}>Cancel</button>
            <button type="submit" className="btn btn-primary">{editingItem ? 'Update Product' : 'Save Product'}</button>
          </div>
        </form>
      </Modal>
    </>
  );
}
