import { useEffect, useRef, useState } from 'react';
import { useSocket } from '../context/SocketContext';
import { useToast } from '../context/ToastContext';

export default function Chat({ roomId, messages, meId }) {
  const { emit } = useSocket();
  const toast = useToast();
  const [text, setText] = useState('');
  const endRef = useRef(null);

  // Braces matter: newer browsers return a Promise from scrollIntoView, and React treats any return value as cleanup
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [messages.length]);

  async function send(e) {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    setText('');
    try {
      await emit('room:chat', { roomId, text: t });
    } catch (err) {
      toast.error(err.message);
      setText(t);
    }
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex-1 space-y-1.5 overflow-y-auto p-3 text-sm">
        {messages.length === 0 && <p className="text-zinc-500">No messages yet. Say hi to your opponent.</p>}
        {messages.map((m, i) => (
          <div key={i}>
            <span className={m.userId === meId ? 'text-emerald-400' : 'text-sky-400'}>{m.from}</span>
            <span className="text-zinc-500">: </span>
            <span className="break-words text-zinc-200">{m.text}</span>
          </div>
        ))}
        <div ref={endRef} />
      </div>
      <form onSubmit={send} className="flex gap-2 border-t border-zinc-800 p-2">
        <input className="input py-1.5" value={text} onChange={(e) => setText(e.target.value)} maxLength={500} placeholder="Message…" />
        <button className="btn-secondary py-1.5">Send</button>
      </form>
    </div>
  );
}
