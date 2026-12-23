import { useState } from 'react';
import {
  CalendarClock,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
  Users,
  Wrench
} from 'lucide-react';
import { formatDateShort, formatINR, todayISO } from '../lib/automation.js';
import Modal from './Modal.jsx';

export default function OperationsView({
  trainers,
  classes,
  equipment,
  products,
  onSaveTrainer,
  onDeleteTrainer,
  onSaveClass,
  onUpdateClassBook,
  onSaveEquipment,
  onUpdateEquipmentCondition,
  onSaveProduct,
  onSellProduct
}) {
  const [subTab, setSubTab] = useState('trainers');
  const [modalType, setModalType] = useState('');

  const [trForm, setTrForm] = useState({ name: '', phone: '', specialty: 'Strength', shift: '06:00 – 14:00', salary: 25000, commissionPct: 18, ptClients: 4 });
  const [clForm, setClForm] = useState({ name: '', trainerName: trainers[0]?.name || '', daySchedule: 'Mon • Wed • Fri', timeSlot: '07:00 – 08:00 AM', room: 'Studio A', capacity: 16 });
  const [eqForm, setEqForm] = useState({ name: '', zone: 'Cardio Deck', quantity: 1, condition: 'good', nextServiceDate: todayISO(), vendor: '', notes: '' });
  const [prForm, setPrForm] = useState({ name: '', category: 'protein', price: 2499, costPrice: 1800, stock: 5, minStock: 3, unit: 'tub' });

  const close = () => setModalType('');

  const submitTrainer = async (e) => {
    e.preventDefault();
    const ok = await onSaveTrainer({
      ...trForm,
      salary: Number(trForm.salary || 0),
      commissionPct: Number(trForm.commissionPct || 0),
      ptClients: Number(trForm.ptClients || 0),
      rating: 4.8,
      status: 'active',
      createdAt: new Date().toISOString()
    });
    if (ok) close();
  };

  const submitClass = async (e) => {
    e.preventDefault();
    const ok = await onSaveClass({
      ...clForm,
      capacity: Number(clForm.capacity || 15),
      bookedCount: 0,
      status: 'open',
      createdAt: new Date().toISOString()
    });
    if (ok) close();
  };

  const submitEq = async (e) => {
    e.preventDefault();
    const ok = await onSaveEquipment({
      ...eqForm,
      quantity: Number(eqForm.quantity || 1),
      lastServiceDate: todayISO(),
      createdAt: new Date().toISOString()
    });
    if (ok) close();
  };

  const submitProd = async (e) => {
    e.preventDefault();
    const ok = await onSaveProduct({
      ...prForm,
      price: Number(prForm.price || 0),
      costPrice: Number(prForm.costPrice || 0),
      stock: Number(prForm.stock || 0),
      minStock: Number(prForm.minStock || 3),
      soldCount: 0,
      createdAt: new Date().toISOString()
    });
    if (ok) close();
  };

  return (
    <>
      <div className="panel" style={{ paddingBlock: 10 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <div className="tablist" role="tablist" aria-label="Gym operations">
            <button type="button" role="tab" className="tab-btn" aria-selected={subTab === 'trainers'} onClick={() => setSubTab('trainers')}>
              Trainers &amp; Staff ({trainers.length})
            </button>
            <button type="button" role="tab" className="tab-btn" aria-selected={subTab === 'classes'} onClick={() => setSubTab('classes')}>
              Group Classes ({classes.length})
            </button>
            <button type="button" role="tab" className="tab-btn" aria-selected={subTab === 'equipment'} onClick={() => setSubTab('equipment')}>
              Equipment ({equipment.length})
            </button>
            <button type="button" role="tab" className="tab-btn" aria-selected={subTab === 'pos'} onClick={() => setSubTab('pos')}>
              Supplement POS ({products.length})
            </button>
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setModalType(subTab)}>
            <Plus size={14} aria-hidden="true" />
            {subTab === 'trainers' ? 'Trainer Jodein' : subTab === 'classes' ? 'Nayi Class' : subTab === 'equipment' ? 'Machine Add' : 'Product Add'}
          </button>
        </div>
      </div>

      {subTab === 'trainers' ? (
        <div className="grid-2">
          {trainers.map((t) => {
            const estPayout = Number(t.salary || 0) + Number(t.ptClients || 0) * 1500;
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
                  <button type="button" className="icon-btn" onClick={() => onDeleteTrainer(t)} aria-label="Delete trainer" style={{ color: 'var(--danger)' }}>
                    <Trash2 size={14} aria-hidden="true" />
                  </button>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, padding: 10, borderRadius: 8, background: 'var(--surface-2)', fontSize: '0.82rem' }}>
                  <div><span className="field-hint">Salary</span><div className="tabular"><strong>{formatINR(t.salary)}</strong></div></div>
                  <div><span className="field-hint">PT Clients</span><div className="tabular"><strong>{t.ptClients || 0} ({t.commissionPct}%)</strong></div></div>
                  <div><span className="field-hint">Est. Payout</span><div className="tabular text-ok"><strong>{formatINR(estPayout)}</strong></div></div>
                </div>
                <div className="field-hint">Phone: {t.phone} • Rating: ★ {t.rating || 4.8}</div>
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
            return (
              <div key={c.id} className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: 8 }}>
                      <CalendarClock size={16} color="var(--brand)" aria-hidden="true" /> {c.name}
                    </h3>
                    <span className="field-hint">{c.daySchedule} • {c.timeSlot} • {c.room}</span>
                  </div>
                  <span className={`badge ${full ? 'badge-danger' : 'badge-ok'}`}>{full ? 'Full' : 'Open'}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem' }}>
                  <span>Coach: <strong>{c.trainerName}</strong></span>
                  <span className="tabular"><strong>{c.bookedCount}/{c.capacity}</strong> booked</span>
                </div>
                <div className={`bar-meter ${full ? 'danger' : 'ok'}`}>
                  <span style={{ inlineSize: `${pct}%` }} />
                </div>
                <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                  <button type="button" className="btn btn-sm" disabled={Number(c.bookedCount) <= 0} onClick={() => onUpdateClassBook(c, -1)}>
                    <Minus size={14} aria-hidden="true" /> Cancel
                  </button>
                  <button type="button" className="btn btn-primary btn-sm" disabled={full} onClick={() => onUpdateClassBook(c, 1)}>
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
                <th scope="col">Update</th>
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
                  <td data-label="Update">
                    <select
                      aria-label={`${eq.name} condition`}
                      value={eq.condition}
                      onChange={(e) => onUpdateEquipmentCondition(eq, e.target.value)}
                      style={{ minBlockSize: 34, inlineSize: 145 }}
                    >
                      <option value="good">Good</option>
                      <option value="needs_service">Needs Service</option>
                      <option value="out_of_order">Out of Order</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {subTab === 'pos' ? (
        <div className="grid-3">
          {products.map((p) => {
            const low = Number(p.stock) <= Number(p.minStock || 3);
            return (
              <div key={p.id} className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                  <div>
                    <span className="badge badge-neutral" style={{ marginBlockEnd: 6 }}>{p.category}</span>
                    <h3 style={{ margin: 0, fontSize: '1rem' }}>{p.name}</h3>
                  </div>
                  <span className={`badge ${low ? 'badge-danger' : 'badge-ok'}`}>
                    {p.stock} {p.unit}
                  </span>
                </div>
                <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.85rem', fontWeight: 800 }} className="tabular">
                  {formatINR(p.price)}
                </div>
                <span className="field-hint">
                  Sold: {p.soldCount || 0} • Margin: {formatINR(Number(p.price) - Number(p.costPrice || 0))} / unit
                </span>
                <button type="button" className="btn btn-primary btn-sm" disabled={Number(p.stock) <= 0} onClick={() => onSellProduct(p)}>
                  <ShoppingBag size={14} aria-hidden="true" /> Quick Sale (−1 Stock)
                </button>
              </div>
            );
          })}
        </div>
      ) : null}

      {/* Trainer Modal */}
      <Modal open={modalType === 'trainers'} onClose={close} title="Naya Trainer / Staff Jodein">
        <form onSubmit={submitTrainer}>
          <div className="form-grid">
            <div className="field"><label htmlFor="tr-name">Naam *</label><input id="tr-name" type="text" required maxLength={120} value={trForm.name} onChange={(e) => setTrForm({ ...trForm, name: e.target.value })} /></div>
            <div className="field"><label htmlFor="tr-ph">Phone *</label><input id="tr-ph" type="tel" required value={trForm.phone} onChange={(e) => setTrForm({ ...trForm, phone: e.target.value })} /></div>
            <div className="field"><label htmlFor="tr-sp">Specialty</label><input id="tr-sp" type="text" value={trForm.specialty} onChange={(e) => setTrForm({ ...trForm, specialty: e.target.value })} /></div>
            <div className="field"><label htmlFor="tr-sh">Shift</label><input id="tr-sh" type="text" value={trForm.shift} onChange={(e) => setTrForm({ ...trForm, shift: e.target.value })} /></div>
            <div className="field"><label htmlFor="tr-sal">Salary (₹)</label><input id="tr-sal" type="number" value={trForm.salary} onChange={(e) => setTrForm({ ...trForm, salary: e.target.value })} /></div>
            <div className="field"><label htmlFor="tr-com">PT Commission %</label><input id="tr-com" type="number" value={trForm.commissionPct} onChange={(e) => setTrForm({ ...trForm, commissionPct: e.target.value })} /></div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginBlockStart: 16 }}>
            <button type="button" className="btn" onClick={close}>Cancel</button>
            <button type="submit" className="btn btn-primary">Save Trainer</button>
          </div>
        </form>
      </Modal>

      {/* Class Modal */}
      <Modal open={modalType === 'classes'} onClose={close} title="Nayi Group Class Schedule">
        <form onSubmit={submitClass}>
          <div className="form-grid">
            <div className="field"><label htmlFor="cl-name">Class Name *</label><input id="cl-name" type="text" required value={clForm.name} onChange={(e) => setClForm({ ...clForm, name: e.target.value })} /></div>
            <div className="field"><label htmlFor="cl-tr">Trainer</label><input id="cl-tr" type="text" value={clForm.trainerName} onChange={(e) => setClForm({ ...clForm, trainerName: e.target.value })} /></div>
            <div className="field"><label htmlFor="cl-day">Days</label><input id="cl-day" type="text" value={clForm.daySchedule} onChange={(e) => setClForm({ ...clForm, daySchedule: e.target.value })} /></div>
            <div className="field"><label htmlFor="cl-time">Time Slot</label><input id="cl-time" type="text" value={clForm.timeSlot} onChange={(e) => setClForm({ ...clForm, timeSlot: e.target.value })} /></div>
            <div className="field"><label htmlFor="cl-room">Room / Zone</label><input id="cl-room" type="text" value={clForm.room} onChange={(e) => setClForm({ ...clForm, room: e.target.value })} /></div>
            <div className="field"><label htmlFor="cl-cap">Capacity</label><input id="cl-cap" type="number" min="1" value={clForm.capacity} onChange={(e) => setClForm({ ...clForm, capacity: e.target.value })} /></div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginBlockStart: 16 }}>
            <button type="button" className="btn" onClick={close}>Cancel</button>
            <button type="submit" className="btn btn-primary">Save Class</button>
          </div>
        </form>
      </Modal>

      {/* Equipment Modal */}
      <Modal open={modalType === 'equipment'} onClose={close} title="Machine / Equipment Add">
        <form onSubmit={submitEq}>
          <div className="form-grid">
            <div className="field"><label htmlFor="eq-name">Machine Name *</label><input id="eq-name" type="text" required value={eqForm.name} onChange={(e) => setEqForm({ ...eqForm, name: e.target.value })} /></div>
            <div className="field"><label htmlFor="eq-zone">Zone</label><input id="eq-zone" type="text" value={eqForm.zone} onChange={(e) => setEqForm({ ...eqForm, zone: e.target.value })} /></div>
            <div className="field"><label htmlFor="eq-qty">Quantity</label><input id="eq-qty" type="number" min="1" value={eqForm.quantity} onChange={(e) => setEqForm({ ...eqForm, quantity: e.target.value })} /></div>
            <div className="field"><label htmlFor="eq-svc">Next Service Date</label><input id="eq-svc" type="date" value={eqForm.nextServiceDate} onChange={(e) => setEqForm({ ...eqForm, nextServiceDate: e.target.value })} /></div>
            <div className="field"><label htmlFor="eq-ven">Vendor</label><input id="eq-ven" type="text" value={eqForm.vendor} onChange={(e) => setEqForm({ ...eqForm, vendor: e.target.value })} /></div>
            <div className="field"><label htmlFor="eq-cond">Condition</label><select id="eq-cond" value={eqForm.condition} onChange={(e) => setEqForm({ ...eqForm, condition: e.target.value })}><option value="good">Good</option><option value="needs_service">Needs Service</option><option value="out_of_order">Out of Order</option></select></div>
            <div className="field span-2"><label htmlFor="eq-notes">Notes</label><input id="eq-notes" type="text" value={eqForm.notes} onChange={(e) => setEqForm({ ...eqForm, notes: e.target.value })} /></div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginBlockStart: 16 }}>
            <button type="button" className="btn" onClick={close}>Cancel</button>
            <button type="submit" className="btn btn-primary">Save Equipment</button>
          </div>
        </form>
      </Modal>

      {/* Product Modal */}
      <Modal open={modalType === 'pos'} onClose={close} title="Supplement / Store Product Add">
        <form onSubmit={submitProd}>
          <div className="form-grid">
            <div className="field"><label htmlFor="pd-name">Product Name *</label><input id="pd-name" type="text" required value={prForm.name} onChange={(e) => setPrForm({ ...prForm, name: e.target.value })} /></div>
            <div className="field"><label htmlFor="pd-cat">Category</label><select id="pd-cat" value={prForm.category} onChange={(e) => setPrForm({ ...prForm, category: e.target.value })}><option value="protein">Protein</option><option value="creatine">Creatine</option><option value="preworkout">Pre-Workout</option><option value="bcaa">BCAA</option><option value="gear">Gear</option><option value="drink">Energy Drink</option></select></div>
            <div className="field"><label htmlFor="pd-pr">Selling Price (₹)</label><input id="pd-pr" type="number" required value={prForm.price} onChange={(e) => setPrForm({ ...prForm, price: e.target.value })} /></div>
            <div className="field"><label htmlFor="pd-cp">Cost Price (₹)</label><input id="pd-cp" type="number" value={prForm.costPrice} onChange={(e) => setPrForm({ ...prForm, costPrice: e.target.value })} /></div>
            <div className="field"><label htmlFor="pd-st">Stock Qty</label><input id="pd-st" type="number" required value={prForm.stock} onChange={(e) => setPrForm({ ...prForm, stock: e.target.value })} /></div>
            <div className="field"><label htmlFor="pd-min">Low-Stock Alert At</label><input id="pd-min" type="number" value={prForm.minStock} onChange={(e) => setPrForm({ ...prForm, minStock: e.target.value })} /></div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginBlockStart: 16 }}>
            <button type="button" className="btn" onClick={close}>Cancel</button>
            <button type="submit" className="btn btn-primary">Save Product</button>
          </div>
        </form>
      </Modal>
    </>
  );
}
