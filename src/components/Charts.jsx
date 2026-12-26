import { formatINR } from '../lib/automation.js';

export function FinanceBarsChart({ revenue, expenses, dueAmount }) {
  const maxVal = Math.max(revenue, expenses, dueAmount, 1000);
  const bars = [
    { label: 'Kamai (Revenue)', val: revenue, color: 'var(--ok)' },
    { label: 'Kharch (Expenses)', val: expenses, color: 'var(--warn)' },
    { label: 'Baki Fees (Due)', val: dueAmount, color: 'var(--danger)' }
  ];

  return (
    <figure style={{ margin: 0 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {bars.map((b) => {
          const pct = Math.max(4, Math.round((b.val / maxVal) * 100));
          return (
            <div key={b.label}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBlockEnd: 5, fontSize: '0.84rem' }}>
                <span style={{ fontWeight: 600 }}>{b.label}</span>
                <span className="tabular" style={{ fontWeight: 700 }}>{formatINR(b.val)}</span>
              </div>
              <div className="bar-meter" style={{ blockSize: 12 }}>
                <span style={{ inlineSize: `${pct}%`, background: b.color }} />
              </div>
            </div>
          );
        })}
      </div>
      <figcaption className="field-hint" style={{ marginBlockStart: 12 }}>
        Net Profit: <strong className="tabular">{formatINR(revenue - expenses)}</strong> (Revenue − Expenses)
      </figcaption>
    </figure>
  );
}

export function PeakHoursChart({ attendance = [] }) {
  const buckets = [
    { label: '6 AM', hours: [5, 6] },
    { label: '7 AM', hours: [7] },
    { label: '8 AM', hours: [8, 9] },
    { label: '11 AM', hours: [10, 11, 12, 13, 14] },
    { label: '5 PM', hours: [15, 16, 17] },
    { label: '6 PM', hours: [18] },
    { label: '7 PM', hours: [19] },
    { label: '8 PM', hours: [20, 21, 22] }
  ];

  const counts = buckets.map((b) => ({
    label: b.label,
    count: attendance.filter((a) => b.hours.includes(Number(a.hour)) && a.gateResult === 'allowed').length
  }));
  const maxCount = Math.max(...counts.map((c) => c.count), 1);

  return (
    <figure style={{ margin: 0 }}>
      <div
        role="img"
        aria-label="Peak hour gym attendance distribution"
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${counts.length}, minmax(0, 1fr))`,
          alignItems: 'end',
          gap: 8,
          blockSize: 148,
          paddingBlockStart: 16
        }}
      >
        {counts.map((c) => {
          const hPct = Math.max(c.count ? 18 : 6, Math.round((c.count / maxCount) * 100));
          return (
            <div key={c.label} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5, blockSize: '100%', justifyContent: 'flex-end' }}>
              <span className="tabular" style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--ink-muted)' }}>
                {c.count}
              </span>
              <div
                style={{
                  inlineSize: '100%',
                  maxInlineSize: 34,
                  blockSize: `${hPct}%`,
                  borderRadius: '6px 6px 2px 2px',
                  background: c.count === maxCount && c.count > 0 ? 'var(--brand-solid)' : 'var(--surface-3)'
                }}
              />
              <span style={{ fontSize: '0.7rem', color: 'var(--ink-muted)', whiteSpace: 'nowrap' }}>{c.label}</span>
            </div>
          );
        })}
      </div>
      <figcaption className="field-hint" style={{ marginBlockStart: 8 }}>
        Orange bar sabse busy slot (peak hour) dikhata hai.
      </figcaption>
    </figure>
  );
}

export function WeightTrendSvg({ logs = [] }) {
  if (logs.length < 2) {
    return <p className="field-hint">Chart dekhne ke liye kam se kam 2 progress entries add karein.</p>;
  }
  const sorted = [...logs].sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const vals = sorted.map((l) => Number(l.weightKg));
  const min = Math.min(...vals) - 1;
  const max = Math.max(...vals) + 1;
  const w = 360;
  const h = 110;
  const pad = 16;

  const pts = sorted.map((l, i) => {
    const x = pad + (i / (sorted.length - 1)) * (w - pad * 2);
    const y = h - pad - ((Number(l.weightKg) - min) / Math.max(max - min, 1)) * (h - pad * 2);
    return { x, y, label: l.date, val: l.weightKg };
  });

  const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');

  return (
    <svg viewBox={`0 0 ${w} ${h}`} style={{ inlineSize: '100%', maxBlockSize: 130 }} role="img" aria-label="Member weight trend line chart">
      <line x1={pad} y1={h - pad} x2={w - pad} y2={h - pad} stroke="var(--border-strong)" strokeWidth="1" />
      <path d={d} fill="none" stroke="var(--brand-solid)" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
      {pts.map((p, i) => (
        <g key={`${p.label}-${i}`}>
          <circle cx={p.x} cy={p.y} r="4.5" fill="var(--brand-solid)" />
          <text x={p.x} y={Math.max(12, p.y - 8)} textAnchor="middle" fill="var(--ink)" fontSize="10" fontWeight="700">
            {p.val}kg
          </text>
        </g>
      ))}
    </svg>
  );
}
