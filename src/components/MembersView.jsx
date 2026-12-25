import { useMemo, useState } from 'react';
import {
  Download,
  Edit2,
  ExternalLink,
  MessageCircle,
  PauseCircle,
  PlayCircle,
  Plus,
  Printer,
  QrCode,
  Search,
  Trash2,
  UserCheck,
  UserPlus
} from 'lucide-react';
import {
  addDaysISO,
  buildWhatsAppUrl,
  deriveMemberStatus,
  encodePortalPayload,
  exportToCsv,
  formatDateShort,
  formatINR,
  nextMemberCode,
  todayISO
} from '../lib/automation.js';
import Modal from './Modal.jsx';
import QrCodeImg from './QrCode.jsx';

const STATUS_BADGES = {
  active: ['badge-ok', 'Active'],
  expiring: ['badge-warn', 'Expiring'],
  overdue: ['badge-danger', 'Overdue'],
  frozen: ['badge-neutral', 'Frozen']
};

const EMPTY_MEMBER = {
  name: '',
  phone: '',
  email: '',
  gender: 'male',
  dob: '',
  goal: 'Muscle Gain',
  planId: '',
  trainerId: '',
  locker: '',
  startDate: todayISO(),
  expiryDate: addDaysISO(todayISO(), 30),
  feeAmount: 2200,
  paidAmount: 2200,
  emergencyContact: '',
  medicalNotes: ''
};

const EMPTY_LEAD = {
  name: '',
  phone: '',
  source: 'walk-in',
  interest: 'Weight Loss + Cardio',
  trialDate: todayISO(),
  followUpDate: addDaysISO(todayISO(), 1),
  stage: 'new',
  notes: ''
};

export default function MembersView({
  gym,
  members,
  plans,
  trainers,
  leads,
  workouts = [],
  diets = [],
  onSaveMember,
  onDeleteMember,
  onToggleFreezeMember,
  onSaveLead,
  onDeleteLead,
  onConvertLead,
  onOpenPortal
}) {
  const [subTab, setSubTab] = useState('members');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [memberModalOpen, setMemberModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState(null);
  const [memberForm, setMemberForm] = useState(EMPTY_MEMBER);
  const [idCardMember, setIdCardMember] = useState(null);
  const [leadModalOpen, setLeadModalOpen] = useState(false);
  const [editingLead, setEditingLead] = useState(null);
  const [leadForm, setLeadForm] = useState(EMPTY_LEAD);

  const today = todayISO();

  const enrichedMembers = useMemo(
    () => members.map((m) => ({ ...m, computedStatus: deriveMemberStatus(m, today) })),
    [members, today]
  );

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedMembers.filter((m) => {
      if (filter !== 'all' && m.computedStatus !== filter) return false;
      if (!q) return true;
      return (
        String(m.name || '').toLowerCase().includes(q) ||
        String(m.code || '').toLowerCase().includes(q) ||
        String(m.phone || '').toLowerCase().includes(q) ||
        String(m.planName || '').toLowerCase().includes(q)
      );
    });
  }, [enrichedMembers, search, filter]);

  const filteredLeads = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return leads;
    return leads.filter(
      (l) =>
        String(l.name || '').toLowerCase().includes(q) ||
        String(l.phone || '').toLowerCase().includes(q) ||
        String(l.interest || '').toLowerCase().includes(q)
    );
  }, [leads, search]);

  const openAddMember = () => {
    const defaultPlan = plans[0];
    setEditingMember(null);
    setMemberForm({
      ...EMPTY_MEMBER,
      planId: defaultPlan?.id || '',
      feeAmount: defaultPlan?.price ?? 2200,
      paidAmount: defaultPlan?.price ?? 2200,
      expiryDate: addDaysISO(today, defaultPlan?.durationDays || 30),
      trainerId: trainers[0]?.id || ''
    });
    setMemberModalOpen(true);
  };

  const openEditMember = (m) => {
    setEditingMember(m);
    setMemberForm({
      name: m.name || '',
      phone: m.phone || '',
      email: m.email || '',
      gender: m.gender || 'male',
      dob: m.dob || '',
      goal: m.goal || 'Fitness',
      planId: m.planId || '',
      trainerId: m.trainerId || '',
      locker: m.locker || '',
      startDate: m.startDate || today,
      expiryDate: m.expiryDate || addDaysISO(today, 30),
      feeAmount: m.feeAmount ?? 0,
      paidAmount: m.paidAmount ?? 0,
      emergencyContact: m.emergencyContact || '',
      medicalNotes: m.medicalNotes || ''
    });
    setMemberModalOpen(true);
  };

  const handlePlanChange = (planId) => {
    const plan = plans.find((p) => p.id === planId);
    setMemberForm((prev) => ({
      ...prev,
      planId,
      feeAmount: plan ? plan.price : prev.feeAmount,
      paidAmount: editingMember ? prev.paidAmount : plan ? plan.price : prev.paidAmount,
      expiryDate: plan ? addDaysISO(prev.startDate || today, plan.durationDays) : prev.expiryDate
    }));
  };

  const submitMember = async (e) => {
    e.preventDefault();
    const plan = plans.find((p) => p.id === memberForm.planId);
    const trainer = trainers.find((t) => t.id === memberForm.trainerId);
    const fee = Number(memberForm.feeAmount || 0);
    const paid = Number(memberForm.paidAmount || 0);
    const due = Math.max(0, fee - paid);
    const code = editingMember?.code || nextMemberCode(members);
    const payload = {
      ...memberForm,
      code,
      planName: plan?.name || editingMember?.planName || 'Custom Plan',
      trainerName: trainer?.name || '',
      feeAmount: fee,
      paidAmount: paid,
      dueAmount: due,
      status: editingMember?.status === 'frozen' ? 'frozen' : deriveMemberStatus({ expiryDate: memberForm.expiryDate }, today),
      lastCheckIn: editingMember?.lastCheckIn || '',
      streak: editingMember?.streak || 0,
      totalVisits: editingMember?.totalVisits || 0,
      updatedAt: new Date().toISOString()
    };
    if (!editingMember) payload.createdAt = new Date().toISOString();
    else if (editingMember.createdAt) payload.createdAt = editingMember.createdAt;
    const ok = await onSaveMember(payload, editingMember?.id);
    if (ok) setMemberModalOpen(false);
  };

  const openAddLead = () => {
    setEditingLead(null);
    setLeadForm({ ...EMPTY_LEAD });
    setLeadModalOpen(true);
  };

  const openEditLead = (l) => {
    setEditingLead(l);
    setLeadForm({ ...EMPTY_LEAD, ...l });
    setLeadModalOpen(true);
  };

  const submitLead = async (e) => {
    e.preventDefault();
    const payload = { ...leadForm };
    if (!editingLead) payload.createdAt = new Date().toISOString();
    else if (editingLead.createdAt) payload.createdAt = editingLead.createdAt;
    const ok = await onSaveLead(payload, editingLead?.id);
    if (ok) setLeadModalOpen(false);
  };

  return (
    <>
      <div className="panel" style={{ paddingBlock: 12 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <div className="tablist" role="tablist" aria-label="Members aur leads">
            <button
              type="button"
              role="tab"
              className="tab-btn"
              aria-selected={subTab === 'members'}
              onClick={() => setSubTab('members')}
            >
              Members Directory ({members.length})
            </button>
            <button
              type="button"
              role="tab"
              className="tab-btn"
              aria-selected={subTab === 'leads'}
              onClick={() => setSubTab('leads')}
            >
              Trial Leads &amp; CRM ({leads.length})
            </button>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() =>
                exportToCsv(
                  subTab === 'members' ? 'ironpulse-members.csv' : 'ironpulse-leads.csv',
                  subTab === 'members' ? filteredMembers : filteredLeads
                )
              }
            >
              <Download size={14} aria-hidden="true" /> Export CSV
            </button>
            {subTab === 'members' ? (
              <button type="button" className="btn btn-primary btn-sm" onClick={openAddMember}>
                <UserPlus size={15} aria-hidden="true" /> Naya Member Jodein
              </button>
            ) : (
              <button type="button" className="btn btn-primary btn-sm" onClick={openAddLead}>
                <Plus size={15} aria-hidden="true" /> Nayi Inquiry
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="toolbar">
        <div className="search-box">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={subTab === 'members' ? 'Naam, ID (IP-1001), phone ya plan khojein...' : 'Lead naam ya phone khojein...'}
            aria-label="Search records"
          />
        </div>

        {subTab === 'members' ? (
          <div className="chip-row" role="group" aria-label="Status filter">
            {[
              ['all', 'Sabhi'],
              ['active', 'Active'],
              ['expiring', 'Expiring ≤7d'],
              ['overdue', 'Overdue'],
              ['frozen', 'Frozen']
            ].map(([val, label]) => (
              <button
                key={val}
                type="button"
                className="chip"
                aria-pressed={filter === val}
                onClick={() => setFilter(val)}
              >
                {label}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {subTab === 'members' ? (
        <div tabIndex={0} role="region" aria-label="Gym members table" className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Member</th>
                <th scope="col">Phone</th>
                <th scope="col">Plan &amp; Coach</th>
                <th scope="col">Expiry</th>
                <th scope="col">Due</th>
                <th scope="col">Status</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredMembers.map((m) => {
                const [cls, label] = STATUS_BADGES[m.computedStatus] || STATUS_BADGES.active;
                const waText = `Namaste ${m.name} ji! ${gym?.name || 'IronPulse'} se update: Aapka ${m.planName} plan ${formatDateShort(m.expiryDate)} tak valid hai.${m.dueAmount > 0 ? ` Baki amount: ${formatINR(m.dueAmount)}.` : ''}`;
                return (
                  <tr key={m.id}>
                    <th scope="row">
                      <div>{m.name}</div>
                      <span className="field-hint">{m.code} • {m.goal || 'Fitness'}{m.locker ? ` • ${m.locker}` : ''}</span>
                    </th>
                    <td data-label="Phone" className="tabular">{m.phone}</td>
                    <td data-label="Plan & Coach">
                      <div>{m.planName}</div>
                      <span className="field-hint">{m.trainerName || 'General Floor'}</span>
                    </td>
                    <td data-label="Expiry" className="tabular">{formatDateShort(m.expiryDate)}</td>
                    <td data-label="Due" className={`tabular ${Number(m.dueAmount) > 0 ? 'text-danger' : 'text-ok'}`}>
                      <strong>{Number(m.dueAmount) > 0 ? formatINR(m.dueAmount) : 'Clear'}</strong>
                    </td>
                    <td data-label="Status"><span className={`badge ${cls}`}>{label}</span></td>
                    <td data-label="Actions">
                      <div className="row-actions">
                        <button type="button" className="icon-btn" onClick={() => setIdCardMember(m)} aria-label={`${m.name} QR ID Card`} title="QR ID Card">
                          <QrCode size={15} aria-hidden="true" />
                        </button>
                        <a
                          className="icon-btn"
                          href={buildWhatsAppUrl(m.phone, waText)}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`${m.name} WhatsApp bhejein`}
                          style={{ color: 'var(--whatsapp)' }}
                        >
                          <MessageCircle size={15} aria-hidden="true" />
                        </a>
                        <button type="button" className="icon-btn" onClick={() => onToggleFreezeMember(m)} aria-label={m.status === 'frozen' ? 'Resume membership' : 'Freeze membership'}>
                          {m.status === 'frozen' ? <PlayCircle size={15} aria-hidden="true" /> : <PauseCircle size={15} aria-hidden="true" />}
                        </button>
                        <button type="button" className="icon-btn" onClick={() => openEditMember(m)} aria-label={`${m.name} edit karein`}>
                          <Edit2 size={15} aria-hidden="true" />
                        </button>
                        <button type="button" className="icon-btn" onClick={() => onDeleteMember(m)} aria-label={`${m.name} delete karein`} style={{ color: 'var(--danger)' }}>
                          <Trash2 size={15} aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {!filteredMembers.length ? (
                <tr>
                  <td colSpan={7} className="empty-state">
                    <strong>Koi member nahi mila</strong>
                    Filter change karein ya naya member add karein.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      ) : (
        <div tabIndex={0} role="region" aria-label="Trial leads pipeline" className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Lead Naam</th>
                <th scope="col">Phone</th>
                <th scope="col">Source</th>
                <th scope="col">Interest</th>
                <th scope="col">Follow-Up</th>
                <th scope="col">Stage</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredLeads.map((l) => (
                <tr key={l.id}>
                  <th scope="row">
                    <div>{l.name}</div>
                    <span className="field-hint">{l.notes || '—'}</span>
                  </th>
                  <td data-label="Phone" className="tabular">{l.phone}</td>
                  <td data-label="Source"><span className="badge badge-neutral">{l.source}</span></td>
                  <td data-label="Interest">{l.interest}</td>
                  <td data-label="Follow-Up" className="tabular">{formatDateShort(l.followUpDate)}</td>
                  <td data-label="Stage">
                    <span className={`badge ${l.stage === 'converted' ? 'badge-ok' : l.stage === 'lost' ? 'badge-danger' : 'badge-info'}`}>
                      {String(l.stage || '').replace('_', ' ')}
                    </span>
                  </td>
                  <td data-label="Actions">
                    <div className="row-actions">
                      {l.stage !== 'converted' ? (
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => onConvertLead(l)}>
                          <UserCheck size={14} aria-hidden="true" /> Member Banao
                        </button>
                      ) : null}
                      <a
                        className="icon-btn"
                        href={buildWhatsAppUrl(l.phone, `Namaste ${l.name} ji! ${gym?.name || 'IronPulse'} mein ${l.interest} free trial ke liye aapka slot ready hai. Kab aana chahenge?`)}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`${l.name} WhatsApp`}
                        style={{ color: 'var(--whatsapp)' }}
                      >
                        <MessageCircle size={15} aria-hidden="true" />
                      </a>
                      <button type="button" className="icon-btn" onClick={() => openEditLead(l)} aria-label="Edit lead">
                        <Edit2 size={15} aria-hidden="true" />
                      </button>
                      <button type="button" className="icon-btn" onClick={() => onDeleteLead(l)} aria-label="Delete lead" style={{ color: 'var(--danger)' }}>
                        <Trash2 size={15} aria-hidden="true" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {!filteredLeads.length ? (
                <tr>
                  <td colSpan={7} className="empty-state">
                    <strong>Koi inquiry nahi mili</strong>
                    Walk-in ya Instagram lead add karke follow-up automate karein.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      )}

      {/* Member Form Modal */}
      <Modal
        open={memberModalOpen}
        onClose={() => setMemberModalOpen(false)}
        title={editingMember ? 'Member Edit Karein' : 'Naya Member Jodein'}
        wide
      >
        <form onSubmit={submitMember}>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="mem-name">Pura Naam *</label>
              <input id="mem-name" type="text" required maxLength={120} value={memberForm.name} onChange={(e) => setMemberForm({ ...memberForm, name: e.target.value })} placeholder="Jaise: Rahul Sharma" />
            </div>
            <div className="field">
              <label htmlFor="mem-phone">Mobile / WhatsApp Number *</label>
              <input id="mem-phone" type="tel" required maxLength={20} inputMode="tel" pattern="[0-9+() -]*[0-9][0-9+() -]*" title="Valid phone number" value={memberForm.phone} onChange={(e) => setMemberForm({ ...memberForm, phone: e.target.value })} placeholder="9876543210" />
            </div>
            <div className="field">
              <label htmlFor="mem-email">Email</label>
              <input id="mem-email" type="email" maxLength={160} value={memberForm.email} onChange={(e) => setMemberForm({ ...memberForm, email: e.target.value })} placeholder="member@example.com" />
            </div>
            <div className="field">
              <label htmlFor="mem-dob">Date of Birth (Birthday Auto-Wish)</label>
              <input id="mem-dob" type="date" value={memberForm.dob} onChange={(e) => setMemberForm({ ...memberForm, dob: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="mem-plan">Membership Plan *</label>
              <select id="mem-plan" value={memberForm.planId} onChange={(e) => handlePlanChange(e.target.value)} required>
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} ({formatINR(p.price)} / {p.durationDays}d)</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="mem-trainer">Assigned Trainer</label>
              <select id="mem-trainer" value={memberForm.trainerId} onChange={(e) => setMemberForm({ ...memberForm, trainerId: e.target.value })}>
                <option value="">General Floor</option>
                {trainers.map((t) => (
                  <option key={t.id} value={t.id}>{t.name} ({t.specialty})</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="mem-start">Start Date</label>
              <input id="mem-start" type="date" value={memberForm.startDate} onChange={(e) => setMemberForm({ ...memberForm, startDate: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="mem-exp">Expiry Date *</label>
              <input id="mem-exp" type="date" min={memberForm.startDate || undefined} required value={memberForm.expiryDate} onChange={(e) => setMemberForm({ ...memberForm, expiryDate: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="mem-fee">Plan Fee (₹)</label>
              <input id="mem-fee" type="number" min="0" max={10000000} value={memberForm.feeAmount} onChange={(e) => setMemberForm({ ...memberForm, feeAmount: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="mem-paid">Abhi Paid (₹)</label>
              <input id="mem-paid" type="number" min="0" max={10000000} value={memberForm.paidAmount} onChange={(e) => setMemberForm({ ...memberForm, paidAmount: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="mem-goal">Fitness Goal</label>
              <select id="mem-goal" value={memberForm.goal} onChange={(e) => setMemberForm({ ...memberForm, goal: e.target.value })}>
                <option>Muscle Gain</option>
                <option>Fat Loss</option>
                <option>Strength</option>
                <option>Cardio &amp; Toning</option>
                <option>Rehab &amp; Mobility</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="mem-locker">Locker No.</label>
              <input id="mem-locker" type="text" maxLength={20} value={memberForm.locker} onChange={(e) => setMemberForm({ ...memberForm, locker: e.target.value })} placeholder="L-14" />
            </div>
            <div className="field">
              <label htmlFor="mem-emg">Emergency Contact</label>
              <input id="mem-emg" type="text" maxLength={120} value={memberForm.emergencyContact} onChange={(e) => setMemberForm({ ...memberForm, emergencyContact: e.target.value })} placeholder="Phone / Relation" />
            </div>
            <div className="field">
              <label htmlFor="mem-med">Health / Injury Notes</label>
              <input id="mem-med" type="text" maxLength={300} value={memberForm.medicalNotes} onChange={(e) => setMemberForm({ ...memberForm, medicalNotes: e.target.value })} placeholder="BP, knee pain, etc." />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginBlockStart: 20 }}>
            <button type="button" className="btn" onClick={() => setMemberModalOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary">{editingMember ? 'Update Member' : 'Member Save Karein'}</button>
          </div>
        </form>
      </Modal>

      {/* Digital QR ID Card Modal */}
      <Modal
        open={Boolean(idCardMember)}
        onClose={() => setIdCardMember(null)}
        title="Digital Member QR Pass &amp; Portal"
        footer={
          idCardMember ? (() => {
            const firstName = String(idCardMember.name || '').split(' ')[0];
            const wo = workouts.find((w) => String(w.assignedTo || '').includes(firstName)) || workouts[0] || null;
            const dt = diets.find((d) => String(d.assignedTo || '').includes(firstName)) || diets[0] || null;
            const snapshot = {
              gymName: gym?.name || 'IronPulse Fitness Studio',
              gymPhone: gym?.phone || '',
              upiId: gym?.upiId || '',
              memberId: idCardMember.id,
              code: idCardMember.code,
              name: idCardMember.name,
              planName: idCardMember.planName,
              expiryDate: idCardMember.expiryDate,
              dueAmount: Number(idCardMember.dueAmount || 0),
              status: deriveMemberStatus(idCardMember, today),
              streak: Number(idCardMember.streak || 0),
              trainerName: idCardMember.trainerName || 'Floor',
              workout: wo ? { name: wo.name, scheduleText: wo.scheduleText } : null,
              diet: dt ? { name: dt.name, calories: dt.calories, proteinG: dt.proteinG, carbsG: dt.carbsG, mealsText: dt.mealsText } : null
            };
            const portalUrl = `${window.location.origin}/?portal=${encodePortalPayload(snapshot)}`;
            return (
              <>
                <button type="button" className="btn btn-sm" onClick={() => onOpenPortal?.(snapshot)}>
                  <ExternalLink size={14} aria-hidden="true" /> Portal View
                </button>
                <a
                  className="btn btn-whatsapp btn-sm"
                  href={buildWhatsAppUrl(idCardMember.phone, `Namaste ${idCardMember.name} ji! Aapka ${snapshot.gymName} Digital Pass, Workout & Diet Portal link: ${portalUrl}`)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <MessageCircle size={14} aria-hidden="true" /> Share Link
                </a>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => window.print()}>
                  <Printer size={14} aria-hidden="true" /> Print
                </button>
              </>
            );
          })() : null
        }
      >
        {idCardMember ? (
          <div className="id-card">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <img src="/images/ironpulse-logo.jpg" alt="" width={36} height={36} style={{ borderRadius: 8 }} />
                <div>
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.2rem', fontWeight: 800, letterSpacing: '0.03em' }}>
                    {gym?.name || 'IronPulse Fitness'}
                  </div>
                  <div style={{ fontSize: '0.72rem', opacity: 0.72 }}>DIGITAL ENTRY PASS</div>
                </div>
              </div>
              <span className="badge badge-ok">{idCardMember.code}</span>
            </div>

            <div className="id-card-qr">
              <QrCodeImg value={`IRONPULSE:${idCardMember.code}:${idCardMember.id}`} size={168} alt={`${idCardMember.name} entry QR code`} />
            </div>

            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: '1.2rem', fontWeight: 800 }}>{idCardMember.name}</div>
              <div style={{ fontSize: '0.84rem', opacity: 0.78 }}>{idCardMember.planName}</div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, padding: '10px 12px', borderRadius: 10, background: 'rgba(255,255,255,0.06)', fontSize: '0.8rem' }}>
              <div>
                <div style={{ opacity: 0.65 }}>Valid Till</div>
                <strong className="tabular">{formatDateShort(idCardMember.expiryDate)}</strong>
              </div>
              <div>
                <div style={{ opacity: 0.65 }}>Coach</div>
                <strong>{idCardMember.trainerName || 'Floor'}</strong>
              </div>
            </div>
          </div>
        ) : null}
      </Modal>

      {/* Lead Modal */}
      <Modal
        open={leadModalOpen}
        onClose={() => setLeadModalOpen(false)}
        title={editingLead ? 'Inquiry Edit Karein' : 'Nayi Walk-in / Online Lead'}
      >
        <form onSubmit={submitLead}>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="lead-name">Naam *</label>
              <input id="lead-name" type="text" required maxLength={120} value={leadForm.name} onChange={(e) => setLeadForm({ ...leadForm, name: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="lead-phone">WhatsApp Phone *</label>
              <input id="lead-phone" type="tel" required maxLength={20} pattern="[0-9+() -]*[0-9][0-9+() -]*" title="Valid phone number" value={leadForm.phone} onChange={(e) => setLeadForm({ ...leadForm, phone: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="lead-source">Source</label>
              <select id="lead-source" value={leadForm.source} onChange={(e) => setLeadForm({ ...leadForm, source: e.target.value })}>
                <option value="walk-in">Walk-In</option>
                <option value="instagram">Instagram</option>
                <option value="google">Google Search</option>
                <option value="referral">Referral</option>
                <option value="whatsapp">WhatsApp</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="lead-stage">Stage</label>
              <select id="lead-stage" disabled={editingLead?.stage === 'converted'} value={leadForm.stage} onChange={(e) => setLeadForm({ ...leadForm, stage: e.target.value })}>
                <option value="new">New Inquiry</option>
                <option value="trial_booked">Trial Booked</option>
                <option value="followed_up">Followed Up</option>
                <option value="converted">Converted</option>
                <option value="lost">Lost</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="lead-trial">Trial Date</label>
              <input id="lead-trial" type="date" value={leadForm.trialDate} onChange={(e) => setLeadForm({ ...leadForm, trialDate: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="lead-fu">Auto Follow-Up Date</label>
              <input id="lead-fu" type="date" value={leadForm.followUpDate} onChange={(e) => setLeadForm({ ...leadForm, followUpDate: e.target.value })} />
            </div>
            <div className="field span-2">
              <label htmlFor="lead-interest">Interest / Goal</label>
              <input id="lead-interest" type="text" maxLength={120} value={leadForm.interest} onChange={(e) => setLeadForm({ ...leadForm, interest: e.target.value })} />
            </div>
            <div className="field span-2">
              <label htmlFor="lead-notes">Notes</label>
              <textarea id="lead-notes" maxLength={400} value={leadForm.notes} onChange={(e) => setLeadForm({ ...leadForm, notes: e.target.value })} />
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginBlockStart: 18 }}>
            <button type="button" className="btn" onClick={() => setLeadModalOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary">Lead Save Karein</button>
          </div>
        </form>
      </Modal>
    </>
  );
}
