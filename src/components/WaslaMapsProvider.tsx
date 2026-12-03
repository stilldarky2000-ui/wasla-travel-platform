import React, { useEffect, useState } from 'react';
import { Lang } from '../data/i18n';
import { RELEASE_FEATURES } from '../lib/releaseFeatures';

const INITIAL_ENV_KEY =
  (typeof process !== 'undefined' &&
    (process.env.GOOGLE_MAPS_PLATFORM_KEY as string | undefined)) ||
  (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) ||
  '';

// The APIProvider shell (and with it @vis.gl/react-google-maps) is code-split:
// it loads on demand only when a Maps API key is configured. Until it arrives,
// children render without the Maps context, exactly as they do when no key is
// configured at all.
const WaslaMapsApiShell = React.lazy(() => import('./WaslaMapsApiShell'));

export const WaslaMapsProvider: React.FC<{
  lang: Lang;
  children: React.ReactNode;
}> = ({ lang, children }) => {
  const [apiKey, setApiKey] = useState<string>(INITIAL_ENV_KEY);

  useEffect(() => {
    if (!RELEASE_FEATURES.maps || apiKey) return;
    let cancelled = false;
    fetch('/api/maps-config')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { apiKey?: string } | null) => {
        if (!cancelled && data?.apiKey) {
          setApiKey(data.apiKey);
        }
      })
      .catch(() => {
        // Ignore network errors if offline
      });
    return () => {
      cancelled = true;
    };
  }, [apiKey]);

  if (!RELEASE_FEATURES.maps || !apiKey) {
    return <>{children}</>;
  }

  return (
    <React.Suspense fallback={<>{children}</>}>
      <WaslaMapsApiShell apiKey={apiKey} lang={lang}>
        {children}
      </WaslaMapsApiShell>
    </React.Suspense>
  );
};
