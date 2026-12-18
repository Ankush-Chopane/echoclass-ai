import { useState, useRef, useCallback, useEffect } from 'react';

const MAX_FRAME_LEN = 58000;

/**
 * Teacher camera & screen-share broadcaster: captures webcam or display locally
 * and relays adaptive JPEG frames over the classroom WebSocket so students see
 * teacher video or shared slides reliably on LAN and cloud deployments.
 */
export function useTeacherVideo({ sendRaw }) {
  const [status, setStatus] = useState('off'); // off | starting | on | error
  const [mode, setMode] = useState('camera');  // camera | screen
  const [error, setError] = useState('');
  const videoRef = useRef(null);
  const stateRef = useRef({ stream: null, timer: null, canvas: null, running: false, mode: 'camera' });
  const sendRef = useRef(sendRaw);
  sendRef.current = sendRaw;

  const stop = useCallback((notify = true) => {
    const s = stateRef.current;
    const wasRunning = s.running;
    s.running = false;
    if (s.timer) { clearInterval(s.timer); s.timer = null; }
    if (s.stream) { s.stream.getTracks().forEach((t) => t.stop()); s.stream = null; }
    if (videoRef.current) videoRef.current.srcObject = null;
    if (notify && wasRunning) sendRef.current?.({ type: 'video_state', active: false, mode: null });
    setStatus('off');
  }, []);

  const beginStream = useCallback(async (nextMode) => {
    const isScreen = nextMode === 'screen';
    if (stateRef.current.running) stop(false);
    setError('');
    setMode(nextMode);
    setStatus('starting');

    if (isScreen && !navigator.mediaDevices?.getDisplayMedia) {
      setError('Screen sharing is not supported in this browser. Try Chrome, Edge, or Firefox on a laptop/desktop.');
      setStatus('error');
      return;
    }
    if (!isScreen && !navigator.mediaDevices?.getUserMedia) {
      setError('Camera access requires HTTPS (or localhost) in a modern browser.');
      setStatus('error');
      return;
    }

    let stream;
    try {
      stream = isScreen
        ? await navigator.mediaDevices.getDisplayMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 5, max: 10 } },
          audio: false,
        })
        : await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 640 }, height: { ideal: 360 }, facingMode: 'user' },
          audio: false,
        });
    } catch (e) {
      if (isScreen && (e.name === 'NotAllowedError' || e.name === 'AbortError')) {
        // User cancelled the screen picker — return quietly to 'off'
        setStatus('off');
        return;
      }
      const msg = isScreen
        ? `Could not start screen sharing (${e.name || 'error'}).`
        : e.name === 'NotAllowedError' || e.name === 'SecurityError' ? 'Camera permission was blocked. Allow camera access in your browser bar.'
        : e.name === 'NotFoundError' || e.name === 'OverconstrainedError' ? 'No camera was found on this device.'
        : e.name === 'NotReadableError' ? 'The camera is already in use by another application.'
        : `Could not start camera (${e.name || 'error'}).`;
      setError(msg);
      setStatus('error');
      return;
    }

    const s = stateRef.current;
    s.stream = stream;
    s.running = true;
    s.mode = nextMode;
    stream.getVideoTracks()[0]?.addEventListener('ended', () => stop(true));

    const video = videoRef.current;
    if (video) {
      video.srcObject = stream;
      try { await video.play(); } catch { /* ignore autoplay race */ }
    }

    if (!s.canvas) s.canvas = document.createElement('canvas');
    s.canvas.width = isScreen ? 800 : 480;
    s.canvas.height = isScreen ? 450 : 270;
    const ctx = s.canvas.getContext('2d');

    sendRef.current?.({ type: 'video_state', active: true, mode: nextMode });
    setStatus('on');

    const encodeFrame = () => {
      const target = videoRef.current;
      if (!s.running || !target || target.readyState < 2) return;
      try {
        ctx.drawImage(target, 0, 0, s.canvas.width, s.canvas.height);
        const qualities = isScreen ? [0.58, 0.45, 0.34] : [0.55, 0.42];
        for (const q of qualities) {
          const data = s.canvas.toDataURL('image/jpeg', q);
          if (data.length <= MAX_FRAME_LEN) {
            sendRef.current?.({ type: 'video_frame', mode: nextMode, data });
            break;
          }
        }
      } catch { /* skip bad frame */ }
    };

    encodeFrame();
    s.timer = setInterval(encodeFrame, isScreen ? 350 : 100);
  }, [stop]);

  const start = useCallback(() => beginStream('camera'), [beginStream]);
  const startScreen = useCallback(() => beginStream('screen'), [beginStream]);

  useEffect(() => () => stop(true), [stop]);

  return {
    videoRef,
    status,
    mode,
    active: status === 'on',
    isScreen: status === 'on' && mode === 'screen',
    isCamera: status === 'on' && mode === 'camera',
    error,
    start,
    startScreen,
    stop: () => stop(true),
  };
}
