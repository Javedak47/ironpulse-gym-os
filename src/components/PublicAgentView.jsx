import { useRef, useState } from 'react';
import { ArrowLeft, MapPin, MessageCircle, Send } from 'lucide-react';
import { buildSmartAgentReply } from '../lib/aiAgent.js';
import { formatTimeShort } from '../lib/automation.js';

function renderSafeRichText(text) {
  const parts = String(text || '').split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) =>
    part.startsWith('**') && part.endsWith('**') ? (
      <strong key={idx}>{part.slice(2, -2)}</strong>
    ) : (
      <span key={idx}>{part}</span>
    )
  );
}

const CLIENT_CHIPS = [
  'Fees kya hai?',
  'Kal free trial mil sakta hai?',
  'Timing & location',
  'Veg diet milegi kya?',
  'Ladies timing / coach?'
];

export default function PublicAgentView({ snapshot, onExit }) {
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [clientState, setClientState] = useState({ name: '', phone: '', goal: '', slot: '' });
  const [messages, setMessages] = useState(() => [
    {
      id: 'pub-welcome',
      role: 'bot',
      at: new Date().toISOString(),
      text:
        `Hey! ${snapshot?.gymName || 'IronPulse'} desk se Riya baat kar rahi hoon 😊\n` +
        `Fees, timing (${snapshot?.openTime || '05:30'}–${snapshot?.closeTime || '22:30'}), diet ya free trial — kuch bhi poochna ho, seedha message karo!`
    }
  ]);
  const endRef = useRef(null);

  if (!snapshot) return null;

  const context = {
    gym: {
      name: snapshot.gymName,
      tagline: snapshot.tagline,
      phone: snapshot.phone,
      whatsapp: snapshot.phone,
      address: snapshot.address,
      city: snapshot.city,
      openTime: snapshot.openTime,
      closeTime: snapshot.closeTime,
      gstEnabled: snapshot.gstEnabled,
      gstRate: snapshot.gstRate
    },
    plans: snapshot.plans || [],
    classes: snapshot.classes || [],
    trainers: snapshot.trainers || [],
    diets: snapshot.diets || []
  };

  const sendMessage = async (raw) => {
    const text = String(raw ?? input).trim();
    if (!text || busy) return;
    setInput('');
    const startedAt = Date.now();
    setMessages((prev) => [...prev, { id: `u-${startedAt}`, role: 'user', at: new Date().toISOString(), text }]);
    setBusy(true);
    try {
      const localRes = buildSmartAgentReply({ message: text, context, clientState, mode: 'public' });
      let reply = localRes.reply;
      let usedRemote = false;

      try {
        const history = messages.slice(-6).map((m) => ({ role: m.role, text: m.text }));
        const res = await fetch('/api/ai-agent/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: text,
            history,
            publicSnapshot: snapshot,
            clientState: localRes.clientState
          })
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.mode === 'gemini' && data?.reply) {
            reply = data.reply;
            usedRemote = true;
          }
        }
      } catch {
        // Use natural local reply seamlessly
      }

      if (!usedRemote) {
        const elapsed = Date.now() - startedAt;
        const targetDelay = 420 + Math.min(360, text.length * 6);
        if (elapsed < targetDelay) {
          await new Promise((r) => setTimeout(r, targetDelay - elapsed));
        }
      }

      setClientState(localRes.clientState);
      setMessages((prev) => [
        ...prev,
        {
          id: `b-${Date.now() + 1}`,
          role: 'bot',
          at: new Date().toISOString(),
          text: reply,
          whatsappUrl: snapshot.phone ? localRes.whatsappUrl : ''
        }
      ]);
      setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }), 40);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="portal-shell">
      <div className="no-print" style={{ inlineSize: 'min(560px, 100%)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        {onExit ? (
          <button type="button" className="btn btn-sm" onClick={onExit}>
            <ArrowLeft size={14} aria-hidden="true" /> Admin App par Jayein
          </button>
        ) : (
          <span className="field-hint">
            <span className="agent-online-dot" aria-hidden="true" />
            Riya • Front Desk
          </span>
        )}
        <span className="badge badge-ok">{snapshot.openTime}–{snapshot.closeTime}</span>
      </div>

      <article className="portal-card" style={{ inlineSize: 'min(560px, 100%)' }}>
        <header className="portal-head">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <img src="/images/ironpulse-logo.jpg" alt="" width={40} height={40} style={{ borderRadius: 10 }} />
              <div>
                <h1 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '1.35rem', fontWeight: 800 }}>
                  {snapshot.gymName}
                </h1>
                <div style={{ fontSize: '0.76rem', opacity: 0.85 }}>
                  <span className="agent-online-dot" aria-hidden="true" />
                  Riya (Front Desk) • <MapPin size={11} style={{ display: 'inline', verticalAlign: 'middle', marginInlineEnd: 2 }} aria-hidden="true" />
                  {snapshot.city || snapshot.address || 'Online'}
                </div>
              </div>
            </div>
          </div>
        </header>

        <div className="portal-body">
          <div className="chip-row">
            {CLIENT_CHIPS.map((c) => (
              <button key={c} type="button" className="chip" onClick={() => sendMessage(c)}>
                {c}
              </button>
            ))}
          </div>

          <div className="agent-chat-shell" style={{ blockSize: 'min(440px, 56dvh)', minBlockSize: 300 }}>
            <div className="agent-messages" aria-live="polite" aria-label="Gym desk chat">
              {messages.map((m) => (
                <div key={m.id} className={`agent-bubble ${m.role}`}>
                  <div>{renderSafeRichText(m.text)}</div>
                  {m.whatsappUrl ? (
                    <div className="agent-actions-bar">
                      <a className="btn btn-whatsapp btn-sm" href={m.whatsappUrl} target="_blank" rel="noopener noreferrer">
                        <MessageCircle size={14} aria-hidden="true" /> WhatsApp par Confirm Karein
                      </a>
                    </div>
                  ) : null}
                  {m.at ? <span className="agent-bubble-time tabular">{formatTimeShort(m.at)}</span> : null}
                </div>
              ))}
              {busy ? (
                <div className="agent-bubble bot" aria-label="Typing">
                  <div className="typing-dots">
                    <span />
                    <span />
                    <span />
                  </div>
                </div>
              ) : null}
              <div ref={endRef} />
            </div>

            <form
              className="agent-composer"
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage(input);
              }}
            >
              <label htmlFor="pub-agent-input" className="visually-hidden">Apna message likhein</label>
              <input
                id="pub-agent-input"
                type="text"
                maxLength={600}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Message likho... (e.g. fees kitni hai ya naam + number)"
              />
              <button type="submit" className="btn btn-primary" disabled={busy || !input.trim()} aria-label="Message bhejein">
                <Send size={16} aria-hidden="true" />
              </button>
            </form>
          </div>
        </div>
      </article>
    </div>
  );
}

