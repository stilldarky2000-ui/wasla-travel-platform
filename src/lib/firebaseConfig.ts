/** Public browser settings supplied by the selected Vite mode; never server credentials. */
export function loadFirebaseConfig(env: Record<string, string | undefined>) {
  const required = (name: string) => {
    const value = env[name]?.trim();
    if (!value || value.startsWith('REPLACE_')) throw new Error(`Missing public build setting: ${name}`);
    return value;
  };
  return {
    projectId: required('VITE_FIREBASE_PROJECT_ID'),
    appId: required('VITE_FIREBASE_APP_ID'),
    apiKey: required('VITE_FIREBASE_API_KEY'),
    authDomain: required('VITE_FIREBASE_AUTH_DOMAIN'),
    firestoreDatabaseId: required('VITE_FIRESTORE_DATABASE_ID'),
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    measurementId: env.VITE_FIREBASE_MEASUREMENT_ID,
  };
}
