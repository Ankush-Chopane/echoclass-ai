import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { useAccessibility } from '../../hooks/useAccessibility';
import { Modal } from './Modal';
import { Button } from './Button';
import { StatusBadge } from './StatusBadge';

export function Navbar() {
  const { user, isAuthenticated, logout } = useAuth();
  const { theme, setTheme, captionSize, setCaptionSize, focusMode, toggleFocusMode } = useAccessibility();
  const [isA11yOpen, setIsA11yOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  function handleLogout() {
    setMobileMenuOpen(false);
    logout();
    navigate('/login');
  }

  if (focusMode) {
    return (
      <div className="fixed top-3 right-3 z-50">
        <Button variant="secondary" size="sm" onClick={toggleFocusMode} className="shadow-lg">
          Exit Focus Mode
        </Button>
      </div>
    );
  }

  const navLinkClass = (path) => {
    const active = location.pathname === path || (path !== '/' && location.pathname.startsWith(path));
    return `px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors ${
      active
        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
        : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
    }`;
  };

  return (
    <>
      <header className="sticky top-0 z-40 w-full border-b border-slate-800/80 bg-slate-950/85 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-4 sm:gap-6">
            <Link to="/" className="flex items-center gap-2.5 group" onClick={() => setMobileMenuOpen(false)}>
              <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center font-black text-white text-lg shadow-md shadow-emerald-950/50 group-hover:scale-105 transition-transform">
                E
              </span>
              <span className="flex flex-col leading-none">
                <span className="font-extrabold text-lg tracking-tight text-white flex items-center gap-1.5">
                  EchoClass <span className="text-emerald-300 font-bold text-[11px] px-1.5 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30">AI</span>
                </span>
                <span className="hidden lg:block text-[10px] text-slate-400 font-medium mt-0.5">Sign Language &amp; Speech-to-Text Assistant</span>
              </span>
            </Link>

            <nav aria-label="Main" className="hidden sm:flex items-center gap-1.5">
              {isAuthenticated && <Link to="/dashboard" className={navLinkClass('/dashboard')}>Dashboard</Link>}
              {isAuthenticated && <Link to="/account" className={navLinkClass('/account')}>Account</Link>}
            </nav>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setIsA11yOpen(true)}
              className="px-2.5 py-2 text-slate-200 hover:text-white hover:bg-slate-800/80 rounded-xl transition-colors flex items-center gap-1.5 text-xs font-semibold border border-slate-700/70"
              title="Settings"
              aria-label="Open settings"
            >
              <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.9" viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="12" cy="12" r="3" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 11-4 0v-.09a1.65 1.65 0 00-1-1.51 1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 11-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 110-4h.09a1.65 1.65 0 001.51-1 1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 112.83-2.83l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 114 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 112.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9a1.65 1.65 0 001.51 1H21a2 2 0 110 4h-.09a1.65 1.65 0 00-1.51 1z" />
              </svg>
              <span className="hidden md:inline">Settings</span>
            </button>

            {isAuthenticated ? (
              <div className="hidden sm:flex items-center gap-3 pl-2 border-l border-slate-800">
                <div className="flex flex-col text-right leading-tight">
                  <span className="text-sm font-semibold text-slate-100">{user.name}</span>
                  <div className="flex justify-end mt-0.5">
                    <StatusBadge status={user.role} label={user.role} />
                  </div>
                </div>
                <Button variant="ghost" size="sm" onClick={handleLogout}>
                  Sign Out
                </Button>
              </div>
            ) : (
              <div className="hidden sm:flex items-center gap-2">
                <Link to="/login">
                  <Button variant="ghost" size="sm">Sign In</Button>
                </Link>
                <Link to="/register">
                  <Button variant="primary" size="sm">Get Started</Button>
                </Link>
              </div>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((o) => !o)}
              className="sm:hidden p-2 rounded-xl border border-slate-700/70 text-slate-200 hover:bg-slate-800"
              aria-expanded={mobileMenuOpen}
              aria-label="Toggle navigation menu"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                {mobileMenuOpen
                  ? <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                  : <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h16" />}
              </svg>
            </button>
          </div>
        </div>

        {/* Mobile dropdown menu */}
        {mobileMenuOpen && (
          <nav aria-label="Mobile navigation" className="sm:hidden border-t border-slate-800 bg-slate-950/95 px-4 py-3 flex flex-col gap-2 animate-fade-in">
            {isAuthenticated && (
              <div className="flex items-center justify-between pb-2 mb-1 border-b border-slate-800">
                <span className="text-sm font-bold text-white">{user.name}</span>
                <StatusBadge status={user.role} label={user.role} />
              </div>
            )}
            {isAuthenticated && <Link to="/dashboard" className={navLinkClass('/dashboard')} onClick={() => setMobileMenuOpen(false)}>Dashboard</Link>}
            {isAuthenticated && <Link to="/account" className={navLinkClass('/account')} onClick={() => setMobileMenuOpen(false)}>Account</Link>}
            {isAuthenticated ? (
              <Button variant="danger" size="sm" onClick={handleLogout} className="mt-1 w-full">Sign Out</Button>
            ) : (
              <div className="grid grid-cols-2 gap-2 mt-1">
                <Link to="/login" onClick={() => setMobileMenuOpen(false)}><Button variant="secondary" size="sm" className="w-full">Sign In</Button></Link>
                <Link to="/register" onClick={() => setMobileMenuOpen(false)}><Button variant="primary" size="sm" className="w-full">Get Started</Button></Link>
              </div>
            )}
          </nav>
        )}
      </header>

      {/* Accessibility & Themes Modal */}
      <Modal
        isOpen={isA11yOpen}
        onClose={() => setIsA11yOpen(false)}
        title="Accessibility & Display Controls"
      >
        <div className="flex flex-col gap-5">
          <div>
            <label className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2 block">
              Color Theme
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              {[
                { id: 'dark', label: 'Dark Studio', desc: 'Sleek dark mode' },
                { id: 'high-contrast', label: 'High Contrast', desc: 'Yellow on black' },
                { id: 'light', label: 'Light Daylight', desc: 'Clean daylight' },
                { id: 'solarized', label: 'Solarized', desc: 'Warm sepia' }
              ].map((t) => (
                <button
                  type="button"
                  key={t.id}
                  onClick={() => setTheme(t.id)}
                  className={`p-3 rounded-xl border text-left transition-all ${
                    theme === t.id
                      ? 'border-emerald-500 bg-emerald-500/15 font-bold'
                      : 'border-slate-800 bg-slate-800/40 hover:border-slate-700'
                  }`}
                >
                  <div className="text-sm text-slate-100">{t.label}</div>
                  <div className="text-xs text-slate-400 font-normal">{t.desc}</div>
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex justify-between items-center mb-1">
              <label htmlFor="caption-size-slider" className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Live Caption Size
              </label>
              <span className="text-sm font-bold text-emerald-400">{captionSize}px</span>
            </div>
            <input
              id="caption-size-slider"
              type="range"
              min="18"
              max="64"
              step="2"
              value={captionSize}
              onChange={(e) => setCaptionSize(Number(e.target.value))}
              className="w-full accent-emerald-500"
            />
            <div className="mt-2 p-3 bg-slate-950 rounded-xl border border-slate-800 text-center">
              <span style={{ fontSize: `${captionSize}px`, lineHeight: 1.3 }} className="font-semibold">
                Sample live caption preview
              </span>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-800 flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-slate-200">Focus Mode</div>
              <div className="text-xs text-slate-400">Hides navbar during class for distraction-free captions</div>
            </div>
            <Button
              variant={focusMode ? 'primary' : 'secondary'}
              size="sm"
              onClick={toggleFocusMode}
            >
              {focusMode ? 'Enabled' : 'Enable'}
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
