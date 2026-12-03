# Reproducible dependency installation

## release-prep validation — 2026-12-03

Task 1 synchronizes the npm lockfile with the existing compression dependencies without changing any previously locked package version. npm 11.20.0 is declared in package.json. bun.lock is retained unchanged and is no longer an actively maintained installation path. Install root and Functions dependencies explicitly with npm ci and npm ci --prefix functions; pretest only builds the already installed Functions dependencies and no longer runs npm install.

Six local consistency checks passed: manifest/lock range agreement, locked entries for every direct dependency, unchanged previously locked versions, unchanged bun.lock content, the declared npm version, and an installation-free pretest. git diff --check passed. An offline npm ci --dry-run --ignore-scripts completed successfully. A dry run does not install packages and is not evidence of a successful build.

The actual clean installation was completed by the user in the separate work/wasla-task1-clean directory after this execution environment blocked registry downloads. npm ci --ignore-scripts --no-audit --no-fund installed 727 root packages; the corresponding Functions command installed 255 packages. The installed manifest and lockfiles match release-prep. The EBADENGINE warning reflects the legacy Functions Node 20 declaration versus local Node 26; it is not an installation failure and does not authorize deployment of that legacy runtime.

Verification on that clean installation succeeded: npm test built Functions and passed all 33 tests with zero failures; npm run lint passed; npm run build generated the client, service worker, and Workbox asset successfully. On this restricted Windows host the build needed TEMP, TMP, and TMPDIR set to a writable sibling directory under work; the first build could not access AppData for temporary PWA files. Bundle-size warnings remain. No install lifecycle scripts, deployment, or cloud changes were performed. Task 1 is accepted as complete; later migration tasks may proceed. Emulator suites are separate from these 33 tests and are not claimed as executed here.

## Cause and scoped fix

A fresh npm ci failed with EUSAGE because package-lock.json did not describe the dependencies declared in package.json. Attempting to regenerate it normally then failed with ERESOLVE: the root declared esbuild ^0.25.0, while the locked Vite 8.3.8 requires the optional peer esbuild ^0.27.0 or ^0.28.0.

The root esbuild range is now ^0.28.2. package-lock.json was regenerated with npm install --package-lock-only, without --force or --legacy-peer-deps. The other direct application dependency ranges were preserved. The refreshed lock also includes the previously missing dependencies and the automatically resolved react-is peer required by Recharts. npm ls --all reports no dependency problems.

The previously reported Babel ETARGET could not be reproduced with current registry metadata: @babel/helper-string-parser 7.29.15 is available and is installed successfully. No Babel override, arbitrary Babel downgrade or application-code workaround was added.

bun.lock was regenerated using Bun 1.4.5, and a frozen lockfile-only validation passed. The fresh runtime installation, unit tests, emulator tests and production build below were verified using npm, not a full Bun runtime install.

## Verification

Validation used Windows, Node 26.13.0 and npm 11.20.0 in a separate directory with an ordinary freshly created node_modules directory (not the existing dependency junctions). The fresh install commands were:

- npm ci
- npm ci --prefix functions
- npm test
- npm run lint
- npm run build
- npm ls --all

All succeeded. The Firestore emulator/Express HTTP integration suite was also run against that freshly installed application tree using the existing external Firebase CLI/Java test tools. See the cumulative verification report for test counts. A clean install and build on this Windows workstation do not replace staging checks of the deployed Google runtimes and real provider credentials.

## Remaining audit findings

npm audit reports 8 affected-package entries (4 high and 4 moderate), including dependency chains through @grpc/grpc-js/Firebase and glob/minimatch/Workbox/PWA tooling. These counts include dependent packages, not eight separate independent exploits. They require a separate compatibility and security review. No npm audit fix --force, major downgrade or unrelated dependency override was applied as part of the installation fix.

No production service, secret or database was modified.
