# Vendored dependencies

- **Lenis 1.3.32** (`lenis.mjs`) — smooth-scroll library by darkroom.engineering, MIT licence (`LICENSE-lenis.txt`). Copied from the official npm package `lenis@1.3.32` (`dist/lenis.mjs`); the only change is removal of the trailing `sourceMappingURL` comment. Loaded lazily by `../motion.js` only when the visitor has no reduced-motion, coarse-pointer or save-data signal. No CDN is used at runtime.
