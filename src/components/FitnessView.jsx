import { useEffect, useMemo, useState } from 'react';
import {
  Calculator,
  Dumbbell,
  Edit2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Timer,
  Trash2,
  Utensils
} from 'lucide-react';
import { calculateMetrics, formatDateShort, todayISO } from '../lib/automation.js';
import { WeightTrendSvg } from './Charts.jsx';
import Modal from './Modal.jsx';

let sharedFitnessBeepCtx = null;
function playFitnessBeep() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!sharedFitnessBeepCtx || sharedFitnessBeepCtx.state === 'closed') {
      sharedFitnessBeepCtx = new AudioCtx();
    }
    if (sharedFitnessBeepCtx.state === 'suspended') {
      sharedFitnessBeepCtx.resume().catch(() => {});
    }
    const osc = sharedFitnessBeepCtx.createOscillator();
    osc.frequency.value = 920;
    osc.connect(sharedFitnessBeepCtx.destination);
    osc.start();
    osc.stop(sharedFitnessBeepCtx.currentTime + 0.25);
  } catch {
    // Audio optional
  }
}

export default function FitnessView({
  members,
  workouts,
  diets,
  progress,
  onSaveWorkout,
  onDeleteWorkout,
  onSaveDiet,
  onDeleteDiet,
  onSaveProgress,
  onDeleteProgress
}) {
  const [subTab, setSubTab] = useState('workouts');
  const [woOpen, setWoOpen] = useState(false);
  const [dietOpen, setDietOpen] = useState(false);
  const [progOpen, setProgOpen] = useState(false);
  const [editingWo, setEditingWo] = useState(null);
  const [editingDiet, setEditingDiet] = useState(null);
  const [editingProg, setEditingProg] = useState(null);

  const [woForm, setWoForm] = useState({ name: '', goal: 'Muscle Gain', level: 'intermediate', daysPerWeek: 5, assignedTo: '', scheduleText: '' });
  const [dietForm, setDietForm] = useState({ name: '', type: 'veg', goal: 'Fat Loss', calories: 1900, proteinG: 120, carbsG: 200, fatsG: 55, assignedTo: '', mealsText: '' });
  const [progForm, setProgForm] = useState({ memberId: members[0]?.id || '', date: todayISO(), weightKg: 70, heightCm: 174, bodyFatPct: 18, chestIn: 38, waistIn: 32, armsIn: 14, notes: '' });
  const [selectedProgMember, setSelectedProgMember] = useState(members[0]?.id || '');

  // BMI / TDEE / Macro Calculator
  const [calc, setCalc] = useState({ weightKg: 74, heightCm: 175, age: 26, gender: 'male', activity: 'moderate', goal: 'cut' });
  const metrics = useMemo(() => calculateMetrics(calc), [calc]);

  // HIIT / Rest Timer
  const [presetSec, setPresetSec] = useState(60);
  const [secondsLeft, setSecondsLeft] = useState(60);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running) return undefined;
    const id = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          playFitnessBeep();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [running]);

  const memberLogs = useMemo(
    () => progress.filter((p) => !selectedProgMember || p.memberId === selectedProgMember),
    [progress, selectedProgMember]
  );

  const openNewWorkout = () => {
    setEditingWo(null);
    setWoForm({ name: '', goal: 'Muscle Gain', level: 'intermediate', daysPerWeek: 5, assignedTo: '', scheduleText: '' });
    setWoOpen(true);
  };

  const openEditWorkout = (wo) => {
    setEditingWo(wo);
    setWoForm({
      name: wo.name || '',
      goal: wo.goal || 'Muscle Gain',
      level: wo.level || 'intermediate',
      daysPerWeek: wo.daysPerWeek ?? 5,
      assignedTo: wo.assignedTo || '',
      scheduleText: wo.scheduleText || ''
    });
    setWoOpen(true);
  };

  const openNewDiet = () => {
    setEditingDiet(null);
    setDietForm({ name: '', type: 'veg', goal: 'Fat Loss', calories: 1900, proteinG: 120, carbsG: 200, fatsG: 55, assignedTo: '', mealsText: '' });
    setDietOpen(true);
  };

  const openEditDiet = (d) => {
    setEditingDiet(d);
    setDietForm({
      name: d.name || '',
      type: d.type || 'veg',
      goal: d.goal || 'Fat Loss',
      calories: d.calories ?? 1900,
      proteinG: d.proteinG ?? 120,
      carbsG: d.carbsG ?? 200,
      fatsG: d.fatsG ?? 55,
      assignedTo: d.assignedTo || '',
      mealsText: d.mealsText || ''
    });
    setDietOpen(true);
  };

  const openNewProg = () => {
    setEditingProg(null);
    setProgForm({ memberId: members[0]?.id || '', date: todayISO(), weightKg: 70, heightCm: 174, bodyFatPct: 18, chestIn: 38, waistIn: 32, armsIn: 14, notes: '' });
    setProgOpen(true);
  };

  const openEditProg = (l) => {
    setEditingProg(l);
    setProgForm({
      memberId: l.memberId || '',
      date: l.date || todayISO(),
      weightKg: l.weightKg ?? 70,
      heightCm: l.heightCm ?? 170,
      bodyFatPct: l.bodyFatPct ?? 0,
      chestIn: l.chestIn ?? 0,
      waistIn: l.waistIn ?? 0,
      armsIn: l.armsIn ?? 0,
      notes: l.notes || ''
    });
    setProgOpen(true);
  };

  const submitWorkout = async (e) => {
    e.preventDefault();
    const payload = { ...woForm, daysPerWeek: Math.min(7, Math.max(1, Math.round(Number(woForm.daysPerWeek || 5)))) };
    if (!editingWo) payload.createdAt = new Date().toISOString();
    else if (editingWo.createdAt) payload.createdAt = editingWo.createdAt;
    const ok = await onSaveWorkout(payload, editingWo?.id);
    if (ok) {
      setWoOpen(false);
      setEditingWo(null);
    }
  };

  const submitDiet = async (e) => {
    e.preventDefault();
    const payload = {
      ...dietForm,
      calories: Number(dietForm.calories || 0),
      proteinG: Number(dietForm.proteinG || 0),
      carbsG: Number(dietForm.carbsG || 0),
      fatsG: Number(dietForm.fatsG || 0)
    };
    if (!editingDiet) payload.createdAt = new Date().toISOString();
    else if (editingDiet.createdAt) payload.createdAt = editingDiet.createdAt;
    const ok = await onSaveDiet(payload, editingDiet?.id);
    if (ok) {
      setDietOpen(false);
      setEditingDiet(null);
    }
  };

  const submitProgress = async (e) => {
    e.preventDefault();
    const mem = members.find((m) => m.id === progForm.memberId) || members[0];
    const hm = Number(progForm.heightCm || 170) / 100;
    const bmi = hm > 0 ? Math.min(200, +(Number(progForm.weightKg) / (hm * hm)).toFixed(1)) : 0;
    const payload = {
      ...progForm,
      memberName: editingProg ? editingProg.memberName : (mem?.name || 'Member'),
      weightKg: Number(progForm.weightKg),
      heightCm: Number(progForm.heightCm || 0),
      bodyFatPct: Number(progForm.bodyFatPct || 0),
      chestIn: Number(progForm.chestIn || 0),
      waistIn: Number(progForm.waistIn || 0),
      armsIn: Number(progForm.armsIn || 0),
      bmi
    };
    if (!editingProg) {
      payload.memberId = mem?.id || 'manual';
      payload.createdAt = new Date().toISOString();
    } else {
      if (editingProg.memberId !== undefined) payload.memberId = editingProg.memberId;
      else delete payload.memberId;
      if (editingProg.createdAt) payload.createdAt = editingProg.createdAt;
    }
    const ok = await onSaveProgress(payload, editingProg?.id);
    if (ok) {
      setProgOpen(false);
      setEditingProg(null);
    }
  };

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  return (
    <>
      <div className="panel" style={{ paddingBlock: 10 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <div className="tablist" role="tablist" aria-label="Fitness tools">
            <button type="button" role="tab" className="tab-btn" aria-selected={subTab === 'workouts'} onClick={() => setSubTab('workouts')}>
              Workouts ({workouts.length})
            </button>
            <button type="button" role="tab" className="tab-btn" aria-selected={subTab === 'diets'} onClick={() => setSubTab('diets')}>
              Indian Diet Plans ({diets.length})
            </button>
            <button type="button" role="tab" className="tab-btn" aria-selected={subTab === 'progress'} onClick={() => setSubTab('progress')}>
              Body Progress ({progress.length})
            </button>
            <button type="button" role="tab" className="tab-btn" aria-selected={subTab === 'tools'} onClick={() => setSubTab('tools')}>
              BMI / Macros &amp; Timer
            </button>
          </div>
          {subTab === 'workouts' ? (
            <button type="button" className="btn btn-primary btn-sm" onClick={openNewWorkout}><Plus size={14} aria-hidden="true" /> Naya Workout</button>
          ) : subTab === 'diets' ? (
            <button type="button" className="btn btn-primary btn-sm" onClick={openNewDiet}><Plus size={14} aria-hidden="true" /> Naya Diet Plan</button>
          ) : subTab === 'progress' ? (
            <button type="button" className="btn btn-primary btn-sm" onClick={openNewProg}><Plus size={14} aria-hidden="true" /> Measurement Log</button>
          ) : null}
        </div>
      </div>

      {subTab === 'workouts' ? (
        <div className="grid-2">
          {workouts.map((wo) => (
            <div key={wo.id} className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                <div>
                  <div style={{ display: 'flex', gap: 6, marginBlockEnd: 6 }}>
                    <span className="badge badge-info">{wo.level}</span>
                    <span className="badge badge-neutral">{wo.daysPerWeek} days/wk</span>
                  </div>
                  <h3 style={{ margin: 0, fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Dumbbell size={17} color="var(--brand)" aria-hidden="true" /> {wo.name}
                  </h3>
                </div>
                <div className="row-actions">
                  <button type="button" className="icon-btn" onClick={() => openEditWorkout(wo)} aria-label={`${wo.name} edit karein`}>
                    <Edit2 size={14} aria-hidden="true" />
                  </button>
                  {onDeleteWorkout ? (
                    <button type="button" className="icon-btn" onClick={() => onDeleteWorkout(wo)} aria-label={`Delete ${wo.name}`} style={{ color: 'var(--danger)' }}>
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              </div>
              <pre style={{ margin: 0, padding: 12, borderRadius: 8, background: 'var(--surface-2)', fontSize: '0.82rem', fontFamily: 'var(--font-sans)', whiteSpace: 'pre-wrap' }}>
                {wo.scheduleText}
              </pre>
              <span className="field-hint">Assigned: {wo.assignedTo || 'All Members'} • Goal: {wo.goal}</span>
            </div>
          ))}
        </div>
      ) : null}

      {subTab === 'diets' ? (
        <div className="grid-2">
          {diets.map((d) => (
            <div key={d.id} className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                <div>
                  <div style={{ display: 'flex', gap: 6, marginBlockEnd: 6 }}>
                    <span className={`badge ${d.type === 'veg' ? 'badge-ok' : 'badge-warn'}`}>{String(d.type).replace('_', ' ')}</span>
                    <span className="badge badge-neutral">{d.goal}</span>
                  </div>
                  <h3 style={{ margin: 0, fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Utensils size={16} color="var(--ok)" aria-hidden="true" /> {d.name}
                  </h3>
                </div>
                <div className="row-actions">
                  <button type="button" className="icon-btn" onClick={() => openEditDiet(d)} aria-label={`${d.name} edit karein`}>
                    <Edit2 size={14} aria-hidden="true" />
                  </button>
                  {onDeleteDiet ? (
                    <button type="button" className="icon-btn" onClick={() => onDeleteDiet(d)} aria-label={`Delete ${d.name}`} style={{ color: 'var(--danger)' }}>
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              </div>
              <div className="chip-row tabular">
                <span className="badge badge-info">{d.calories} kcal</span>
                <span className="badge badge-ok">P: {d.proteinG}g</span>
                <span className="badge badge-warn">C: {d.carbsG}g</span>
                <span className="badge badge-neutral">F: {d.fatsG}g</span>
              </div>
              <pre style={{ margin: 0, padding: 12, borderRadius: 8, background: 'var(--surface-2)', fontSize: '0.82rem', fontFamily: 'var(--font-sans)', whiteSpace: 'pre-wrap' }}>
                {d.mealsText}
              </pre>
              <span className="field-hint">Assigned: {d.assignedTo || 'All Members'}</span>
            </div>
          ))}
        </div>
      ) : null}

      {subTab === 'progress' ? (
        <div className="grid-aside">
          <div className="panel">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">Body Progress Trend</h2>
                <p className="panel-sub">Weight, BMI aur body fat transformation track</p>
              </div>
              <select style={{ inlineSize: 190 }} value={selectedProgMember} onChange={(e) => setSelectedProgMember(e.target.value)} aria-label="Member select karein">
                <option value="">Sabhi Members</option>
                {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </div>
            <WeightTrendSvg logs={memberLogs} />
            <hr className="divider" />
            <div tabIndex={0} role="region" aria-label="Progress measurements table" className="table-wrapper">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Member</th>
                    <th scope="col">Date</th>
                    <th scope="col">Weight</th>
                    <th scope="col">BMI</th>
                    <th scope="col">Waist</th>
                    <th scope="col">Note</th>
                    <th scope="col">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {memberLogs.map((l) => (
                    <tr key={l.id}>
                      <th scope="row">{l.memberName}</th>
                      <td data-label="Date" className="tabular">{formatDateShort(l.date)}</td>
                      <td data-label="Weight" className="tabular">{l.weightKg} kg</td>
                      <td data-label="BMI" className="tabular">{l.bmi}</td>
                      <td data-label="Waist" className="tabular">{l.waistIn}&quot;</td>
                      <td data-label="Note">{l.notes || '—'}</td>
                      <td data-label="Actions">
                        <div className="row-actions">
                          <button type="button" className="icon-btn" onClick={() => openEditProg(l)} aria-label={`${l.memberName} log edit karein`}>
                            <Edit2 size={14} aria-hidden="true" />
                          </button>
                          {onDeleteProgress ? (
                            <button type="button" className="icon-btn" onClick={() => onDeleteProgress(l)} aria-label={`${l.memberName} log delete karein`} style={{ color: 'var(--danger)' }}>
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
          </div>
          <div className="panel">
            <h2 className="panel-title" style={{ marginBlockEnd: 8 }}>Smart Coaching Tip</h2>
            <p className="field-hint">
              Har 15 din mein weight + waist + arms log karein. Agar weight steady hai aur waist kam ho rahi hai, matlab muscle gain aur fat loss dono sahi track par hain!
            </p>
          </div>
        </div>
      ) : null}

      {subTab === 'tools' ? (
        <div className="grid-2">
          <div className="panel">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">BMI / BMR / TDEE &amp; Macro Calculator</h2>
                <p className="panel-sub">Instant client-side calculator (save ki zaroorat nahi)</p>
              </div>
              <Calculator size={19} color="var(--brand)" aria-hidden="true" />
            </div>
            <div className="form-grid">
              <div className="field"><label htmlFor="c-w">Weight (kg)</label><input id="c-w" type="number" min="20" max="400" value={calc.weightKg} onChange={(e) => setCalc({ ...calc, weightKg: e.target.value })} /></div>
              <div className="field"><label htmlFor="c-h">Height (cm)</label><input id="c-h" type="number" min="80" max="260" value={calc.heightCm} onChange={(e) => setCalc({ ...calc, heightCm: e.target.value })} /></div>
              <div className="field"><label htmlFor="c-a">Age</label><input id="c-a" type="number" min="10" max="110" value={calc.age} onChange={(e) => setCalc({ ...calc, age: e.target.value })} /></div>
              <div className="field">
                <label htmlFor="c-g">Gender</label>
                <select id="c-g" value={calc.gender} onChange={(e) => setCalc({ ...calc, gender: e.target.value })}>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="c-act">Activity Level</label>
                <select id="c-act" value={calc.activity} onChange={(e) => setCalc({ ...calc, activity: e.target.value })}>
                  <option value="sedentary">Sedentary</option>
                  <option value="light">Light (1-3d)</option>
                  <option value="moderate">Moderate (3-5d)</option>
                  <option value="high">High (6-7d)</option>
                  <option value="athlete">Athlete</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="c-goal">Goal</label>
                <select id="c-goal" value={calc.goal} onChange={(e) => setCalc({ ...calc, goal: e.target.value })}>
                  <option value="cut">Fat Loss (Deficit)</option>
                  <option value="maintain">Maintain</option>
                  <option value="bulk">Muscle Gain (Surplus)</option>
                </select>
              </div>
            </div>
            <hr className="divider" />
            <div className="kpi-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
              <div><span className="field-hint">BMI</span><div style={{ fontSize: '1.5rem', fontWeight: 800 }} className="tabular">{metrics.bmi}</div><span className="badge badge-info">{metrics.bmiLabel}</span></div>
              <div><span className="field-hint">TDEE</span><div style={{ fontSize: '1.5rem', fontWeight: 800 }} className="tabular">{metrics.tdee}</div><span className="field-hint">kcal/day</span></div>
              <div><span className="field-hint">Target</span><div style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--brand)' }} className="tabular">{metrics.targetCalories}</div><span className="field-hint">kcal/day</span></div>
            </div>
            <div className="chip-row" style={{ marginBlockStart: 12 }}>
              <span className="badge badge-ok">Protein: {metrics.proteinG}g</span>
              <span className="badge badge-warn">Carbs: {metrics.carbsG}g</span>
              <span className="badge badge-neutral">Fats: {metrics.fatsG}g</span>
            </div>
          </div>

          <div className="panel">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">HIIT / Rest Countdown Timer</h2>
                <p className="panel-sub">Set ke beech rest ya interval training ke liye beep alert</p>
              </div>
              <Timer size={19} color="var(--brand)" aria-hidden="true" />
            </div>
            <div className="chip-row" style={{ justifyContent: 'center' }}>
              {[30, 45, 60, 90, 120].map((sec) => (
                <button
                  key={sec}
                  type="button"
                  className="chip"
                  aria-pressed={presetSec === sec}
                  onClick={() => {
                    setPresetSec(sec);
                    setSecondsLeft(sec);
                    setRunning(false);
                  }}
                >
                  {sec}s
                </button>
              ))}
            </div>
            <div className="timer-readout">{mm}:{ss}</div>
            <div style={{ display: 'flex', justifyContent: 'center', gap: 10 }}>
              <button type="button" className="btn btn-primary" onClick={() => setRunning((r) => !r)}>
                {running ? <><Pause size={16} aria-hidden="true" /> Pause</> : <><Play size={16} aria-hidden="true" /> Start</>}
              </button>
              <button type="button" className="btn" onClick={() => { setRunning(false); setSecondsLeft(presetSec); }}>
                <RotateCcw size={16} aria-hidden="true" /> Reset
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Workout Modal */}
      <Modal open={woOpen} onClose={() => { setWoOpen(false); setEditingWo(null); }} title={editingWo ? 'Workout Edit Karein' : 'Naya Workout Split'}>
        <form onSubmit={submitWorkout}>
          <div className="form-grid">
            <div className="field span-2"><label htmlFor="wo-name">Plan Name *</label><input id="wo-name" type="text" required maxLength={120} value={woForm.name} onChange={(e) => setWoForm({ ...woForm, name: e.target.value })} /></div>
            <div className="field"><label htmlFor="wo-goal">Goal *</label><input id="wo-goal" type="text" required maxLength={80} value={woForm.goal} onChange={(e) => setWoForm({ ...woForm, goal: e.target.value })} /></div>
            <div className="field"><label htmlFor="wo-lvl">Level</label><select id="wo-lvl" value={woForm.level} onChange={(e) => setWoForm({ ...woForm, level: e.target.value })}><option value="beginner">Beginner</option><option value="intermediate">Intermediate</option><option value="advanced">Advanced</option></select></div>
            <div className="field"><label htmlFor="wo-days">Days / Week</label><input id="wo-days" type="number" min="1" max="7" step="1" value={woForm.daysPerWeek} onChange={(e) => setWoForm({ ...woForm, daysPerWeek: e.target.value })} /></div>
            <div className="field"><label htmlFor="wo-asgn">Assigned Members</label><input id="wo-asgn" type="text" maxLength={200} value={woForm.assignedTo} onChange={(e) => setWoForm({ ...woForm, assignedTo: e.target.value })} /></div>
            <div className="field span-2"><label htmlFor="wo-txt">Exercises &amp; Sets *</label><textarea id="wo-txt" required maxLength={1500} rows={5} value={woForm.scheduleText} onChange={(e) => setWoForm({ ...woForm, scheduleText: e.target.value })} /></div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginBlockStart: 16 }}>
            <button type="button" className="btn" onClick={() => { setWoOpen(false); setEditingWo(null); }}>Cancel</button>
            <button type="submit" className="btn btn-primary">{editingWo ? 'Update Workout' : 'Save Workout'}</button>
          </div>
        </form>
      </Modal>

      {/* Diet Modal */}
      <Modal open={dietOpen} onClose={() => { setDietOpen(false); setEditingDiet(null); }} title={editingDiet ? 'Diet Plan Edit Karein' : 'Naya Indian Diet Plan'}>
        <form onSubmit={submitDiet}>
          <div className="form-grid">
            <div className="field span-2"><label htmlFor="dt-name">Plan Name *</label><input id="dt-name" type="text" required maxLength={120} value={dietForm.name} onChange={(e) => setDietForm({ ...dietForm, name: e.target.value })} /></div>
            <div className="field"><label htmlFor="dt-type">Type</label><select id="dt-type" value={dietForm.type} onChange={(e) => setDietForm({ ...dietForm, type: e.target.value })}><option value="veg">Vegetarian</option><option value="non_veg">Non-Veg</option><option value="egg">Eggetarian</option><option value="vegan">Vegan</option></select></div>
            <div className="field"><label htmlFor="dt-goal">Goal</label><input id="dt-goal" type="text" maxLength={80} value={dietForm.goal} onChange={(e) => setDietForm({ ...dietForm, goal: e.target.value })} /></div>
            <div className="field"><label htmlFor="dt-cal">Calories</label><input id="dt-cal" type="number" min="0" max={20000} required value={dietForm.calories} onChange={(e) => setDietForm({ ...dietForm, calories: e.target.value })} /></div>
            <div className="field"><label htmlFor="dt-p">Protein (g)</label><input id="dt-p" type="number" min="0" max={2000} value={dietForm.proteinG} onChange={(e) => setDietForm({ ...dietForm, proteinG: e.target.value })} /></div>
            <div className="field"><label htmlFor="dt-c">Carbs (g)</label><input id="dt-c" type="number" min="0" max={2000} value={dietForm.carbsG} onChange={(e) => setDietForm({ ...dietForm, carbsG: e.target.value })} /></div>
            <div className="field"><label htmlFor="dt-f">Fats (g)</label><input id="dt-f" type="number" min="0" max={1000} value={dietForm.fatsG} onChange={(e) => setDietForm({ ...dietForm, fatsG: e.target.value })} /></div>
            <div className="field span-2"><label htmlFor="dt-asgn">Assigned To</label><input id="dt-asgn" type="text" maxLength={200} value={dietForm.assignedTo} onChange={(e) => setDietForm({ ...dietForm, assignedTo: e.target.value })} /></div>
            <div className="field span-2"><label htmlFor="dt-meals">Meal Schedule *</label><textarea id="dt-meals" required maxLength={1500} rows={5} value={dietForm.mealsText} onChange={(e) => setDietForm({ ...dietForm, mealsText: e.target.value })} /></div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginBlockStart: 16 }}>
            <button type="button" className="btn" onClick={() => { setDietOpen(false); setEditingDiet(null); }}>Cancel</button>
            <button type="submit" className="btn btn-primary">{editingDiet ? 'Update Diet' : 'Save Diet'}</button>
          </div>
        </form>
      </Modal>

      {/* Progress Modal */}
      <Modal open={progOpen} onClose={() => { setProgOpen(false); setEditingProg(null); }} title={editingProg ? 'Measurement Edit Karein' : 'Body Measurement Log'}>
        <form onSubmit={submitProgress}>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="pr-mem">Member</label>
              <select id="pr-mem" disabled={Boolean(editingProg)} value={progForm.memberId} onChange={(e) => setProgForm({ ...progForm, memberId: e.target.value })}>
                {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </div>
            <div className="field"><label htmlFor="pr-date">Date *</label><input id="pr-date" type="date" required value={progForm.date} onChange={(e) => setProgForm({ ...progForm, date: e.target.value })} /></div>
            <div className="field"><label htmlFor="pr-w">Weight (kg) *</label><input id="pr-w" type="number" min="1" max={500} step="0.1" required value={progForm.weightKg} onChange={(e) => setProgForm({ ...progForm, weightKg: e.target.value })} /></div>
            <div className="field"><label htmlFor="pr-h">Height (cm)</label><input id="pr-h" type="number" min="50" max={300} value={progForm.heightCm} onChange={(e) => setProgForm({ ...progForm, heightCm: e.target.value })} /></div>
            <div className="field"><label htmlFor="pr-bf">Body Fat %</label><input id="pr-bf" type="number" min="0" max={100} step="0.1" value={progForm.bodyFatPct} onChange={(e) => setProgForm({ ...progForm, bodyFatPct: e.target.value })} /></div>
            <div className="field"><label htmlFor="pr-waist">Waist (inch)</label><input id="pr-waist" type="number" min="0" max={200} step="0.1" value={progForm.waistIn} onChange={(e) => setProgForm({ ...progForm, waistIn: e.target.value })} /></div>
            <div className="field"><label htmlFor="pr-chest">Chest (inch)</label><input id="pr-chest" type="number" min="0" max={200} step="0.1" value={progForm.chestIn} onChange={(e) => setProgForm({ ...progForm, chestIn: e.target.value })} /></div>
            <div className="field"><label htmlFor="pr-arms">Arms (inch)</label><input id="pr-arms" type="number" min="0" max={200} step="0.1" value={progForm.armsIn} onChange={(e) => setProgForm({ ...progForm, armsIn: e.target.value })} /></div>
            <div className="field span-2"><label htmlFor="pr-note">Notes</label><input id="pr-note" type="text" maxLength={300} value={progForm.notes} onChange={(e) => setProgForm({ ...progForm, notes: e.target.value })} /></div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginBlockStart: 16 }}>
            <button type="button" className="btn" onClick={() => { setProgOpen(false); setEditingProg(null); }}>Cancel</button>
            <button type="submit" className="btn btn-primary">{editingProg ? 'Update Measurement' : 'Save Measurement'}</button>
          </div>
        </form>
      </Modal>
    </>
  );
}
