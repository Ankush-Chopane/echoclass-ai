import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useAccessibility } from '../hooks/useAccessibility';
import { useWebSocket } from '../hooks/useWebSocket';
import { useSpeechRecognition } from '../hooks/useSpeechRecognition';
import { useTeacherVideo } from '../hooks/useTeacherVideo';
import { useClassAudio } from '../hooks/useClassAudio';
import { api } from '../services/api';
import { Button } from '../components/common/Button';
import { Modal } from '../components/common/Modal';
import { StatusBadge, LoadingIndicator } from '../components/common/StatusBadge';
import { SignInputPanel } from '../components/live/SignInputPanel';
import { LiveControlDock } from '../components/live/LiveControlDock';
import { SUPPORTED_LANGUAGES, REQUEST_BUTTONS } from '@echoclass/shared/constants';

const CONNECTION = {
  connecting: ['warning', 'CONNECTING…'], connected: ['live', 'LIVE'], reconnecting: ['warning', 'RECONNECTING…'], ended: ['ended', 'ENDED'], failed: ['ended', 'DISCONNECTED']
};
const NOTICES = {
  rate_limited: 'You are sending too fast. Slow down a little.',
  bad_caption: 'That message was rejected by the server.',
  audio_already_listening: 'Live audio is already enabled on another device for your account.',
  audio_listener_unavailable: 'A student who opted in is no longer connected. Live audio will continue for the others.'
};
const ENGINE_STATE = { off: 'Mic off', starting: 'Starting mic…', listening: 'Listening', retrying: 'Reconnecting speech…', blocked: 'Mic blocked', error: 'Speech stopped' };

const SOURCE_STYLE = {
  sign: { icon: '🤟', label: 'sign (camera)', border: 'border-l-4 border-l-purple-500 bg-purple-950/10' },
  student: { icon: '✍️', label: 'student', border: 'border-l-4 border-l-blue-500 bg-blue-950/10' },
  typed: { icon: '⌨️', label: 'typed', border: 'border-l-4 border-l-slate-500' },
  speech: { icon: '🎙️', label: 'speech', border: 'border-l-4 border-l-emerald-500' }
};

const ATTENTION_WORDS = ['important', 'exam', 'test', 'quiz', 'homework', 'assignment', 'remember', 'deadline', 'attention', 'question'];

function speakText(text, lang = 'en-IN') {
  if (typeof window === 'undefined' || !window.speechSynthesis || !text) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    u.rate = 1;
    window.speechSynthesis.speak(u);
  } catch { /* ignore TTS errors */ }
}

function renderHighlightedCaption(text, firstName) {
  const words = firstName && firstName.length >= 3 ? [...ATTENTION_WORDS, firstName] : ATTENTION_WORDS;
  const escaped = words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const re = new RegExp(`\\b(${escaped.join('|')})\\b`, 'gi');
  const parts = String(text || '').split(re);
  if (parts.length === 1) return text;
  return parts.map((part, i) => (
    i % 2 === 1
      ? <mark key={i} className="bg-amber-400/25 text-amber-200 border border-amber-400/40 rounded px-1 font-bold">{part}</mark>
      : part
  ));
}

function SwipeableAlert({ onDismiss, children }) {
  const startX = useRef(null);
  const [offsetX, setOffsetX] = useState(0);
  const [dragging, setDragging] = useState(false);

  const onTouchStart = (e) => {
    startX.current = e.touches[0].clientX;
    setDragging(true);
  };
  const onTouchMove = (e) => {
    if (startX.current === null) return;
    setOffsetX(e.touches[0].clientX - startX.current);
  };
  const onTouchEnd = () => {
    if (Math.abs(offsetX) > 85) {
      setOffsetX(offsetX > 0 ? 360 : -360);
      setTimeout(() => onDismiss(), 120);
    } else {
      setOffsetX(0);
    }
    startX.current = null;
    setDragging(false);
  };

  return (
    <section
      role="alert"
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      style={{
        transform: `translateX(${offsetX}px)`,
        opacity: Math.max(0.2, 1 - Math.abs(offsetX) / 260),
        transition: dragging ? 'none' : 'transform 0.18s ease-out, opacity 0.18s ease-out'
      }}
      className="rounded-2xl border-2 border-amber-400 bg-slate-950 shadow-2xl shadow-black/60 p-3.5 animate-fade-in touch-pan-y"
    >
      {children}
    </section>
  );
}

export function LiveClassroomPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, isTeacher } = useAuth();
  const { captionSize, focusMode, toggleFocusMode } = useAccessibility();

  const [classroom, setClassroom] = useState(null);
  const [sessionId, setSessionId] = useState(null);
  const [waitingLive, setWaitingLive] = useState(false);
  const [loadError, setLoadError] = useState('');

  const [language, setLanguage] = useState('en-IN');
  const [typed, setTyped] = useState('');
  const [localInterim, setLocalInterim] = useState('');
  const [flash, setFlash] = useState('');
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [ending, setEnding] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [participantsOpen, setParticipantsOpen] = useState(false);
  const [mobileTab, setMobileTab] = useState('stage'); // stage | controls | room
  const [showJumpLatest, setShowJumpLatest] = useState(false);
  const [camFilter, setCamFilter] = useState('all'); // all | on
  const [camCollapsed, setCamCollapsed] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [autoSpeakAlerts, setAutoSpeakAlerts] = useState(false);
  const [cueAlertsEnabled, setCueAlertsEnabled] = useState(true);
  const [attentionCue, setAttentionCue] = useState(null);
  const [askingCapId, setAskingCapId] = useState(null);
  const [askText, setAskText] = useState('');
  const [studentMedia, setStudentMedia] = useState({ camOn: false, camBusy: false, micOn: false, micSupported: true });
  const signPanelRef = useRef(null);
  const lastSpokenAlertId = useRef(null);
  const lastSeenCapId = useRef(null);
  const cooldown = useRef({});
  const scroller = useRef(null);
  const captionsSectionRef = useRef(null);
  const controlsSectionRef = useRef(null);
  const notificationsSectionRef = useRef(null);
  const stick = useRef(true);

  useEffect(() => {
    const id = setInterval(() => setNowTick(Date.now()), 5000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    let cancelled = false;
    let timer = null;
    async function check() {
      try {
        const cls = await api.getClassroom(id);
        if (cancelled) return;
        setClassroom(cls); setLanguage(cls.language || 'en-IN');
        if (cls.live) { setWaitingLive(false); setSessionId(cls.live.id); }
        else {
          setWaitingLive(true);
          timer = setTimeout(check, 4000);
        }
      } catch (e) { if (!cancelled) setLoadError(e.message); }
    }
    check();
    return () => { cancelled = true; if (timer) clearTimeout(timer); };
  }, [id]);

  const ws = useWebSocket(sessionId);
  const { captions, interim, presence, flags, requests, studentAlerts, notifications, teacherVideo, studentVideos, teacherAudioActive, teacherAudioOwned, teacherAudioError, audioListening, audioListeners, iceServers, status, notice, failure, sendCaption, sendFlag, sendRequest, sendRaw, clearTeacherAudioError } = ws;

  useEffect(() => { setNotificationsOpen(false); }, [sessionId]);
  useEffect(() => { if (status === 'ended' && sessionId) { const t = setTimeout(() => navigate(`/transcripts/${sessionId}`, { replace: true }), 1500); return () => clearTimeout(t); } return undefined; }, [status, sessionId, navigate]);

  const browserMic = useSpeechRecognition({
    lang: language,
    onInterim: (t) => { setLocalInterim(t); if (t) sendCaption({ text: t.slice(-500), final: false, source: 'speech' }); },
    onFinal: (t) => { setLocalInterim(''); if (!sendCaption({ text: t, final: true, source: 'speech' })) setFlash('Too many unsent captions; check your connection.'); }
  });
  const mic = browserMic;
  const micOn = browserMic.listening;
  const teacherCam = useTeacherVideo({ sendRaw });
  const classAudio = useClassAudio({
    isTeacher,
    connected: ws.connected,
    ended: ws.ended || status === 'failed',
    sendRaw,
    clearTeacherAudioError,
    subscribeAudioSignals: ws.subscribeAudioSignals,
    teacherAudioActive,
    teacherAudioOwned,
    teacherAudioError,
    audioListening,
    audioListeners,
    iceServers
  });
  const stopAll = useCallback(() => { browserMic.stop(); teacherCam.stop(); classAudio.stopTeacherAudio(); }, [browserMic, teacherCam, classAudio.stopTeacherAudio]);

  useEffect(() => {
    if (!isTeacher) return undefined;
    const warn = (e) => { if (micOn || teacherCam.active || classAudio.teacherStatus === 'on') { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [isTeacher, micOn, teacherCam.active, classAudio.teacherStatus]);
  useEffect(() => {
    if (!isTeacher || !studentAlerts.length) return undefined;
    const timers = studentAlerts.map((alert) => setTimeout(
      () => ws.dismissStudentAlert(alert.id),
      Math.max(0, alert.expiresAt - Date.now())
    ));
    return () => timers.forEach(clearTimeout);
  }, [isTeacher, studentAlerts, ws.dismissStudentAlert]);
  useEffect(() => { if (status === 'ended' || status === 'failed') stopAll(); }, [status, stopAll]);

  useEffect(() => {
    if (!isTeacher || !autoSpeakAlerts || !studentAlerts.length) return;
    const latest = studentAlerts[studentAlerts.length - 1];
    if (!latest || latest.id === lastSpokenAlertId.current) return;
    lastSpokenAlertId.current = latest.id;
    const reqLabel = latest.kind === 'request' ? (REQUEST_BUTTONS.find(([k]) => k === latest.request)?.[2] || 'needs attention') : latest.text;
    speakText(`${latest.speaker} says: ${reqLabel}`, language);
  }, [isTeacher, autoSpeakAlerts, studentAlerts, language]);

  const studentFirstName = !isTeacher && user?.name ? String(user.name).trim().split(/\s+/)[0] : '';
  useEffect(() => {
    if (isTeacher || !captions.length) return;
    const latest = captions[captions.length - 1];
    if (!latest || latest.id === lastSeenCapId.current) return;
    const isInitialLoad = lastSeenCapId.current === null;
    lastSeenCapId.current = latest.id;
    if (isInitialLoad || (latest.source !== 'speech' && latest.source !== 'typed')) return;
    const words = studentFirstName && studentFirstName.length >= 3 ? [...ATTENTION_WORDS, studentFirstName] : ATTENTION_WORDS;
    const escaped = words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const re = new RegExp(`\\b(${escaped.join('|')})\\b`, 'i');
    const match = latest.text.match(re);
    if (match && cueAlertsEnabled) {
      const mentionedName = studentFirstName && match[1].toLowerCase() === studentFirstName.toLowerCase();
      setAttentionCue({
        label: mentionedName ? `Teacher mentioned "${studentFirstName}"` : `Key cue: "${match[1]}"`,
        text: latest.text
      });
      try { navigator.vibrate?.([120, 60, 120]); } catch { /* ignore */ }
    }
  }, [isTeacher, captions, studentFirstName, cueAlertsEnabled]);

  useEffect(() => {
    if (!attentionCue) return undefined;
    const t = setTimeout(() => setAttentionCue(null), 6000);
    return () => clearTimeout(t);
  }, [attentionCue]);

  useEffect(() => { const el = scroller.current; if (el && stick.current) el.scrollTop = 0; }, [captions, interim, localInterim]);
  const onScroll = () => {
    const el = scroller.current;
    if (!el) return;
    const atTop = el.scrollTop < 80;
    stick.current = atTop;
    setShowJumpLatest(!atTop);
  };
  const jumpToLatest = () => {
    const el = scroller.current;
    if (!el) return;
    stick.current = true;
    el.scrollTop = 0;
    setShowJumpLatest(false);
  };

  const sendTyped = (e) => { e.preventDefault(); const t = typed.trim(); if (!t) return; if (sendCaption({ text: t, final: true, source: 'typed' })) setTyped(''); };
  const studentSend = useCallback((text, source) => { if (!sendCaption({ text, final: true, source })) setFlash('Could not send: too many messages waiting. Check your connection.'); else if (!ws.connected) setFlash('You are offline; your message will be sent when you reconnect.'); }, [sendCaption, ws.connected]);
  const request = useCallback((kind, label) => {
    const now = Date.now();
    if (cooldown.current[kind] && now - cooldown.current[kind] < 3000) { setFlash('Please wait a moment before sending that again.'); return; }
    cooldown.current[kind] = now;
    setFlash(sendRequest(kind) ? `Sent to your teacher: ${label || kind}` : 'You are offline. Try again when reconnected.');
  }, [sendRequest]);
  const flag = (cap, kind) => setFlash(sendFlag(cap.id, kind) ? (kind === 'confusing' ? 'Marked as confusing. Your teacher will see it.' : 'Marked as important.') : 'You are offline. Try again when reconnected.');

  async function endLecture() {
    setEnding(true);
    try { stopAll(); await api.endSession(sessionId); navigate(`/transcripts/${sessionId}`); }
    catch (e) { setFlash(e.message); setEnding(false); setConfirmEnd(false); }
  }

  if (loadError) {
    return (
      <div className="max-w-xl mx-auto mt-10 p-6 rounded-2xl bg-slate-900 border border-slate-800 text-center" role="alert">
        <p className="text-slate-200 mb-4">{loadError}</p>
        <Link to={`/classrooms/${id}`}><Button variant="secondary">← Back to classroom</Button></Link>
      </div>
    );
  }
  if (waitingLive) {
    return (
      <div className="max-w-xl mx-auto mt-10 p-6 rounded-2xl bg-slate-900 border border-slate-800 text-center" role="status" aria-live="polite">
        <LoadingIndicator text="Waiting for your teacher to start the live lecture…" />
        <p className="text-xs text-slate-400 mt-3 mb-4">This page will open the live classroom automatically as soon as the lecture starts.</p>
        <Link to={`/classrooms/${id}`}><Button variant="secondary">← Back to classroom</Button></Link>
      </div>
    );
  }
  if (!classroom || !sessionId) return <LoadingIndicator text="Opening the live classroom…" />;

  const [badgeStatus, badgeLabel] = CONNECTION[status] || CONNECTION.connecting;
  const lectureTitle = ws.session?.title || classroom.live?.title || classroom.name;
  const readOnly = status === 'ended' || status === 'failed';
  const latestSpeechCaption = [...captions].reverse().find((c) => c.source === 'speech' || c.source === 'typed');
  const videoSubtitleText = localInterim || interim?.text || latestSpeechCaption?.text || '';
  const videoSubtitleIsInterim = Boolean(localInterim || interim?.text);
  const showVideoStage = isTeacher ? (teacherCam.status === 'starting' || teacherCam.active) : teacherVideo.active;
  const studentsInRoom = presence.filter((p) => p.role === 'student');
  const activityBySpeaker = new Map();
  for (const n of notifications) {
    if (n?.speaker) activityBySpeaker.set(n.speaker, n);
  }
  const ACTIVE_WINDOW_MS = 30_000;
  const sortedStudents = [...studentsInRoom].sort((a, b) => {
    const actA = activityBySpeaker.get(a.name);
    const actB = activityBySpeaker.get(b.name);
    const recentA = actA && nowTick - actA.receivedAt < ACTIVE_WINDOW_MS ? actA.receivedAt : 0;
    const recentB = actB && nowTick - actB.receivedAt < ACTIVE_WINDOW_MS ? actB.receivedAt : 0;
    if (recentA !== recentB) return recentB - recentA; // most recent signer/speaker first
    const camA = studentVideos[a.id]?.active ? 1 : 0;
    const camB = studentVideos[b.id]?.active ? 1 : 0;
    if (camA !== camB) return camB - camA; // cameras on next
    return String(a.name || '').localeCompare(String(b.name || ''));
  });
  const activeCamCount = studentsInRoom.filter((s) => studentVideos[s.id]?.active).length;
  const visibleStudents = camFilter === 'on'
    ? sortedStudents.filter((s) => studentVideos[s.id]?.active || (activityBySpeaker.get(s.name) && nowTick - activityBySpeaker.get(s.name).receivedAt < ACTIVE_WINDOW_MS))
    : sortedStudents;
  const initials = (name) => String(name || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() || '').join('') || '?';
  const unreadNotifications = notifications.filter((item) => !item.read).length;

  return (
    <div className="flex flex-col gap-3 sm:gap-4 pb-24">
      {/* Top Classroom Bar (status, title & top-right notification bell) */}
      <header className="p-3 sm:p-4 rounded-2xl bg-slate-900/90 border border-slate-800 flex items-center justify-between gap-3 shadow-lg shadow-black/20">
        <div className="flex items-center gap-3 min-w-0">
          <StatusBadge status={badgeStatus} label={badgeLabel} />
          <div className="min-w-0">
            <Link to={`/classrooms/${id}`} className="text-[11px] font-semibold text-slate-400 hover:text-emerald-300 transition-colors">← {classroom.name}</Link>
            <h1 className="text-base sm:text-lg font-extrabold text-white leading-tight truncate">{lectureTitle}</h1>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <p className="hidden sm:block text-xs text-slate-400" aria-live="polite">{presence.length} {presence.length === 1 ? 'person' : 'people'}</p>
          {isTeacher && (
            <button
              type="button"
              onClick={() => {
                const opening = !notificationsOpen;
                setNotificationsOpen(opening);
                if (opening) ws.markNotificationsRead();
              }}
              aria-label={`Notifications${unreadNotifications > 0 ? ` (${unreadNotifications} unread)` : ''}`}
              title="Student notifications"
              className="relative p-2 rounded-xl border border-slate-700/80 bg-slate-950/70 hover:bg-slate-800 text-slate-100 transition-colors"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.9" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 01-3.46 0" />
              </svg>
              {unreadNotifications > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[1.15rem] h-[1.15rem] px-1 rounded-full bg-amber-500 text-slate-950 text-[10px] font-black flex items-center justify-center leading-none">
                  {unreadNotifications > 99 ? '99+' : unreadNotifications}
                </span>
              )}
            </button>
          )}
        </div>
      </header>

      <div className="sr-only" role="status" aria-live="polite">{`Connection: ${badgeLabel}`}</div>

      {isTeacher && studentAlerts.length > 0 && !notificationsOpen && (
        <aside className="fixed top-20 right-3 z-50 w-[calc(100vw-1.5rem)] sm:w-[min(26rem,calc(100vw-2rem))] max-h-[55vh] overflow-y-auto flex flex-col gap-2" aria-label="New student messages and requests">
          {[...studentAlerts].reverse().map((alert) => {
            const requestLabel = REQUEST_BUTTONS.find(([kind]) => kind === alert.request)?.[2];
            const isRequest = alert.kind === 'request';
            return (
              <SwipeableAlert key={alert.id} onDismiss={() => ws.dismissStudentAlert(alert.id)}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-amber-200">
                      {isRequest ? `🙋 ${alert.speaker} (request)` : `💬 ${alert.speaker}`}
                    </p>
                    <p className="mt-1 text-sm text-white break-words font-medium">
                      {isRequest ? requestLabel || 'Needs your attention' : alert.text}
                      {!isRequest && alert.source === 'sign' && <span className="ml-1.5 text-xs text-purple-300">(hand gesture)</span>}
                    </p>
                  </div>
                  <button type="button" onClick={() => ws.dismissStudentAlert(alert.id)} aria-label="Dismiss student alert" className="shrink-0 rounded-lg px-2 py-1 text-slate-300 hover:bg-slate-800 hover:text-white">✕</button>
                </div>
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {micOn
                      ? <p role="status" className="text-xs text-emerald-300 font-medium">Mic on — speak your reply.</p>
                      : <Button size="sm" onClick={() => mic.start()} disabled={readOnly}>🎙 Start mic to reply</Button>}
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => speakText(`${alert.speaker} says: ${isRequest ? requestLabel || 'Needs your attention' : alert.text}`, language)}
                    >
                      🔊 Speak
                    </Button>
                  </div>
                  <span className="sm:hidden text-[10px] text-slate-400">Swipe to dismiss →</span>
                </div>
              </SwipeableAlert>
            );
          })}
          {studentAlerts.length > 1 && (
            <Button size="sm" variant="secondary" className="self-end shadow-lg" onClick={ws.clearStudentAlerts}>Dismiss all alerts</Button>
          )}
        </aside>
      )}

      {failure && <div role="alert" className="p-3.5 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-300 text-sm">{failure}</div>}
      {status === 'ended' && <div role="status" className="p-3.5 rounded-xl border border-slate-700 bg-slate-900 text-sm">This lecture has ended. Opening the transcript…</div>}
      {status === 'reconnecting' && <div role="status" className="p-3.5 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-200 text-sm">Connection lost. Reconnecting… {isTeacher ? 'Captions you speak meanwhile are kept and sent when the connection returns.' : ''}</div>}
      {notice && NOTICES[notice] && <div role="alert" className="p-3.5 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-200 text-sm">{NOTICES[notice]}</div>}

      {isTeacher && mic.message && (
        <div role="alert" className="lg:hidden p-3 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-200 text-xs">
          {mic.message}
        </div>
      )}

      {/* Mobile Tab Switcher (hidden on desktop lg+) */}
      <div className="lg:hidden sticky top-16 z-30 -mx-3 px-3 py-2 bg-slate-950/95 backdrop-blur border-b border-slate-800/80">
        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-900 border border-slate-800 shadow-md">
          {[
            ['stage', '🎥 Live'],
            ['controls', isTeacher ? '🎛️ Teach' : '🤟 Sign'],
            ['room', `👥 Room (${presence.length})`]
          ].map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setMobileTab(k)}
              className={`py-2 px-2 rounded-lg text-xs font-bold transition-colors truncate ${
                mobileTab === k ? 'bg-emerald-600 text-white shadow' : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left Main Stage: Video + (Teacher Student Grid) + Live Captions */}
        <div className={`lg:col-span-8 flex-col gap-4 ${mobileTab === 'stage' || (isTeacher && mobileTab === 'room') ? 'flex' : 'hidden lg:flex'}`}>
          {isTeacher && (
            <section className={`rounded-2xl overflow-hidden border border-slate-800 bg-slate-950 shadow-xl ${showVideoStage && mobileTab === 'stage' ? '' : showVideoStage ? 'hidden lg:block' : 'hidden'}`} aria-label={teacherCam.isScreen ? 'Teacher screen share preview' : 'Teacher video preview'}>
              <div className="px-3.5 py-2.5 bg-slate-900/90 border-b border-slate-800 flex items-center justify-between text-xs text-slate-300">
                <span className="font-semibold flex items-center gap-2">
                  <span className="inline-block w-2 h-2 rounded-full bg-rose-500 animate-pulse" aria-hidden="true" />
                  {teacherCam.isScreen ? 'Sharing your screen (visible to students)' : 'Your live video (visible to students)'}
                </span>
                <Button variant="danger" size="sm" onClick={teacherCam.stop}>
                  {teacherCam.isScreen ? 'Stop sharing' : 'Turn off video'}
                </Button>
              </div>
              <div className={`relative bg-black aspect-video mx-auto flex items-center justify-center ${teacherCam.isScreen ? 'max-h-[300px] sm:max-h-[420px]' : 'max-h-[240px] sm:max-h-[340px]'}`}>
                <video
                  ref={teacherCam.videoRef}
                  playsInline
                  muted
                  className={`w-full h-full object-contain ${teacherCam.isScreen ? '' : '-scale-x-100'}`}
                  aria-label={teacherCam.isScreen ? 'Teacher screen share preview' : 'Teacher camera preview'}
                />
              </div>
              <div className="px-4 py-3 bg-slate-900 border-t border-slate-800 min-h-[3.25rem] flex items-center" aria-live="polite">
                {videoSubtitleText ? (
                  <p style={{ fontSize: `${Math.max(15, Math.min(captionSize, 26))}px`, lineHeight: 1.35 }} className={videoSubtitleIsInterim ? 'italic text-emerald-300 font-medium' : 'text-white font-semibold'}>
                    {videoSubtitleText}
                  </p>
                ) : (
                  <p className="text-xs text-slate-400 italic">Start your microphone to show live speech subtitles below your {teacherCam.isScreen ? 'shared screen' : 'video'}.</p>
                )}
              </div>
            </section>
          )}

          {!isTeacher && showVideoStage && (
            <section className="rounded-2xl overflow-hidden border border-slate-800 bg-slate-950 shadow-xl" aria-label={teacherVideo.mode === 'screen' ? 'Teacher shared screen' : 'Teacher live video'}>
              <div className="px-3.5 py-2.5 bg-slate-900/90 border-b border-slate-800 flex items-center justify-between text-xs text-slate-300">
                <span className="font-semibold flex items-center gap-2">
                  <span className="inline-block w-2 h-2 rounded-full bg-rose-500 animate-pulse" aria-hidden="true" />
                  {teacherVideo.speaker ? `${teacherVideo.speaker} (Teacher)` : 'Teacher'}
                  {teacherVideo.mode === 'screen' && <span className="text-emerald-300">· Screen share</span>}
                </span>
                <span className="text-[11px] text-emerald-400 font-bold tracking-wider">
                  {teacherVideo.mode === 'screen' ? 'LIVE SCREEN' : 'LIVE VIDEO'}
                </span>
              </div>
              <div className={`relative bg-black aspect-video mx-auto flex items-center justify-center ${teacherVideo.mode === 'screen' ? 'max-h-[300px] sm:max-h-[420px]' : 'max-h-[240px] sm:max-h-[340px]'}`}>
                {teacherVideo.frame ? (
                  <img
                    src={teacherVideo.frame}
                    alt={teacherVideo.mode === 'screen' ? 'Teacher shared screen' : 'Teacher live video'}
                    className={`w-full h-full object-contain ${teacherVideo.mode === 'screen' ? '' : '-scale-x-100'}`}
                  />
                ) : (
                  <p className="text-xs text-slate-400">Connecting to teacher {teacherVideo.mode === 'screen' ? 'screen' : 'video'}…</p>
                )}
              </div>
              <div className="px-4 py-3 bg-slate-900 border-t border-slate-800 min-h-[3.25rem] flex items-center" aria-live="polite">
                {videoSubtitleText ? (
                  <p style={{ fontSize: `${Math.max(15, Math.min(captionSize, 26))}px`, lineHeight: 1.35 }} className={videoSubtitleIsInterim ? 'italic text-emerald-300 font-medium' : 'text-white font-semibold'}>
                    {videoSubtitleText}
                  </p>
                ) : (
                  <p className="text-xs text-slate-400 italic">Waiting for teacher speech…</p>
                )}
              </div>
            </section>
          )}

          {/* Teacher: Zoom-style Student Camera Gallery (auto-promotes active signers/speakers to the top) */}
          {isTeacher && (
            <section className={`p-3.5 sm:p-4 rounded-2xl bg-slate-900/90 border border-slate-800 flex-col gap-3 shadow-lg shadow-black/20 ${mobileTab === 'stage' || mobileTab === 'room' ? 'flex' : 'hidden lg:flex'}`} aria-labelledby="students-grid-h">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h2 id="students-grid-h" className="text-xs font-bold uppercase tracking-wider text-slate-200">
                    👥 Student Cameras ({studentsInRoom.length})
                  </h2>
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-semibold">
                    {activeCamCount} on
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-[11px]">
                  <button type="button" onClick={() => setCamFilter('all')} className={`px-2 py-1 rounded-lg font-semibold transition-colors ${camFilter === 'all' ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}`}>
                    All ({studentsInRoom.length})
                  </button>
                  <button type="button" onClick={() => setCamFilter('on')} className={`px-2 py-1 rounded-lg font-semibold transition-colors ${camFilter === 'on' ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}`}>
                    Cam on ({activeCamCount})
                  </button>
                  <button type="button" onClick={() => setCamCollapsed((c) => !c)} className="px-2 py-1 rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 font-semibold">
                    {camCollapsed ? 'Show' : 'Hide'}
                  </button>
                </div>
              </div>
              {!camCollapsed && (
                visibleStudents.length === 0 ? (
                  <p className="text-xs text-slate-400 italic py-4 text-center bg-slate-950/60 rounded-xl border border-slate-800/80">
                    {studentsInRoom.length === 0 ? 'Waiting for students to enter the live class…' : 'No students have their camera on right now.'}
                  </p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 max-h-[300px] overflow-y-auto pr-1">
                    {visibleStudents.map((s) => {
                      const sv = studentVideos[s.id];
                      const camOn = Boolean(sv?.active && sv?.frame);
                      const act = activityBySpeaker.get(s.name);
                      const isRecentlyActive = Boolean(act && nowTick - act.receivedAt < ACTIVE_WINDOW_MS);
                      const badgeText = isRecentlyActive
                        ? (act.kind === 'request'
                          ? (REQUEST_BUTTONS.find(([k]) => k === act.request)?.[2] || 'Request')
                          : `${act.source === 'sign' ? '🤟 ' : '💬 '}${act.text}`)
                        : '';
                      return (
                        <div key={s.id} className={`relative aspect-video rounded-xl overflow-hidden bg-slate-950 flex items-center justify-center transition-all ${isRecentlyActive ? 'border-2 border-amber-400 ring-2 ring-amber-400/50 shadow-lg shadow-amber-950/30' : 'border border-slate-800'}`}>
                          {camOn ? (
                            <img src={sv.frame} alt={`${s.name} camera`} className="w-full h-full object-cover -scale-x-100" />
                          ) : (
                            <div className="flex flex-col items-center gap-1 text-center px-2">
                              <span className={`w-8 h-8 rounded-full border font-bold text-xs flex items-center justify-center ${isRecentlyActive ? 'bg-amber-500/20 border-amber-400 text-amber-200' : 'bg-slate-800 border-slate-700 text-emerald-300'}`}>
                                {initials(s.name)}
                              </span>
                              <span className="text-[10px] text-slate-400">{sv?.active ? 'Connecting…' : 'Cam off'}</span>
                            </div>
                          )}
                          {isRecentlyActive && (
                            <div className="absolute top-1.5 inset-x-1.5 px-2 py-0.5 rounded-md bg-amber-500 text-slate-950 text-[10px] font-extrabold truncate shadow">
                              {badgeText}
                            </div>
                          )}
                          <div className="absolute inset-x-0 bottom-0 px-2 py-1 bg-gradient-to-t from-black/85 via-black/50 to-transparent flex items-center justify-between gap-1 text-[11px]">
                            <span className="text-white font-medium truncate">{s.name}</span>
                            <span className={`shrink-0 w-2 h-2 rounded-full ${isRecentlyActive ? 'bg-amber-400 animate-pulse' : camOn ? 'bg-emerald-400' : 'bg-slate-500'}`} aria-hidden="true" />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )
              )}
            </section>
          )}

          {/* Live Captions Stream */}
          <section ref={captionsSectionRef} className={`relative flex-col bg-slate-950 rounded-2xl overflow-hidden shadow-xl transition-all ${attentionCue ? 'border-2 border-amber-400 ring-2 ring-amber-400/40' : 'border border-slate-800'} ${mobileTab === 'stage' ? 'flex' : 'hidden lg:flex'} ${showVideoStage ? 'h-[45vh] sm:h-[48vh] min-h-[260px]' : 'h-[60vh] lg:h-[calc(100vh-14rem)] min-h-[320px]'}`} aria-label="Live captions">
            <div className="px-4 py-2.5 border-b border-slate-800 bg-slate-900/70 flex justify-between items-center text-xs text-slate-400">
              <span className="font-semibold text-slate-200 flex items-center gap-1.5">💬 Live captions</span>
              <span>Text size: <b className="text-slate-200">{captionSize}px</b></span>
            </div>
            {attentionCue && (
              <div role="status" aria-live="assertive" className="px-4 py-2 bg-amber-500/20 border-b border-amber-400/40 flex items-center justify-between gap-2 text-xs text-amber-200 animate-fade-in">
                <span className="font-bold truncate">⚡ {attentionCue.label}</span>
                <button type="button" onClick={() => setAttentionCue(null)} aria-label="Dismiss cue" className="text-amber-200 hover:text-white px-1.5">✕</button>
              </div>
            )}
            <div ref={scroller} onScroll={onScroll} className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-3" role="log" aria-live="off" tabIndex={0} aria-label="Caption history">
              {captions.length === 0 && !interim && !localInterim && (
                <p className="h-full flex items-center justify-center text-slate-400 text-sm italic text-center px-6">
                  {isTeacher ? 'Press “Start microphone” and begin teaching, or type a caption. Students see your words here as you speak.' : 'Waiting for the teacher to speak. Captions will appear here.'}
                </p>
              )}
              {(localInterim || interim) && (
                <div className="p-3.5 rounded-xl border-2 border-dashed border-emerald-500/40 bg-emerald-950/20" aria-hidden="true">
                  <span className="text-xs text-emerald-400 font-semibold block mb-1">{localInterim ? 'You (still recognising…)' : `${interim.speaker} (still recognising…)`}</span>
                  <p style={{ fontSize: `${captionSize}px`, lineHeight: 1.35 }} className="italic text-emerald-200">{localInterim || interim.text}</p>
                </div>
              )}
              {[...captions].sort((a, b) => (b.id ?? 0) - (a.id ?? 0)).map((cap) => {
                const f = flags[cap.id] || {};
                const st = SOURCE_STYLE[cap.source] || SOURCE_STYLE.speech;
                return (
                  <article key={cap.id} className={`p-3.5 rounded-xl bg-slate-900/60 border border-slate-800 ${st.border}`}>
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-400 mb-1.5">
                      <span className="font-bold text-slate-200 flex items-center gap-1.5">
                        <span aria-hidden="true">{st.icon}</span>
                        {cap.speaker}
                        <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">{st.label}</span>
                      </span>
                      <span className="flex items-center gap-1.5">
                        {isTeacher ? (<>
                          {f.confusing > 0 && <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/40">❓ {f.confusing} confused</span>}
                          {f.important > 0 && <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">⭐ {f.important}</span>}
                        </>) : (<>
                          <button type="button" onClick={() => flag(cap, 'confusing')} disabled={readOnly} aria-label={`Mark “${cap.text.slice(0, 40)}” as confusing`} className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border transition-colors ${f.confusing ? 'bg-amber-500/20 text-amber-300 border-amber-500/40' : 'bg-slate-800 text-slate-300 border-slate-700 hover:text-white'}`}>❓ {f.confusing || 'Confusing'}</button>
                          <button type="button" onClick={() => flag(cap, 'important')} disabled={readOnly} aria-label={`Mark “${cap.text.slice(0, 40)}” as important`} className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border transition-colors ${f.important ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' : 'bg-slate-800 text-slate-300 border-slate-700 hover:text-white'}`}>⭐ {f.important || 'Important'}</button>
                          {(cap.source === 'speech' || cap.source === 'typed') && (
                            <button type="button" onClick={() => { setAskingCapId(askingCapId === cap.id ? null : cap.id); setAskText(''); }} disabled={readOnly} className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border transition-colors ${askingCapId === cap.id ? 'bg-blue-500/20 text-blue-300 border-blue-500/40' : 'bg-slate-800 text-slate-300 border-slate-700 hover:text-white'}`}>💬 Ask</button>
                          )}
                        </>)}
                      </span>
                    </div>
                    <p style={{ fontSize: `${captionSize}px`, lineHeight: 1.35 }} className="font-medium text-slate-100">
                      {!isTeacher && (cap.source === 'speech' || cap.source === 'typed') ? renderHighlightedCaption(cap.text, studentFirstName) : cap.text}
                    </p>
                    {!isTeacher && askingCapId === cap.id && (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const snippet = cap.text.slice(0, 45) + (cap.text.length > 45 ? '…' : '');
                          const q = askText.trim() || 'Can you explain this part?';
                          studentSend(`About "${snippet}": ${q}`, 'student');
                          setAskingCapId(null);
                          setAskText('');
                        }}
                        className="mt-2.5 flex gap-2"
                      >
                        <input
                          value={askText}
                          onChange={(e) => setAskText(e.target.value)}
                          maxLength={200}
                          placeholder="Ask about this line (or press Send)…"
                          className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-100"
                          autoFocus
                        />
                        <Button type="submit" size="sm">Send</Button>
                      </form>
                    )}
                  </article>
                );
              })}
            </div>
            {showJumpLatest && (
              <button type="button" onClick={jumpToLatest} className="absolute top-12 right-4 px-3 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-lg">
                ↑ Jump to latest
              </button>
            )}
            <p className="px-4 py-2 text-[11px] text-slate-400 border-t border-slate-800 bg-slate-900/40">Dashed italic lines are still being recognised. Finished lines are saved to the transcript.</p>
          </section>
        </div>

        {/* Right Side Panel (Controls + Student Cameras + Room) */}
        <div className="lg:col-span-4 flex flex-col gap-4">
          {/* Controls section */}
          <div ref={controlsSectionRef} className={`flex-col gap-4 ${mobileTab === 'controls' ? 'flex' : 'hidden lg:flex'}`}>
            {isTeacher ? (
              <>
                <section className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 flex flex-col gap-3 shadow-lg shadow-black/20" aria-labelledby="mic-h">
                  <div className="flex items-center justify-between gap-2">
                    <h2 id="mic-h" className="text-xs font-bold uppercase tracking-wider text-slate-200">Caption Settings</h2>
                    <div className="flex items-center gap-1.5 text-[11px]">
                      <span className={`px-2 py-0.5 rounded-full border ${micOn ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300' : 'bg-slate-950 border-slate-800 text-slate-300'}`} role="status" aria-live="polite">
                        {ENGINE_STATE[browserMic.state]}
                      </span>
                      <span className={`px-2 py-0.5 rounded-full border ${teacherCam.active ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300' : 'bg-slate-950 border-slate-800 text-slate-400'}`}>
                        {teacherCam.isScreen ? 'Sharing' : teacherCam.isCamera ? 'Video on' : 'Video off'}
                      </span>
                    </div>
                  </div>
                  {teacherCam.error && <p role="alert" className="text-xs text-rose-300">{teacherCam.error}</p>}
                  {mic.message && <p role="alert" className="text-xs text-amber-300">{mic.message}</p>}
                  {!browserMic.supported && <p className="text-xs text-amber-300">This browser does not support speech recognition. Use Chrome, Edge or Safari, or type captions below.</p>}

                  {browserMic.supported && (
                    <div>
                      <label htmlFor="lang" className="text-[11px] font-semibold text-slate-400 block mb-1">Speaking language</label>
                      <select id="lang" value={language} onChange={(e) => setLanguage(e.target.value)} className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2 text-xs text-slate-200">
                        {SUPPORTED_LANGUAGES.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
                      </select>
                    </div>
                  )}
                  <form onSubmit={sendTyped} className="flex gap-2">
                    <label htmlFor="typed-caption" className="sr-only">Type a caption</label>
                    <input id="typed-caption" value={typed} onChange={(e) => setTyped(e.target.value)} maxLength={300} disabled={readOnly} placeholder="Type a caption (e.g. [bell rings])" className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100" />
                    <Button type="submit" size="sm" disabled={readOnly || !typed.trim()}>Send</Button>
                  </form>
                  <button
                    type="button"
                    onClick={() => setAutoSpeakAlerts((v) => !v)}
                    aria-pressed={autoSpeakAlerts}
                    className={`w-full px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-between transition-colors ${autoSpeakAlerts ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300' : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'}`}
                  >
                    <span>🔊 Auto-read student signs aloud</span>
                    <span>{autoSpeakAlerts ? 'ON' : 'OFF'}</span>
                  </button>
                </section>

                <section className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 flex flex-col gap-2.5 shadow-lg shadow-black/20" aria-labelledby="audio-h">
                  <div className="flex items-center justify-between gap-2">
                    <h2 id="audio-h" className="text-xs font-bold uppercase tracking-wider text-slate-200">Live Teacher Audio</h2>
                    <span className="text-[11px] text-slate-400">Optional</span>
                  </div>
                  <p className="text-xs text-slate-400">Students must opt in to listen. Audio streams live and is not recorded.</p>
                  <Button
                    variant={classAudio.teacherStatus === 'on' ? 'danger' : 'secondary'}
                    size="sm"
                    onClick={classAudio.teacherStatus === 'on' ? classAudio.stopTeacherAudio : classAudio.startTeacherAudio}
                    aria-pressed={teacherAudioActive && teacherAudioOwned}
                    disabled={readOnly || !ws.connected || classAudio.teacherStatus === 'starting'}
                  >
                    {classAudio.teacherStatus === 'on' ? '■ Stop live audio' : classAudio.teacherStatus === 'starting' ? 'Starting live audio…' : '🔊 Enable live audio'}
                  </Button>
                  <p className="text-xs text-slate-300" role="status" aria-live="polite">
                    {classAudio.teacherStatus === 'on' && teacherAudioOwned ? `Sharing · ${classAudio.teacherListeningCount} ${classAudio.teacherListeningCount === 1 ? 'student' : 'students'} listening` : teacherAudioActive ? 'Another teacher device is sharing live audio.' : 'Live audio is off.'}
                  </p>
                  {classAudio.teacherError && <p role="alert" className="text-xs text-rose-300">{classAudio.teacherError}</p>}
                </section>
              </>
            ) : (
              <>
                {((audioListening && teacherAudioActive) || classAudio.playbackBlocked || classAudio.studentError) && (
                  <section className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 flex flex-col gap-2.5 shadow-lg shadow-black/20" aria-labelledby="listen-h">
                    <h2 id="listen-h" className="text-xs font-bold uppercase tracking-wider text-slate-200">Teacher Live Audio</h2>
                    <audio ref={classAudio.audioRef} autoPlay controls onPlay={classAudio.playbackStarted} className={audioListening && teacherAudioActive ? 'w-full' : 'hidden'} aria-label="Teacher live audio" />
                    {classAudio.playbackBlocked && <p role="status" className="text-xs text-amber-200">Playback was blocked. Press play in the audio controls to listen.</p>}
                    {classAudio.studentError && <p role="alert" className="text-xs text-rose-300">{classAudio.studentError}</p>}
                  </section>
                )}

                <section className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 shadow-lg shadow-black/20" aria-labelledby="tell-h">
                  <h2 id="tell-h" className="text-xs font-bold uppercase tracking-wider text-slate-200 mb-2.5">Quick Signals to Teacher</h2>
                  <div className="grid grid-cols-2 gap-2">
                    {REQUEST_BUTTONS.map(([kind, icon, label]) => (
                      <Button key={kind} variant="secondary" size="sm" disabled={readOnly} onClick={() => request(kind, label)}><span aria-hidden="true">{icon}</span> {label}</Button>
                    ))}
                  </div>
                </section>

                <SignInputPanel
                  ref={signPanelRef}
                  onSend={studentSend}
                  onRequest={(k) => request(k, k.replace('_', ' '))}
                  sendRaw={sendRaw}
                  lang={language}
                  disabled={readOnly}
                  hideTopControls
                  onStatusChange={setStudentMedia}
                />
              </>
            )}
          </div>

          {/* Room & Requests section */}
          <div className={`flex-col gap-4 ${mobileTab === 'room' ? 'flex' : 'hidden lg:flex'}`}>
            {isTeacher && (
              <section className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 shadow-lg shadow-black/20" aria-labelledby="req-h">
                <h2 id="req-h" className="text-xs font-bold uppercase tracking-wider text-slate-200 mb-2">Student Requests</h2>
                <ul className="divide-y divide-slate-800">
                  {REQUEST_BUTTONS.map(([kind, icon, label]) => (
                    <li key={kind} className="flex justify-between items-center py-1.5 text-xs sm:text-sm">
                      <span>{icon} {label}</span>
                      <b className="text-base text-emerald-300">{requests[kind] || 0}</b>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 shadow-lg shadow-black/20" aria-labelledby="room-h">
              <h2 id="room-h" className="text-xs font-bold uppercase tracking-wider text-slate-200 mb-2.5">In the room ({presence.length})</h2>
              <ul className="flex flex-wrap gap-1.5">
                {presence.map((p) => (
                  <li key={p.id ?? p.name} className="text-xs px-2.5 py-1 rounded-full bg-slate-800/90 border border-slate-700/80 text-slate-200">
                    {p.role === 'teacher' ? '🎓 ' : '🧑‍🎓 '}{p.name}
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      </div>

      <div role="status" aria-live="polite" className="text-xs text-emerald-300 min-h-[1.25rem]">{flash}</div>

      <Modal isOpen={confirmEnd} onClose={() => setConfirmEnd(false)} title="End this lecture?">
        <p className="text-sm text-slate-300 mb-4">Captions stop for everyone and the transcript is saved. This cannot be undone.</p>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setConfirmEnd(false)}>Keep teaching</Button>
          <Button variant="danger" onClick={endLecture} loading={ending}>End lecture</Button>
        </div>
      </Modal>

      {isTeacher && (
        <Modal isOpen={notificationsOpen} onClose={() => setNotificationsOpen(false)} title="Student notifications">
          {notifications.length === 0 ? (
            <p className="text-sm text-slate-400">Student messages and requests will appear here.</p>
          ) : (
            <ol className="space-y-2" aria-live="polite">
              {[...notifications].reverse().map((notification) => {
                const isRequest = notification.kind === 'request';
                const requestLabel = REQUEST_BUTTONS.find(([kind]) => kind === notification.request)?.[2];
                return (
                  <li key={notification.id} className={`rounded-xl border p-3 ${notification.read ? 'border-slate-700 bg-slate-950/60' : 'border-amber-500/70 bg-amber-950/20'}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-amber-200">
                        {isRequest ? `Student request · ${notification.speaker}` : `Student message · ${notification.speaker}`}
                        {!notification.read && <span className="ml-2 text-xs text-amber-300">New</span>}
                      </p>
                      <time className="text-xs text-slate-400" dateTime={new Date(notification.receivedAt).toISOString()}>
                        {new Date(notification.receivedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
                      </time>
                    </div>
                    <p className="mt-1 break-words text-sm text-white">
                      {isRequest ? requestLabel || 'Needs your attention' : notification.text}
                      {!isRequest && notification.source === 'sign' && <span className="ml-1 text-xs text-purple-300">(hand gesture)</span>}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Button size="sm" onClick={() => { mic.start(); setNotificationsOpen(false); }} disabled={readOnly}>🎙 Start mic to reply</Button>
                      <Button size="sm" variant="secondary" onClick={() => speakText(`${notification.speaker} says: ${isRequest ? requestLabel || 'Needs your attention' : notification.text}`, language)}>🔊 Speak</Button>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
          <div className="sticky bottom-0 bg-slate-900 pt-3 pb-1 mt-3 border-t border-slate-800 flex justify-end gap-2">
            {notifications.length > 0 && <Button size="sm" variant="secondary" onClick={ws.clearNotifications}>Clear history</Button>}
            <Button size="sm" onClick={() => setNotificationsOpen(false)}>Close</Button>
          </div>
        </Modal>
      )}

      <Modal isOpen={participantsOpen} onClose={() => setParticipantsOpen(false)} title={`Participants (${presence.length})`}>
        {presence.length === 0 ? (
          <p className="text-sm text-slate-400">No one is in the room yet.</p>
        ) : (
          <ul className="divide-y divide-slate-800">
            {presence.map((p) => {
              const sv = studentVideos[p.id];
              const camOn = p.role === 'student' ? Boolean(sv?.active) : (isTeacher ? teacherCam.active : teacherVideo.active);
              return (
                <li key={p.id ?? p.name} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-8 h-8 rounded-full bg-slate-800 border border-slate-700 text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0">
                      {initials(p.name)}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white truncate">{p.name}</p>
                      <p className="text-[11px] text-slate-400 capitalize">{p.role}</p>
                    </div>
                  </div>
                  <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border shrink-0 ${camOn ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300' : 'bg-slate-800 border-slate-700 text-slate-400'}`}>
                    {camOn ? 'Camera on' : 'Camera off'}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        <div className="flex justify-end pt-4">
          <Button variant="secondary" size="sm" onClick={() => setParticipantsOpen(false)}>Close</Button>
        </div>
      </Modal>

      <LiveControlDock
        isTeacher={isTeacher}
        readOnly={readOnly}
        presenceCount={presence.length}
        micOn={isTeacher ? micOn : studentMedia.micOn}
        micSupported={isTeacher ? browserMic.supported : studentMedia.micSupported}
        onToggleMic={() => {
          if (isTeacher) { if (micOn) mic.stop(); else mic.start(); }
          else {
            if (!studentMedia.micOn) setMobileTab('controls');
            signPanelRef.current?.toggleMic();
          }
        }}
        camOn={isTeacher ? teacherCam.isCamera : studentMedia.camOn}
        camBusy={isTeacher ? teacherCam.status === 'starting' : studentMedia.camBusy}
        onToggleCam={() => {
          if (isTeacher) { if (teacherCam.isCamera) teacherCam.stop(); else teacherCam.start(); }
          else {
            if (!studentMedia.camOn) setMobileTab('controls');
            signPanelRef.current?.toggleCam();
          }
        }}
        screenOn={teacherCam.isScreen}
        onToggleScreen={teacherCam.isScreen ? teacherCam.stop : teacherCam.startScreen}
        audioOn={audioListening}
        audioAvailable={teacherAudioActive}
        onToggleAudio={() => classAudio.listen(!audioListening)}
        cueAlertsOn={cueAlertsEnabled}
        onToggleCueAlerts={() => setCueAlertsEnabled((v) => !v)}
        unreadAlerts={unreadNotifications}
        onToggleAlerts={() => {
          const opening = !notificationsOpen;
          setNotificationsOpen(opening);
          if (opening) {
            ws.markNotificationsRead();
            setTimeout(() => notificationsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
          }
        }}
        focusMode={focusMode}
        onToggleFocus={toggleFocusMode}
        onOpenStage={() => {
          setMobileTab('stage');
          setTimeout(() => captionsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
        }}
        onOpenControls={() => {
          setMobileTab('controls');
          setTimeout(() => controlsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
        }}
        onOpenRoom={() => setParticipantsOpen(true)}
        onEndOrLeave={() => (isTeacher ? setConfirmEnd(true) : navigate(`/classrooms/${id}`))}
      />
    </div>
  );
}
