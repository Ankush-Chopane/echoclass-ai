import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { api } from '../services/api';
import { Button } from '../components/common/Button';
import { Input } from '../components/common/Input';
import { Modal } from '../components/common/Modal';
import { StatusBadge, LoadingIndicator, EmptyState } from '../components/common/StatusBadge';
import { SignGuideModal } from '../components/common/SignGuideModal';
import { createClassroomSchema, joinClassroomSchema } from '../schemas/classroom.schema';
import { SUPPORTED_LANGUAGES } from '@echoclass/shared/constants';

export function DashboardPage() {
  const { user, isTeacher } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [network, setNetwork] = useState(null);
  const [modal, setModal] = useState(null);            // 'create' | 'join' | null
  const [form, setForm] = useState({ name: '', subject: '', language: 'en-IN', code: '' });
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [copiedKey, setCopiedKey] = useState('');
  const [guideOpen, setGuideOpen] = useState(false);
  const [guideFirstTime, setGuideFirstTime] = useState(false);

  // Show the supported hand-sign guide automatically once for first-time students.
  useEffect(() => {
    if (isTeacher || !user?.id) return;
    const key = `echoclass_seen_sign_guide_${user.id}`;
    try {
      if (!localStorage.getItem(key)) {
        setGuideFirstTime(true);
        setGuideOpen(true);
      }
    } catch { /* ignore storage errors */ }
  }, [isTeacher, user?.id]);

  const closeGuide = () => {
    setGuideOpen(false);
    if (!isTeacher && user?.id) {
      try { localStorage.setItem(`echoclass_seen_sign_guide_${user.id}`, '1'); } catch { /* ignore */ }
    }
    setGuideFirstTime(false);
  };

  const load = useCallback(async () => {
    try { setData(await api.getDashboard()); setError(''); }
    catch (e) { setError(e.message); }
  }, []);
  useEffect(() => {
    load();
    const id = setInterval(() => { if (!document.hidden) load(); }, 5000);
    return () => clearInterval(id);
  }, [load]);
  useEffect(() => { if (isTeacher) api.getNetwork().then(setNetwork).catch(() => {}); }, [isTeacher]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const open = (m) => { setForm({ name: '', subject: '', language: 'en-IN', code: '' }); setFormError(''); setModal(m); };
  const copyText = (key, value) => {
    navigator.clipboard?.writeText(value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((k) => (k === key ? '' : k)), 1800);
  };

  async function submit(e) {
    e.preventDefault();
    const schema = modal === 'create' ? createClassroomSchema : joinClassroomSchema;
    const parsed = schema.safeParse(modal === 'create' ? { name: form.name, subject: form.subject } : { code: form.code });
    if (!parsed.success) { setFormError(parsed.error.issues[0].message); return; }
    setBusy(true); setFormError('');
    try {
      if (modal === 'create') await api.createClassroom({ name: parsed.data.name, subject: parsed.data.subject || '', language: form.language });
      else await api.joinClassroom(parsed.data.code);
      setModal(null); await load();
    } catch (err) { setFormError(err.message); } finally { setBusy(false); }
  }

  const classrooms = data?.classrooms || [];
  const host = typeof window !== 'undefined' ? window.location.hostname : '';
  const isLocalHost = host === 'localhost' || host === '127.0.0.1' || /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host);
  const lanUrl = !network?.isCloud && isLocalHost && network?.localIps?.[0]
    ? `${network.https ? 'https' : 'http'}://${network.localIps[0]}:${network.https ? network.httpsPort : network.port}`
    : null;
  const shareUrl = !isLocalHost && typeof window !== 'undefined' ? window.location.origin : (network?.publicUrl || lanUrl);

  return (
    <div className="flex flex-col gap-6 sm:gap-7">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-5 sm:p-6 rounded-2xl bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950/50 border border-slate-800 shadow-xl shadow-black/20">
        <div>
          <div className="flex items-center gap-2.5 mb-1.5 flex-wrap">
            <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">Welcome, {user.name}</h1>
            <StatusBadge status={user.role} label={user.role} />
          </div>
          <p className="text-sm text-slate-300 max-w-2xl">
            {isTeacher
              ? 'Create classrooms, stream live video with real-time subtitles, and save searchable transcripts.'
              : 'Join a class with your teacher’s 6-character code, follow live captions, and respond with sign gestures or text.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!isTeacher && (
            <Button variant="secondary" size="lg" onClick={() => { setGuideFirstTime(false); setGuideOpen(true); }} className="font-semibold">
              🤟 Sign Guide
            </Button>
          )}
          <Button onClick={() => open(isTeacher ? 'create' : 'join')} size="lg" className="font-bold">
            {isTeacher ? '+ Create classroom' : '+ Join with code'}
          </Button>
        </div>
      </header>

      {isTeacher && data?.totals && (
        <dl className="grid grid-cols-3 gap-3 sm:gap-4">
          {[
            ['🏫', 'Classrooms', data.totals.classrooms],
            ['🧑‍🎓', 'Students', data.totals.students],
            ['📝', 'Lectures saved', data.totals.lectures]
          ].map(([icon, l, n]) => (
            <div key={l} className="p-4 sm:p-5 rounded-2xl bg-slate-900/80 border border-slate-800 flex items-center gap-3 sm:gap-4">
              <span className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-lg shrink-0" aria-hidden="true">
                {icon}
              </span>
              <div className="min-w-0">
                <dd className="text-xl sm:text-2xl font-black text-white leading-none">{n}</dd>
                <dt className="text-xs text-slate-400 mt-1 truncate">{l}</dt>
              </div>
            </div>
          ))}
        </dl>
      )}

      {isTeacher && shareUrl && (
        <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800 text-xs text-slate-300 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span aria-hidden="true">{lanUrl ? '📶' : '🌐'}</span>
            <strong>{lanUrl ? 'Students on the same Wi-Fi can open:' : 'Students on any Wi-Fi or network can open:'}</strong>
            <code className="text-emerald-300 font-mono bg-slate-950 px-2.5 py-1 rounded-lg border border-slate-800 break-all">{shareUrl}</code>
          </div>
          <div className="flex items-center gap-2">
            {network?.speechEngine?.ready && <span className="text-emerald-400 font-medium">● Offline speech ready</span>}
            <Button size="sm" variant="secondary" onClick={() => copyText('share', shareUrl)}>
              {copiedKey === 'share' ? 'Copied ✓' : 'Copy link'}
            </Button>
          </div>
        </div>
      )}

      {data?.live?.length > 0 && (
        <section aria-label="Live now" className="flex flex-col gap-2.5">
          {data.live.map((l) => (
            <div key={l.session_id} role="status" className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-emerald-950/60 to-slate-900 border border-emerald-500/40 flex flex-wrap items-center justify-between gap-3 shadow-lg shadow-emerald-950/20">
              <div className="flex items-center gap-3">
                <StatusBadge status="live" label="LIVE NOW" />
                <div>
                  <strong className="text-white text-sm sm:text-base">{l.name}</strong>
                  <p className="text-xs text-emerald-200/80">Live lecture in progress — tap Enter to join</p>
                </div>
              </div>
              <Link to={`/classrooms/${l.classroom_id}/live`}><Button size="md" className="font-bold">Enter live class →</Button></Link>
            </div>
          ))}
        </section>
      )}

      {error ? (
        <div role="alert" className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm flex items-center justify-between">
          <span>{error}</span>
          <Button size="sm" variant="secondary" onClick={load}>Retry</Button>
        </div>
      ) : !data ? <LoadingIndicator text="Loading your classrooms…" />
        : classrooms.length === 0 ? (
          <EmptyState
            title={isTeacher ? 'No classrooms yet' : 'You have not joined a classroom'}
            description={isTeacher ? 'Create your first classroom, then share its 6-character join code with students.' : 'Ask your teacher for the 6-character join code.'}
            action={<Button onClick={() => open(isTeacher ? 'create' : 'join')}>{isTeacher ? '+ Create classroom' : '+ Join classroom'}</Button>}
          />
        ) : (
          <section aria-label="Your classrooms" className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">Your Classrooms ({classrooms.length})</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
              {classrooms.map((c) => (
                <article key={c.id} className="group flex flex-col justify-between bg-slate-900/90 hover:bg-slate-900 border border-slate-800 hover:border-slate-700 rounded-2xl p-5 sm:p-6 transition-all shadow-lg shadow-black/20">
                  <div>
                    <div className="flex items-start justify-between gap-3 mb-2">
                      <div className="min-w-0">
                        <h3 className="text-lg font-bold text-white truncate">{c.name}</h3>
                        {c.subject && <span className="inline-block mt-1 text-[11px] font-medium px-2 py-0.5 rounded-md bg-slate-800 text-slate-300">{c.subject}</span>}
                      </div>
                      {c.live && <StatusBadge status="live" label="LIVE" />}
                    </div>
                    <p className="text-xs text-slate-400 mt-3 mb-4">
                      {isTeacher ? `${c.students} student${c.students === 1 ? '' : 's'}` : `Teacher: ${c.teacher_name}`} · {c.lectures} lecture{c.lectures === 1 ? '' : 's'} saved
                    </p>
                    {isTeacher && (
                      <div className="inline-flex items-center gap-2 bg-slate-950 border border-slate-800 px-2.5 py-1.5 rounded-xl text-xs">
                        <span className="text-slate-400">Code:</span>
                        <code className="font-mono text-emerald-300 font-bold tracking-wider">{c.code}</code>
                        <button
                          type="button"
                          onClick={() => copyText(`cls-${c.id}`, c.code)}
                          className="text-[11px] font-semibold text-slate-300 hover:text-white px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700"
                        >
                          {copiedKey === `cls-${c.id}` ? 'Copied ✓' : 'Copy'}
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="flex gap-2 pt-4 mt-5 border-t border-slate-800/80">
                    <Link to={`/classrooms/${c.id}`} className="flex-1"><Button variant="secondary" size="sm" className="w-full">Open</Button></Link>
                    {c.live && <Link to={`/classrooms/${c.id}/live`} className="flex-1"><Button size="sm" className="w-full font-bold">Enter live 🎙️</Button></Link>}
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

      {data?.recent?.length > 0 && (
        <section aria-labelledby="recent-h" className="flex flex-col gap-3">
          <h2 id="recent-h" className="text-xs font-bold uppercase tracking-wider text-slate-400">Recent lectures</h2>
          <ul className="divide-y divide-slate-800/80 rounded-2xl border border-slate-800 bg-slate-900/80 overflow-hidden">
            {data.recent.map((r) => (
              <li key={r.id} className="p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3 text-sm hover:bg-slate-800/30 transition-colors">
                <div className="min-w-0">
                  <Link to={`/transcripts/${r.id}`} className="font-semibold text-emerald-300 hover:underline">{r.title}</Link>
                  <p className="text-xs text-slate-400 mt-0.5">{r.classroom_name} · {new Date(r.started_at).toLocaleDateString()} · {r.captions} captions</p>
                </div>
                <div className="flex items-center gap-2">
                  {r.has_ai ? <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-purple-500/15 text-purple-300 border border-purple-500/30">✦ AI notes</span> : null}
                  <Link to={`/transcripts/${r.id}`}><Button variant="ghost" size="sm">View →</Button></Link>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Modal isOpen={modal === 'create'} onClose={() => setModal(null)} title="Create a classroom">
        <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
          <Input label="Classroom name" name="name" value={form.name} onChange={set('name')} placeholder="e.g. Class 9-B Biology" maxLength={80} autoFocus />
          <Input label="Subject (optional)" name="subject" value={form.subject} onChange={set('subject')} placeholder="e.g. Science" maxLength={80} />
          <div>
            <label htmlFor="c-lang" className="text-xs font-semibold uppercase tracking-wider text-slate-300 block mb-1.5">Teaching language</label>
            <select id="c-lang" value={form.language} onChange={set('language')} className="w-full bg-slate-950 border border-slate-700 rounded-xl p-2.5 text-sm text-slate-100">
              {SUPPORTED_LANGUAGES.map(([c, l]) => <option key={c} value={c}>{l}</option>)}
            </select>
          </div>
          {formError && <p role="alert" className="text-sm text-rose-400">{formError}</p>}
          <div className="flex justify-end gap-2 pt-2"><Button variant="ghost" onClick={() => setModal(null)}>Cancel</Button><Button type="submit" loading={busy}>Create classroom</Button></div>
        </form>
      </Modal>
      <Modal isOpen={modal === 'join'} onClose={() => setModal(null)} title="Join a classroom">
        <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
          <Input label="Join code from your teacher" name="code" value={form.code} onChange={set('code')} placeholder="e.g. K7M2QX" maxLength={10} autoComplete="off" autoFocus />
          {formError && <p role="alert" className="text-sm text-rose-400">{formError}</p>}
          <div className="flex justify-end gap-2 pt-2"><Button variant="ghost" onClick={() => setModal(null)}>Cancel</Button><Button type="submit" loading={busy}>Join classroom</Button></div>
        </form>
      </Modal>

      {!isTeacher && <SignGuideModal isOpen={guideOpen} onClose={closeGuide} firstTime={guideFirstTime} />}
    </div>
  );
}
