/** Features intentionally excluded from the first public release. */
export const RELEASE_FEATURES = Object.freeze({
  ai: false,
  ads: false,
  voice: false,
  websiteMessages: false,
  maps: false,
});

export function assertReleaseFeatureEnabled(feature: keyof typeof RELEASE_FEATURES): void {
  if (!RELEASE_FEATURES[feature]) {
    throw new Error('This feature is unavailable in this release. Continue manually.');
  }
}
