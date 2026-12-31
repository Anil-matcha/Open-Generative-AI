'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FiSettings } from 'react-icons/fi';
import { getUserBalance } from 'studio/muapi';
import { getCommonCopy } from '../lib/locales';
import ApiKeyModal from './ApiKeyModal';
import ThemeToggle from './ThemeToggle';

const API_KEY_STORAGE_KEY = 'muapi_key';

export default function NavbarHomeActions({ locale = 'en' }) {
  const copy = getCommonCopy(locale);
  const [apiKey, setApiKey] = useState(null);
  const [balance, setBalance] = useState(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showKeyModal, setShowKeyModal] = useState(false);
  const [portalRoot, setPortalRoot] = useState(null);
  const settingsTitleId = useId();
  const settingsDescriptionId = useId();
  const settingsButtonRef = useRef(null);
  const settingsDialogRef = useRef(null);

  useEffect(() => {
    setPortalRoot(document.body);
  }, []);

  const fetchBalance = useCallback(async (key) => {
    try {
      const result = await getUserBalance(key);
      setBalance(result?.balance ?? null);
    } catch {
      setBalance(null);
    }
  }, []);

  useEffect(() => {
    const storedKey = window.localStorage.getItem(API_KEY_STORAGE_KEY);
    if (storedKey) {
      setApiKey(storedKey);
      void fetchBalance(storedKey);
    }

    const syncKey = () => {
      const nextKey = window.localStorage.getItem(API_KEY_STORAGE_KEY);
      setApiKey(nextKey);
      setBalance(null);
      if (nextKey) void fetchBalance(nextKey);
    };
    window.addEventListener('storage', syncKey);
    return () => window.removeEventListener('storage', syncKey);
  }, [fetchBalance]);

  useEffect(() => {
    if (!apiKey) return undefined;
    const interval = window.setInterval(() => void fetchBalance(apiKey), 30_000);
    return () => window.clearInterval(interval);
  }, [apiKey, fetchBalance]);

  useEffect(() => {
    if (!showSettings) return undefined;
    const dialog = settingsDialogRef.current;
    dialog?.querySelector('button')?.focus();
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setShowSettings(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      settingsButtonRef.current?.focus();
    };
  }, [showSettings]);

  const handleKeySave = (key) => {
    window.localStorage.setItem(API_KEY_STORAGE_KEY, key);
    document.cookie = `muapi_key=${key}; path=/; max-age=31536000; SameSite=Lax`;
    setApiKey(key);
    setShowKeyModal(false);
    setShowSettings(false);
    void fetchBalance(key);
  };

  const handleSettingsClick = () => {
    if (apiKey) setShowSettings(true);
    else setShowKeyModal(true);
  };

  return (
    <>
      <div className="ff-home-shell-actions ff-home-public-actions">
        <ThemeToggle />
        <div className="ff-home-shell-balance" aria-label={copy.shell.apiBalance} title={copy.shell.apiBalance}>
          <span />${balance !== null ? String(balance) : '---'}
        </div>
        <button
          ref={settingsButtonRef}
          type="button"
          onClick={handleSettingsClick}
          className="ff-home-shell-control ff-home-shell-settings"
          aria-label={copy.shell.settings}
          title={copy.shell.settings}
        >
          <FiSettings size={16} aria-hidden="true" />
          <span>{copy.shell.settings}</span>
        </button>
      </div>

      {showSettings && portalRoot && createPortal(
        <div className="ff-home-settings-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setShowSettings(false);
        }}>
          <section
            ref={settingsDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={settingsTitleId}
            aria-describedby={settingsDescriptionId}
            className="ff-home-settings-dialog"
          >
            <h2 id={settingsTitleId}>{copy.settingsModal.title}</h2>
            <p id={settingsDescriptionId}>{copy.settingsModal.subtitle}</p>
            <div className="ff-home-settings-key">
              <span>{copy.settingsModal.activeApiKey}</span>
              <code>{apiKey?.slice(0, 8)}••••••••••••••••</code>
            </div>
            <div className="ff-home-settings-actions">
              <button type="button" onClick={() => { setShowSettings(false); setShowKeyModal(true); }}>
                {copy.settingsModal.changeKey}
              </button>
              <button type="button" onClick={() => setShowSettings(false)}>
                {copy.settingsModal.close}
              </button>
            </div>
          </section>
        </div>,
        portalRoot
      )}

      {showKeyModal && (
        <ApiKeyModal
          locale={locale}
          overlay
          onClose={() => setShowKeyModal(false)}
          onSave={handleKeySave}
        />
      )}
    </>
  );
}
