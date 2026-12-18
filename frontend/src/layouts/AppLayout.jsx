import React from 'react';
import { Outlet } from 'react-router-dom';
import { Navbar } from '../components/common/Navbar';

export function AppLayout() {
  return (
    <div className="ec-shell min-h-screen flex flex-col bg-slate-950 bg-[radial-gradient(ellipse_at_top,_rgba(16,185,129,0.08),transparent_55%)] text-slate-100 font-sans">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:bg-emerald-600 focus:text-white focus:px-4 focus:py-2 focus:rounded-xl focus:shadow-lg"
      >
        Skip to main content
      </a>
      <Navbar />
      <main id="main" tabIndex={-1} className="flex-1 w-full max-w-7xl mx-auto px-3 sm:px-6 py-5 sm:py-7">
        <Outlet />
      </main>
      <footer className="border-t border-slate-800/70 py-5 text-center text-xs text-slate-400">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span className="font-semibold text-slate-300">EchoClass AI — Sign Language &amp; Speech-to-Text Classroom Assistant</span>
          <span className="text-[11px] text-slate-500">Speech &amp; gesture recognition can make mistakes; they do not replace professional interpreters or captioners.</span>
        </div>
      </footer>
    </div>
  );
}
