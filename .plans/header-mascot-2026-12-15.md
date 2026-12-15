# Mascot-only header — 15 December 2026

The header uses the existing transparent half-head mascot without a visible wordmark. The home button retains the accessible name “Cock-A-Do projects”.

The image is 72px wide on phones and 80px on larger screens. A small negative bottom offset compensates for transparent padding in the asset. The containing crop ends exactly at the header divider, so the bird appears to emerge from it. The complete crest remains visible. Button press scaling is anchored to the bottom edge.

Validation: all 47 tests, lint, TypeScript and production build pass. Browser checked dark appearance at 320px, 390px and 1100px. The mascot container and divider share the same bottom coordinate (72px on phones; 76px on desktop), with no horizontal overflow. Clicking the mascot from a project returns to Projects. Browser console had no errors.

Not verified: light appearance, assistive-technology use and animation playback at reduced speed.

The change is ready locally. Publication awaits the required confirmation before pushing to the branch that Vercel deploys automatically.
