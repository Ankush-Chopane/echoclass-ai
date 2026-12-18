import React, { useState, useRef, useEffect, useCallback } from 'react';
import Gestures from '@echoclass/shared/gestures';
import { SUPPORTED_GESTURES } from '@echoclass/shared/constants';
import { useHandTracker } from '../../hooks/useHandTracker';
import { Button } from '../common/Button';

const BY_ID = Object.fromEntries(SUPPORTED_GESTURES.map((g) => [g.id, g]));
const FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky'];
const AUTO_SEND_MS = 2800;

const STATUS_TEXT = { off: 'Off', starting: 'Starting…', 'loading-model': 'Loading model…', running: 'Active', error: 'Unavailable' };
const PERMISSION_TEXT = { granted: 'Allowed', denied: 'Blocked', prompt: 'Ask on start', unknown: 'Asked on use' };

/**
 * Student input: REAL camera gestures (MediaPipe) when the camera and model are working, plus quick phrases and typing, which always work.
 * A message is labelled "sign" only when every word in it came from a camera-recognised pose.
 */
export function SignInputPanel({ onSend, onRequest, sendRaw, disabled = false, compact = false }) {
  const [buffer, setBuffer] = useState([]);              // [{ text, via: 'gesture' | 'phrase' | 'typed' }]
  const [auto, setAuto] = useState(true);
  const [typed, setTyped] = useState('');
  const bufRef = useRef(buffer); bufRef.current = buffer;
  const timer = useRef(null);
  const sendRawRef = useRef(sendRaw); sendRawRef.current = sendRaw;
  const shareCanvasRef = useRef(null);

  const flush = useCallback(() => {
    clearTimeout(timer.current);
    const items = bufRef.current;
    if (!items.length) return;
    const text = items.map((b) => b.text).join('. ').replace(/\.*$/, '.');
    const source = items.every((b) => b.via === 'gesture') ? 'sign' : 'student';
    setBuffer([]);
    onSend(text, source);
  }, [onSend]);

  const add = useCallback((text, via, request) => {
    setBuffer((b) => [...b, { text, via }]);
    if (request) onRequest?.(request);
  }, [onRequest]);

  useEffect(() => {
    clearTimeout(timer.current);
    if (auto && buffer.length) timer.current = setTimeout(flush, AUTO_SEND_MS);
    return () => clearTimeout(timer.current);
  }, [buffer, auto, flush]);

  const onGesture = useCallback((id) => { const g = BY_ID[id]; if (g) add(g.phrase, 'gesture', g.request); }, [add]);
  const t = useHandTracker({ onGesture });

  // Relay compact camera frames to the teacher while the student's camera is active.
  useEffect(() => {
    if (!t.running || !sendRawRef.current) return undefined;
    if (!shareCanvasRef.current) {
      const c = document.createElement('canvas');
      c.width = 320;
      c.height = 180;
      shareCanvasRef.current = c;
    }
    const canvas = shareCanvasRef.current;
    const ctx = canvas.getContext('2d');
    sendRawRef.current({ type: 'student_video_state', active: true });
    const id = setInterval(() => {
      const video = t.videoRef.current;
      if (!video || video.readyState < 2) return;
      try {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const data = canvas.toDataURL('image/jpeg', 0.45);
        if (data.length <= 58000) sendRawRef.current?.({ type: 'student_video_frame', data });
      } catch { /* skip frame */ }
    }, 180);
    return () => {
      clearInterval(id);
      sendRawRef.current?.({ type: 'student_video_state', active: false });
    };
  }, [t.running, t.videoRef]);

  const ev = t.evaluation;
  const current = ev?.gesture ? BY_ID[ev.gesture] : null;
  let handText = 'No hand', signText = 'Turn on camera to sign';
  if (t.running) {
    if (!t.hand) { handText = 'No hand in view'; signText = 'Show your hand to the camera'; }
    else {
      handText = 'Hand detected';
      const confText = ev.model === 'mlp' && typeof ev.confidence === 'number'
        ? `${Math.round(ev.confidence * 100)}%`
        : (ev.clarity >= 0.5 ? 'clear' : 'fair');
      signText = ev.status === 'recognised' ? `${current.label} (${confText}) — hold still`
        : ev.status === 'borderline' ? `Almost ${current.label} (${confText}) — adjust hand`
        : ev.status === 'too_small' ? 'Move hand closer'
        : 'Pose not in supported list';
    }
  }

  const sendTyped = (e) => { e.preventDefault(); const v = typed.trim(); if (!v) return; setTyped(''); onSend(v, 'student'); };

  return (
    <section className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 flex flex-col gap-3.5 shadow-lg shadow-black/20" aria-labelledby="sign-h">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h3 id="sign-h" className="text-xs font-bold uppercase tracking-wider text-slate-200 flex items-center gap-1.5">
            <span aria-hidden="true">🤟</span> Respond with Sign or Text
          </h3>
          <p className="text-[11px] text-slate-400 mt-0.5">Camera sign recognition runs in your browser. Your teacher sees your tile while camera is on.</p>
        </div>
        <Button variant={t.running ? 'danger' : 'primary'} size="sm" className="shrink-0" onClick={t.running ? t.stop : t.start} disabled={disabled || t.status === 'starting' || t.status === 'loading-model'}>
          {t.running ? '■ Stop camera' : t.status === 'starting' || t.status === 'loading-model' ? 'Starting…' : '📷 Turn on camera'}
        </Button>
      </div>

      {t.error && <div role="alert" className="text-xs rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-300 p-3">{t.error.message}</div>}

      <div className={`relative rounded-xl overflow-hidden border border-slate-700 bg-black aspect-video ${t.status === 'off' || t.status === 'error' ? 'hidden' : ''}`}>
        <video ref={t.videoRef} playsInline muted className="absolute inset-0 w-full h-full object-cover -scale-x-100" aria-label="Your camera preview" />
        <canvas ref={t.canvasRef} className="absolute inset-0 w-full h-full -scale-x-100 pointer-events-none" aria-hidden="true" />
        {t.progress > 0 && t.progress < 1 && <div className="absolute bottom-0 left-0 h-1.5 bg-emerald-400 transition-all" style={{ width: `${Math.round(t.progress * 100)}%` }} />}
      </div>

      {/* Compact status pills */}
      <div className="flex flex-wrap gap-1.5 text-[11px]" aria-label="Camera status">
        <span className="px-2 py-0.5 rounded-full bg-slate-950 border border-slate-800 text-slate-300">
          Cam: <b className={t.running ? 'text-emerald-400' : 'text-slate-200'}>{STATUS_TEXT[t.status]}</b>
        </span>
        <span className="px-2 py-0.5 rounded-full bg-slate-950 border border-slate-800 text-slate-300">
          Perm: <b>{PERMISSION_TEXT[t.permission] || t.permission}</b>
        </span>
        <span className="px-2 py-0.5 rounded-full bg-slate-950 border border-slate-800 text-slate-300">
          Model: <b>{t.running ? `Ready (${t.modelSource})` : t.status === 'error' && t.error?.code === 'model' ? 'Failed' : 'Standby'}</b>
        </span>
      </div>

      {t.running && (
        <div className="p-2.5 rounded-xl bg-slate-950/80 border border-slate-800 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className={t.hand ? 'text-emerald-300 font-semibold' : 'text-slate-400'}>{handText}</span>
            <div className="flex gap-1" aria-label="Fingers detected as extended">
              {FINGERS.map((f) => (
                <span key={f} title={f} className={`w-5 h-5 rounded flex items-center justify-center text-[10px] font-bold border ${t.fingers[f] ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300' : 'border-slate-700 text-slate-500'}`}>
                  {f[0].toUpperCase()}
                </span>
              ))}
            </div>
          </div>
          <p aria-live="polite" className="text-xs font-semibold text-white">{signText}</p>
        </div>
      )}

      {/* Message composer buffer */}
      <div aria-live="polite" className="rounded-xl bg-slate-950 border border-slate-800 p-2.5 min-h-[2.75rem] flex flex-wrap gap-1.5 items-center">
        {buffer.length === 0 && <span className="text-[11px] text-slate-400">Signs, quick phrases, and words collect here before sending…</span>}
        {buffer.map((b, i) => (
          <span key={i} className="inline-flex items-center gap-1 text-xs px-2.5 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-slate-100">
            {b.via === 'gesture' ? '🤟 ' : ''}{b.text}
            <button type="button" aria-label={`Remove ${b.text}`} className="text-slate-400 hover:text-white ml-0.5" onClick={() => setBuffer((x) => x.filter((_, j) => j !== i))}>✕</button>
          </span>
        ))}
      </div>
      <div className="flex items-center gap-2 flex-wrap">
        <Button size="sm" onClick={flush} disabled={disabled || !buffer.length}>Send now</Button>
        <Button size="sm" variant="ghost" onClick={() => setBuffer([])} disabled={!buffer.length}>Clear</Button>
        <label className="text-[11px] text-slate-300 flex items-center gap-1.5 ml-auto cursor-pointer">
          <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} className="accent-emerald-500" /> Auto-send (3s)
        </label>
      </div>

      <form onSubmit={sendTyped} className="flex gap-2">
        <label htmlFor="typed-msg" className="sr-only">Type a message to the class</label>
        <input id="typed-msg" value={typed} onChange={(e) => setTyped(e.target.value)} maxLength={300} disabled={disabled} placeholder="Type a message to the class…" className="flex-1 bg-slate-950 border border-slate-700/80 rounded-xl px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/70" />
        <Button type="submit" size="sm" disabled={disabled || !typed.trim()}>Send</Button>
      </form>

      {!compact && (
        <details className="text-xs rounded-xl bg-slate-950/60 border border-slate-800/80 p-3">
          <summary className="cursor-pointer text-slate-200 font-semibold select-none">Quick phrases &amp; sign dictionary</summary>
          <p className="text-[11px] text-slate-400 mt-1.5 mb-2.5">Tap a shortcut below or show its hand pose to the camera.</p>
          <div className="grid grid-cols-2 gap-2">
            {SUPPORTED_GESTURES.map((g) => (
              <button key={g.id} type="button" disabled={disabled} onClick={() => add(g.phrase, 'phrase', g.request)} className="p-2 rounded-xl bg-slate-900 border border-slate-800 hover:border-emerald-500/50 hover:bg-slate-800/70 text-left flex items-center gap-2 transition-colors">
                <span aria-hidden="true" className="text-base">{g.icon}</span>
                <span className="min-w-0">
                  <span className="block text-xs font-semibold text-slate-100 truncate">{g.phrase}</span>
                  <span className="block text-[10px] text-slate-400 truncate">Pose: {g.label}</span>
                </span>
              </button>
            ))}
          </div>
          <p className="text-[11px] text-slate-400 mt-2.5">{Gestures.CONTEXT}</p>
        </details>
      )}
    </section>
  );
}
