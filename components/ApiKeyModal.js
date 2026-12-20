'use client';

import { useId, useRef, useState } from 'react';
import { getCommonCopy, getLocaleConfig } from '@/lib/locales';
import { validateApiKey } from './apiKeyValidation.mjs';

export default function ApiKeyModal({ onSave, onClose, overlay = false, title, subtitle, locale = 'en' }) {
  const inputId = useId();
  const inputRef = useRef(null);
  const [key, setKey] = useState('');
  const [error, setError] = useState('');
  const copy = getCommonCopy(locale).apiKeyModal;

  const handleSubmit = (e) => {
    e.preventDefault();
    const result = validateApiKey(key);
    if (result.error) {
      setError(key.trim() ? copy.invalidKeyError : copy.missingKeyError);
      inputRef.current.focus();
      return;
    }
    onSave(result.value);
  };

  const wrapperClass = overlay
    ? 'fixed inset-0 z-[200] bg-black/70 backdrop-blur-sm flex items-center justify-center px-4 font-inter animate-fade-in-up'
    : 'min-h-screen bg-[#030303] flex items-center justify-center px-4 font-inter';

  return (
    <div className={wrapperClass} dir={getLocaleConfig(locale).dir || 'ltr'}>
      <div className="w-full max-w-sm bg-[#0a0a0a]/90 border border-white/10 rounded-xl p-6 sm:p-10 my-4 relative">
        {overlay && onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label={copy.close}
            className="absolute top-3 right-3 w-8 h-8 rounded-md text-white/40 hover:text-white hover:bg-white/10 transition-colors flex items-center justify-center"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
        )}
        <div className="flex flex-col items-center text-center mb-10">
          <div className="w-14 h-14 bg-[#22d3ee]/5 rounded-2xl flex items-center justify-center border border-[#22d3ee]/10 mb-6 group hover:border-[#22d3ee]/30 transition-colors">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#22d3ee" strokeWidth="1.5" className="group-hover:scale-110 transition-transform">
              <path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L12 17.25l-4.5-4.5L15.5 7.5z" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </div>
          <h1 className="text-xl font-bold text-white tracking-tight mb-2">
            {title || copy.title}
          </h1>
          <p className="text-white/70 text-sm leading-relaxed px-4">
            {subtitle || (
              <>{copy.subtitlePrefix} <a href="https://muapi.ai/access-keys" target="_blank" rel="noreferrer" className="text-[#22d3ee] hover:text-[#e5ff33] transition-colors">Muapi.ai</a> {copy.subtitleSuffix}</>
            )}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="space-y-2">
            <label htmlFor={inputId} className="block text-sm font-medium text-white/85">
              {copy.label}
            </label>
            <input
              id={inputId}
              ref={inputRef}
              type="password"
              autoComplete="off"
              dir="ltr"
              aria-required="true"
              aria-invalid={Boolean(error)}
              aria-describedby={error ? inputId + '-error' : undefined}
              value={key}
              onChange={(e) => { setKey(e.target.value); setError(''); }}
              placeholder={copy.placeholder}
              className="w-full bg-white/5 border border-white/40 rounded-md px-5 py-3 text-base text-white placeholder:text-white/60 focus:outline-none focus:ring-2 focus:ring-[#22d3ee] focus:bg-white/[0.07] transition-all"
              suppressHydrationWarning
            />
            {error && <p id={inputId + '-error'} role="alert" className="mt-2 text-red-400 text-sm">{error}</p>}
          </div>

          <button
            type="submit"
            className="w-full bg-[#22d3ee] text-black font-medium py-2.5 rounded-md hover:bg-[#e5ff33] hover:scale-[1.02] active:scale-[0.98] transition-all shadow-lg shadow-[#22d3ee]/5"
            suppressHydrationWarning
          >
            {copy.submit}
          </button>

          <p className="text-center text-sm text-white/65 pt-2">
            {copy.needKey}{' '}
            <a href="https://muapi.ai/access-keys" target="_blank" rel="noreferrer" className="text-[#22d3ee] underline underline-offset-4 hover:text-white transition-colors font-medium">
              {copy.getOneFree}
            </a>
          </p>
        </form>
      </div>
    </div>
  );
}
