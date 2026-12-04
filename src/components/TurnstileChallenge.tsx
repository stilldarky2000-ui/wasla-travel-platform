import React, { useEffect, useRef, useState } from 'react';

interface TurnstileApi {
  render(container: HTMLElement, options: Record<string, unknown>): string;
  reset(widgetId: string): void;
  remove(widgetId: string): void;
}
declare global { interface Window { turnstile?: TurnstileApi; } }
let scriptPromise: Promise<TurnstileApi> | null = null;

function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (!scriptPromise) {
    scriptPromise = new Promise<TurnstileApi>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.async = true;
      script.defer = true;
      const timeout = window.setTimeout(() => { script.remove(); reject(new Error('VERIFICATION_UNAVAILABLE')); }, 15000);
      script.onload = () => {
        window.clearTimeout(timeout);
        if (window.turnstile) resolve(window.turnstile);
        else { script.remove(); reject(new Error('VERIFICATION_UNAVAILABLE')); }
      };
      script.onerror = () => { window.clearTimeout(timeout); script.remove(); reject(new Error('VERIFICATION_UNAVAILABLE')); };
      document.head.appendChild(script);
    }).catch(error => { scriptPromise = null; throw error; });
  }
  return scriptPromise;
}

export function TurnstileChallenge({ onTokenChange, resetKey, language = 'en' }: {
  onTokenChange: (token: string) => void;
  resetKey: number;
  language?: string;
}) {
  const container = useRef<HTMLDivElement | null>(null);
  const widget = useRef<string | null>(null);
  const tokenCallback = useRef(onTokenChange);
  tokenCallback.current = onTokenChange;
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const ar = language === 'ar';

  useEffect(() => {
    let active = true;
    let api: TurnstileApi | undefined;
    let mountedWidget: string | undefined;
    const abort = new AbortController();
    tokenCallback.current('');
    setFailed(false);
    void (async () => {
      const response = await fetch('/api/config', { cache: 'no-store', signal: abort.signal });
      if (!response.ok || !response.headers.get('Content-Type')?.includes('application/json')) throw new Error();
      const config = await response.json() as { turnstileSiteKey?: unknown };
      const sitekey = config.turnstileSiteKey;
      if (!import.meta.env.VITE_TURNSTILE_SITE_KEY || sitekey !== import.meta.env.VITE_TURNSTILE_SITE_KEY) throw new Error('VERIFICATION_CONFIGURATION_MISMATCH');
      if (typeof sitekey !== 'string' || !/^[A-Za-z0-9_-]{10,100}$/.test(sitekey) || /^[123]x0{15,}(?:AA|AB|BB|FF)$/i.test(sitekey)) throw new Error();
      api = await loadTurnstile();
      if (!active || !container.current) return;
      mountedWidget = api.render(container.current, {
        sitekey,
        action: 'booking',
        language: language === 'ar' || language === 'de' ? language : 'en',
        callback: (token: string) => { if (active) { setFailed(false); tokenCallback.current(token); } },
        'expired-callback': () => {
          if (active) { tokenCallback.current(''); if (widget.current) api?.reset(widget.current); }
        },
        'error-callback': () => { if (active) { tokenCallback.current(''); setFailed(true); } return true; },
      });
      widget.current = mountedWidget;
    })().catch(() => { if (active) { tokenCallback.current(''); setFailed(true); } });
    return () => {
      active = false;
      abort.abort();
      if (mountedWidget) api?.remove(mountedWidget);
      widget.current = null;
    };
  }, [retry, language]);

  useEffect(() => {
    tokenCallback.current('');
    if (widget.current) window.turnstile?.reset(widget.current);
  }, [resetKey]);

  return <div className="space-y-2">
    <div ref={container} aria-label={ar ? 'التحقق الأمني للحجز' : 'Booking security check'} />
    {failed && <p role="alert" className="text-xs text-red-700">
      {ar ? 'التحقق الأمني مش متاح دلوقتي. أعد المحاولة قبل إرسال الحجز.' : 'Security verification is unavailable. Retry before sending your booking.'}{' '}
      <button type="button" className="underline" onClick={() => setRetry(value => value + 1)}>{ar ? 'إعادة المحاولة' : 'Retry verification'}</button>
    </p>}
  </div>;
}
