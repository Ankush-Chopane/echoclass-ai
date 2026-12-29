import { useState, useEffect, useRef, useCallback } from 'react';

/**
 * Browser speech recognition (Web Speech API: Chrome, Edge, Safari; not Firefox).
 * Unlike a naive auto-restart loop it: keeps callbacks in refs (so re-renders never recreate the recogniser),
 * warms up microphone permission on mobile browsers, creates a fresh instance on restart (fixes Android Chrome / iOS Safari),
 * stops on permission errors, retries network errors a few times, gives up if the engine restarts in a tight loop,
 * and drops a final result that repeats within 1.5 s (seen on Android Chrome).
 */
function getRecognitionCtor() {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

export const speechSupported = Boolean(getRecognitionCtor());

const MESSAGES = {
  'not-allowed': 'Microphone permission is blocked. Allow the microphone in your browser settings/address bar, then press Start again.',
  'service-not-allowed': 'The browser’s speech service is not allowed on this page (it needs HTTPS or localhost).',
  'audio-capture': 'No microphone was found, or it is being used by another app.',
  'language-not-supported': 'This browser does not support that speaking language. Choose English or Hindi.',
  network: 'The browser’s speech service could not be reached (it needs an internet connection).'
};

export function useSpeechRecognition({ lang = 'en-IN', onInterim, onFinal } = {}) {
  const [state, setState] = useState('off');      // off | starting | listening | retrying | blocked | error
  const [message, setMessage] = useState('');
  const cb = useRef({ onInterim, onFinal }); cb.current = { onInterim, onFinal };
  const rec = useRef(null);
  const want = useRef(false);
  const restarts = useRef([]);
  const netRetries = useRef(0);
  const lastFinal = useRef({ text: '', at: 0 });
  const langRef = useRef(lang); langRef.current = lang;
  const restartTimer = useRef(null);

  const teardown = useCallback(() => {
    want.current = false;
    if (restartTimer.current) { clearTimeout(restartTimer.current); restartTimer.current = null; }
    const r = rec.current; rec.current = null;
    if (r) { r.onend = r.onerror = r.onresult = r.onstart = null; try { r.abort(); } catch { /* not started */ } }
  }, []);

  const begin = useCallback(() => {
    const Recognition = getRecognitionCtor();
    if (!Recognition || !want.current) return;

    const r = new Recognition();
    r.continuous = true;
    r.interimResults = true;
    r.lang = langRef.current;
    r.maxAlternatives = 1;

    r.onstart = () => { setState('listening'); setMessage(''); netRetries.current = 0; };
    r.onresult = (ev) => {
      let interim = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const res = ev.results[i], text = (res[0]?.transcript || '').trim();
        if (!text) continue;
        if (res.isFinal) {
          const now = Date.now();
          if (text === lastFinal.current.text && now - lastFinal.current.at < 1500) continue;
          lastFinal.current = { text, at: now };
          cb.current.onFinal?.(text);
        } else interim += (interim ? ' ' : '') + text;
      }
      cb.current.onInterim?.(interim);
    };
    r.onerror = (ev) => {
      if (ev.error === 'no-speech' || ev.error === 'aborted') return;       // normal pauses
      if (ev.error === 'network' && netRetries.current < 5) {
        netRetries.current += 1;
        setState('retrying');
        setMessage(MESSAGES.network + ` Retrying (${netRetries.current}/5)…`);
        return;
      }
      want.current = false;
      setState(ev.error === 'not-allowed' || ev.error === 'service-not-allowed' ? 'blocked' : 'error');
      setMessage(MESSAGES[ev.error] || `Speech recognition stopped (${ev.error}).`);
    };
    r.onend = () => {
      cb.current.onInterim?.('');
      if (rec.current !== r) return;
      rec.current = null;
      if (!want.current) { setState((s) => (s === 'blocked' || s === 'error' ? s : 'off')); return; }
      const now = Date.now();
      restarts.current = restarts.current.filter((t) => now - t < 15_000).concat(now);
      if (restarts.current.length > 6) {
        want.current = false;
        setState('error');
        setMessage('Speech recognition keeps stopping, so it was switched off. Check the microphone, then press Start again.');
        return;
      }
      // Create a fresh Recognition instance on restart (reusing the same instance breaks on Android Chrome & iOS Safari).
      restartTimer.current = setTimeout(() => {
        if (want.current) begin();
      }, netRetries.current ? 1500 : 300);
    };

    rec.current = r;
    try {
      r.start();
    } catch (e) {
      want.current = false;
      rec.current = null;
      setState('error');
      setMessage('Could not start speech recognition: ' + (e?.message || 'unknown error'));
    }
  }, []);

  const start = useCallback(async () => {
    if (typeof window !== 'undefined' && window.isSecureContext === false) {
      setState('blocked');
      setMessage('Microphone requires HTTPS (or localhost). Open the https:// Vercel link on your phone.');
      return;
    }
    const Recognition = getRecognitionCtor();
    if (!Recognition) {
      setState('error');
      setMessage('This browser has no speech recognition. On mobile, use Chrome (Android) or Safari (iOS), or type captions.');
      return;
    }

    teardown();
    want.current = true;
    restarts.current = [];
    netRetries.current = 0;
    setState('starting');
    setMessage('');

    // Warm up mic permission via getUserMedia on mobile browsers before starting Web Speech API.
    if (navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((t) => t.stop());
      } catch (e) {
        if (!want.current) return;
        want.current = false;
        const name = e?.name || '';
        setState(name === 'NotAllowedError' || name === 'SecurityError' ? 'blocked' : 'error');
        setMessage(
          name === 'NotAllowedError' || name === 'SecurityError'
            ? MESSAGES['not-allowed']
            : name === 'NotFoundError' || name === 'OverconstrainedError'
              ? 'No microphone was found on this device.'
              : name === 'NotReadableError'
                ? 'The microphone is already in use by another app.'
                : `Could not access microphone (${name || 'error'}).`
        );
        return;
      }
    }

    if (want.current) begin();
  }, [begin, teardown]);

  const stop = useCallback(() => { teardown(); setState('off'); setMessage(''); cb.current.onInterim?.(''); }, [teardown]);

  // Changing the language while listening restarts the recogniser with the new language.
  useEffect(() => { if (want.current) { teardown(); want.current = true; restarts.current = []; begin(); } }, [lang, begin, teardown]);
  useEffect(() => teardown, [teardown]);

  return { supported: Boolean(getRecognitionCtor()), state, message, listening: state === 'listening' || state === 'starting' || state === 'retrying', start, stop };
}
