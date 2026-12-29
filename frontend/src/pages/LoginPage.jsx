import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { loginSchema } from '../schemas/auth.schema';
import { Input } from '../components/common/Input';
import { Button } from '../components/common/Button';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [formData, setFormData] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [loading, setLoading] = useState(false);

  function handleChange(e) {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: '' }));
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setServerError('');

    const result = loginSchema.safeParse(formData);
    if (!result.success) {
      const fieldErrors = {};
      result.error.issues.forEach((err) => {
        fieldErrors[err.path[0]] = err.message;
      });
      setErrors(fieldErrors);
      return;
    }

    setLoading(true);
    try {
      await login(formData.email, formData.password);
      navigate('/dashboard');
    } catch (err) {
      setServerError(err.message || 'Login failed. Please verify your credentials.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-[calc(100vh-12rem)] flex items-center justify-center py-6 sm:py-10">
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-center">
        {/* Left info / hero */}
        <section className="lg:col-span-6 flex flex-col gap-5 text-center lg:text-left px-2">
          <div className="inline-flex items-center gap-2 self-center lg:self-start px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 text-xs font-semibold">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" aria-hidden="true" />
            Sign Language &amp; Speech-to-Text Classroom Assistant
          </div>
          <h1 className="text-3xl sm:text-4xl font-black text-white tracking-tight leading-tight">
            Every Word. Every Gesture.{' '}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 to-teal-300">
              Every Student Included.
            </span>
          </h1>
          <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-xl mx-auto lg:mx-0">
            EchoClass AI brings live speech captions, teacher video with real-time subtitles, and camera-based hand gesture recognition together in one classroom.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-3 text-left max-w-xl mx-auto lg:mx-0 w-full">
            {[
              ['🎙️', 'Live Speech Captions', 'Instant subtitles below teacher video & in the caption stream.'],
              ['🤟', 'Sign Gesture Alerts', 'Students communicate via camera hand gestures or quick phrases.'],
              ['📝', 'Searchable Transcripts', 'Download PDF transcripts and review study notes after class.']
            ].map(([icon, title, desc]) => (
              <div key={title} className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800/80 flex items-start gap-3">
                <span className="text-xl shrink-0" aria-hidden="true">{icon}</span>
                <div>
                  <h2 className="text-xs font-bold text-white">{title}</h2>
                  <p className="text-xs text-slate-400 mt-0.5">{desc}</p>
                </div>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3 text-xs text-slate-400">
            <span>Want to test without an account?</span>
            <Link to="/demo" className="text-emerald-300 font-semibold hover:underline">Try interactive demo →</Link>
          </div>
        </section>

        {/* Right sign-in card */}
        <div className="lg:col-span-6 flex justify-center">
          <div className="w-full max-w-md bg-slate-900/90 border border-slate-800 rounded-2xl p-6 sm:p-8 shadow-2xl shadow-black/40 backdrop-blur-sm">
            <div className="text-center mb-6">
              <span className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 inline-flex items-center justify-center font-black text-white text-2xl shadow-lg shadow-emerald-950/50 mb-3">
                E
              </span>
              <h2 className="text-2xl font-extrabold text-white tracking-tight">Sign in to EchoClass</h2>
              <p className="text-sm text-slate-400 mt-1">Access your classrooms, live captions, and transcripts</p>
            </div>

            {serverError && (
              <div role="alert" className="mb-5 p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm font-medium flex items-center gap-2">
                <span aria-hidden="true">⚠️</span>
                <span>{serverError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
              <Input
                label="Email Address"
                name="email"
                type="email"
                placeholder="yourname@gmail.com"
                value={formData.email}
                onChange={handleChange}
                error={errors.email}
                required
                autoComplete="email"
              />

              <Input
                label="Password"
                name="password"
                type="password"
                placeholder="••••••••"
                value={formData.password}
                onChange={handleChange}
                error={errors.password}
                required
                autoComplete="current-password"
              />

              <Button type="submit" variant="primary" size="lg" loading={loading} className="w-full mt-2 font-bold">
                Sign In
              </Button>
            </form>

            <div className="mt-6 pt-5 border-t border-slate-800 text-center text-sm text-slate-400">
              New to EchoClass?{' '}
              <Link to="/register" className="text-emerald-400 font-semibold hover:underline">
                Create an account
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
