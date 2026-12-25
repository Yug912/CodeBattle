import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { Bot, Send } from 'lucide-react';

export const ASSISTANT_WARNING = 'This assistant is here to help and can make mistakes. Please check every problem before your contest starts.';

/**
 * Chat beside the contest's problem list. Each message becomes one action that the server runs (replace a problem,
 * new story, bring one back, what's left). Replies, counts and every "No" come from the server.
 * Previews offer [Use this] [Try another] [Keep the old one]; the old problem stays until "Use this".
 */
export default function ContestAssistant({ session, onSession, problems, onUse, onUpdated, locked }) {
  const toast = useToast();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [acting, setActing] = useState(null);
  const end = useRef(null);
  const running = session.build?.status === 'running';
  const working = session.pool.find((it) => it.state === 'building' || it.step === 'restyling');
  const left = session.left ?? {};

  useEffect(() => {
    end.current?.scrollIntoView?.({ block: 'nearest' });
  }, [session.chat.length]);

  async function send(e) {
    e.preventDefault();
    const message = text.trim();
    if (!message) return;
    setSending(true);
    try {
      const out = await api.remixChat(session.id, message, problems.map((p) => p.slug));
      setText('');
      onSession(out.session);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSending(false);
    }
  }

  async function act(kind, index) {
    setActing(`${kind}:${index}`);
    try {
      if (kind === 'use') {
        const out = await api.remixUse(session.id, index);
        if (out.add) onUse({ add: out.add, remove: out.remove });
        if (out.updated) onUpdated?.(out.updated);
        onSession(out.session);
      } else if (kind === 'keep') {
        onSession((await api.remixKeepOld(session.id, index)).session);
      } else {
        onSession((await api.remixTryAnother(session.id, index)).session);
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setActing(null);
    }
  }

  // a preview's buttons only while it's still waiting for the host
  const pending = (i) => {
    const it = session.pool[i];
    return !!it && (it.state === 'offered' || !!it.restyle?.title);
  };

  return (
    <aside className="flex flex-col rounded-lg border border-violet-500/30 bg-violet-500/5" data-testid="contest-assistant">
      <div className="flex items-center gap-2 border-b border-zinc-800 px-3 py-2 text-sm font-medium">
        <Bot size={16} className="text-violet-300" /> Contest Assistant
        <span className="ml-auto text-xs font-normal text-zinc-500" data-testid="assistant-left">
          Left: {left.easy?.ready ?? 0} easy · {left.medium?.ready ?? 0} medium · {left.hard?.ready ?? 0} hard
        </span>
      </div>
      <ol className="max-h-80 min-h-[120px] flex-1 space-y-2 overflow-y-auto p-3 text-sm" aria-live="polite">
        {session.chat.length === 0 && (
          <li className="text-xs text-zinc-500">Try “Replace P2 with a harder problem”, “Give P1 a new story”, or “What’s left?”.</li>
        )}
        {session.chat.map((m, k) => {
          const it = m.item != null ? session.pool[m.item] : null;
          return (
            <li key={k} className={m.role === 'host' ? 'ml-8 rounded-lg bg-zinc-800 px-3 py-2' : `mr-4 rounded-lg px-3 py-2 ${m.kind === 'no' || m.kind === 'error' ? 'border border-amber-500/30 bg-amber-500/5 text-amber-100' : 'bg-zinc-900'}`}>
              <p className="whitespace-pre-wrap">{m.text}</p>
              {m.kind === 'preview' && it?.problemSlug && pending(m.item) && (
                <div className="mt-2 flex flex-wrap gap-2 text-xs">
                  <Link to={`/challenges/${it.problemSlug}/edit`} target="_blank" className="self-center text-sky-300 underline">Open ↗</Link>
                  <button type="button" className="btn-primary py-1 text-xs" disabled={!!acting || locked} onClick={() => act('use', m.item)}>Use this</button>
                  <button type="button" className="btn-secondary py-1 text-xs" disabled={!!acting || running || locked} onClick={() => act('another', m.item)}>Try another</button>
                  <button type="button" className="btn py-1 text-xs text-zinc-400" disabled={!!acting} onClick={() => act('keep', m.item)}>Keep the old one</button>
                </div>
              )}
            </li>
          );
        })}
        {running && working && (
          <li className="mr-4 flex items-center gap-2 text-xs text-violet-200" role="status">
            <span className="h-2 w-2 animate-pulse rounded-full bg-violet-400" /> Working: {working.step ?? 'starting'}…
          </li>
        )}
        <li ref={end} />
      </ol>
      <form onSubmit={send} className="flex gap-2 border-t border-zinc-800 p-2">
        <input
          className="input flex-1 py-1.5 text-sm"
          placeholder={locked ? 'The contest has started: problems are locked' : 'Ask about this contest’s problems…'}
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={1000}
          disabled={sending || locked}
          aria-label="Message to the Contest Assistant"
        />
        <button className="btn-primary px-3 py-1.5" disabled={sending || locked || !text.trim()} aria-label="Send">
          <Send size={14} />
        </button>
      </form>
      <p className="border-t border-zinc-800 px-3 py-2 text-xs text-amber-200/80" data-testid="assistant-warning">{ASSISTANT_WARNING}</p>
    </aside>
  );
}
