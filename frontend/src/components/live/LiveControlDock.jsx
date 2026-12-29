import React from 'react';

function DockButton({ icon, label, onClick, active = false, danger = false, disabled = false, badge = 0, title, ariaPressed }) {
  const tone = danger
    ? 'text-rose-400 hover:bg-rose-500/15 hover:text-rose-300'
    : active
      ? 'text-emerald-400 hover:bg-emerald-500/15 hover:text-emerald-300'
      : 'text-slate-200 hover:bg-slate-800/80 hover:text-white';

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title || label}
      aria-label={title || label}
      aria-pressed={ariaPressed}
      className={`relative flex flex-col items-center justify-center min-w-[3.4rem] sm:min-w-[4.5rem] px-2 py-1.5 rounded-xl transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${tone}`}
    >
      <span className="relative flex items-center justify-center w-6 h-6">
        {icon}
        {badge > 0 && (
          <span className="absolute -top-1.5 -right-2.5 min-w-[1.1rem] h-[1.1rem] px-1 rounded-full bg-amber-500 text-slate-950 text-[10px] font-black flex items-center justify-center leading-none">
            {badge > 99 ? '99+' : badge}
          </span>
        )}
      </span>
      <span className="text-[10px] sm:text-[11px] font-semibold mt-0.5 leading-none whitespace-nowrap">{label}</span>
    </button>
  );
}

const MicIcon = ({ on }) => (
  on ? (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.9" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path strokeLinecap="round" d="M5 11a7 7 0 0014 0M12 18v3M8 21h8" />
    </svg>
  ) : (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.9" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" d="M9 9v2a3 3 0 005.12 2.12M15 9.34V6a3 3 0 00-5.94-.6M19 11a7 7 0 01-1.31 4.08M5 11a7 7 0 007 7m0 0v3m-4 0h8M3 3l18 18" />
    </svg>
  )
);

const VideoIcon = ({ on }) => (
  on ? (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.9" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3" y="6" width="13" height="12" rx="2" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M16 10l5-3v10l-5-3z" />
    </svg>
  ) : (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.9" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M16 10l5-3v10l-5-3M3 3l18 18M10.66 6H14a2 2 0 012 2v2.34m0 3.32V16a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h1.34" />
    </svg>
  )
);

const UsersIcon = () => (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.9" viewBox="0 0 24 24" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M17 20v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2M9 11a4 4 0 100-8 4 4 0 000 8zm14 9v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" />
  </svg>
);

const CaptionsIcon = () => (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.9" viewBox="0 0 24 24" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" />
  </svg>
);

const ShareIcon = () => (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.9" viewBox="0 0 24 24" aria-hidden="true">
    <rect x="3" y="4" width="18" height="13" rx="2" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 13V8m0 0l-2.5 2.5M12 8l2.5 2.5M8 21h8" />
  </svg>
);

const BellIcon = () => (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.9" viewBox="0 0 24 24" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 01-3.46 0" />
  </svg>
);

const HandIcon = () => (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.9" viewBox="0 0 24 24" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M18 11V6a2 2 0 00-4 0v4M14 10V4a2 2 0 00-4 0v6M10 10.5V6a2 2 0 00-4 0v8l-1.3-1.3a2 2 0 00-2.83 2.83l4.24 4.24A6 6 0 0010.35 21H14a6 6 0 006-6v-4a2 2 0 00-2-2z" />
  </svg>
);

const FocusIcon = () => (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.9" viewBox="0 0 24 24" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M8 3H5a2 2 0 00-2 2v3m18 0V5a2 2 0 00-2-2h-3m0 18h3a2 2 0 002-2v-3M3 16v3a2 2 0 002 2h3" />
  </svg>
);

const EndIcon = () => (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 2l7 4v12l-7 4-7-4V6l7-4zM9.5 9.5l5 5m0-5l-5 5" />
  </svg>
);

const VolumeIcon = ({ on }) => (
  on ? (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.9" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M11 5L6 9H2v6h4l5 4V5zM15.54 8.46a5 5 0 010 7.07M19.07 4.93a10 10 0 010 14.14" />
    </svg>
  ) : (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.9" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M11 5L6 9H2v6h4l5 4V5zM23 9l-6 6M17 9l6 6" />
    </svg>
  )
);

/**
 * Zoom-style fixed bottom meeting control dock for EchoClass AI live classrooms.
 * Adapts cleanly for both Teachers and Students across mobile and desktop screens.
 */
export function LiveControlDock({
  isTeacher,
  readOnly,
  presenceCount,
  micOn,
  micSupported,
  onToggleMic,
  camOn,
  camBusy,
  onToggleCam,
  screenOn,
  onToggleScreen,
  audioOn,
  audioAvailable,
  onToggleAudio,
  cueAlertsOn,
  onToggleCueAlerts,
  unreadAlerts,
  onToggleAlerts,
  focusMode,
  onToggleFocus,
  onOpenStage,
  onOpenControls,
  onOpenRoom,
  onEndOrLeave,
}) {
  return (
    <nav
      aria-label="Live classroom controls"
      className="fixed bottom-0 inset-x-0 z-40 border-t border-slate-800/90 bg-slate-950/95 backdrop-blur-md shadow-[0_-8px_30px_rgba(0,0,0,0.45)]"
    >
      <div className="max-w-7xl mx-auto px-2 sm:px-6 h-[4.25rem] flex items-center justify-between gap-1">
        {/* Left: Primary Media Controls */}
        <div className="flex items-center gap-0.5 sm:gap-1.5">
          {isTeacher ? (
            <>
              <DockButton
                icon={<MicIcon on={micOn} />}
                label={micOn ? 'Mic On' : 'Mic Off'}
                active={micOn}
                danger={!micOn}
                disabled={readOnly || !micSupported}
                onClick={onToggleMic}
                ariaPressed={micOn}
                title={micOn ? 'Stop microphone' : 'Start microphone'}
              />
              <DockButton
                icon={<VideoIcon on={camOn} />}
                label={camOn ? 'Video On' : 'Video'}
                active={camOn}
                danger={!camOn}
                disabled={readOnly || camBusy}
                onClick={onToggleCam}
                ariaPressed={camOn}
                title={camOn ? 'Turn off video' : 'Turn on video'}
              />
            </>
          ) : (
            <>
              <DockButton
                icon={<VolumeIcon on={audioOn} />}
                label={audioOn ? 'Listening' : 'Audio'}
                active={audioOn}
                disabled={readOnly || (!audioOn && !audioAvailable)}
                onClick={onToggleAudio}
                ariaPressed={audioOn}
                title={audioOn ? 'Mute teacher audio' : audioAvailable ? 'Listen to teacher audio' : 'Teacher audio is off'}
              />
              <DockButton
                icon={<BellIcon />}
                label="Cues"
                active={cueAlertsOn}
                onClick={onToggleCueAlerts}
                ariaPressed={cueAlertsOn}
                title={cueAlertsOn ? 'Disable cue flash/vibration alerts' : 'Enable cue flash/vibration alerts'}
              />
            </>
          )}
        </div>

        {/* Center: Navigation & Actions */}
        <div className="flex items-center gap-0.5 sm:gap-2">
          <DockButton
            icon={<UsersIcon />}
            label="Participants"
            badge={presenceCount}
            onClick={onOpenRoom}
            title={`Participants (${presenceCount})`}
          />
          <DockButton
            icon={<CaptionsIcon />}
            label="Captions"
            onClick={onOpenStage}
            title="Show live captions"
          />
          {isTeacher ? (
            <>
              <DockButton
                icon={<ShareIcon />}
                label={screenOn ? 'Stop' : 'Share'}
                active={screenOn}
                disabled={readOnly || camBusy}
                onClick={onToggleScreen}
                ariaPressed={screenOn}
                title={screenOn ? 'Stop screen sharing' : 'Share screen (slides / PDF)'}
              />
              <DockButton
                icon={<BellIcon />}
                label="Alerts"
                badge={unreadAlerts}
                onClick={onToggleAlerts}
                title="Student notifications"
              />
            </>
          ) : (
            <DockButton
              icon={<HandIcon />}
              label="Sign"
              onClick={onOpenControls}
              title="Open sign camera & quick phrases"
            />
          )}
          <div className="hidden sm:block">
            <DockButton
              icon={<FocusIcon />}
              label={focusMode ? 'Exit' : 'Focus'}
              active={focusMode}
              onClick={onToggleFocus}
              title="Toggle Focus Mode"
            />
          </div>
        </div>

        {/* Right: End / Leave */}
        <div className="flex items-center">
          <DockButton
            icon={<EndIcon />}
            label={isTeacher ? 'End' : 'Leave'}
            danger
            disabled={isTeacher && readOnly}
            onClick={onEndOrLeave}
            title={isTeacher ? 'End lecture and save transcript' : 'Leave class'}
          />
        </div>
      </div>
    </nav>
  );
}
