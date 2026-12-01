import React from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { Lang } from '../data/i18n';

// Thin shell around the Google Maps APIProvider. It lives in its own module so
// @vis.gl/react-google-maps is only downloaded when a Maps API key is actually
// configured and the provider (WaslaMapsProvider) lazy-loads this shell.
export const WaslaMapsApiShell: React.FC<{
  apiKey: string;
  lang: Lang;
  children: React.ReactNode;
}> = ({ apiKey, lang, children }) => (
  <APIProvider apiKey={apiKey} language={lang} region="EG">
    {children}
  </APIProvider>
);

export default WaslaMapsApiShell;
