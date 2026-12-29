import React from 'react';
import Gestures from '@echoclass/shared/gestures';
import { SUPPORTED_GESTURES } from '@echoclass/shared/constants';
import { Modal } from './Modal';
import { Button } from './Button';

/**
 * Onboarding / reference modal showing all 12 supported camera hand gestures.
 * Shown automatically once when a student first lands on the Dashboard, and
 * accessible anytime via the "Sign Guide" button.
 */
export function SignGuideModal({ isOpen, onClose, firstTime = false }) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={firstTime ? 'Welcome! Hand Signs You Can Use' : 'Supported Hand Sign Guide'}
      maxWidth="max-w-2xl"
    >
      <div className="flex flex-col gap-3.5">
        <p className="text-xs sm:text-sm text-slate-300">
          In any live classroom, turn on your camera and hold one of these <strong className="text-emerald-300">{SUPPORTED_GESTURES.length} hand poses</strong> steady for about a second. EchoClass sends its phrase straight to your teacher as a pop-up alert.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
          {SUPPORTED_GESTURES.map((g) => (
            <div
              key={g.id}
              className="p-2.5 sm:p-3 rounded-xl bg-slate-950/80 border border-slate-800 flex items-center gap-2.5"
            >
              <span className="text-2xl shrink-0" aria-hidden="true">{g.icon}</span>
              <div className="min-w-0">
                <div className="text-xs font-bold text-white leading-snug">{g.phrase}</div>
                <div className="text-[11px] text-slate-400 leading-tight">Pose: {g.label}</div>
              </div>
            </div>
          ))}
        </div>

        <div className="p-3 rounded-xl bg-emerald-950/30 border border-emerald-500/30 text-xs text-slate-300 space-y-1">
          <p className="font-semibold text-emerald-300">Tips for best recognition</p>
          <p>• Keep your hand clearly visible inside the camera frame with good lighting.</p>
          <p>• No camera? You can tap any sign as a shortcut or use <strong>1-Tap Quick Phrases</strong> and typing.</p>
        </div>

        <p className="text-[11px] text-slate-400">{Gestures.CONTEXT}</p>

        <div className="sticky bottom-0 bg-slate-900 pt-3 pb-1 border-t border-slate-800 flex justify-end">
          <Button onClick={onClose} className="w-full sm:w-auto font-bold">
            {firstTime ? 'Got it, let’s start!' : 'Close'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
