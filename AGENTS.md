# Working on grpd

- Read `README.md` first. `docs/` and `product/` describe the app before December 2026: records, not instructions.
- Every feature on screen works from end to end with real data. No demo mode, no sample data, no buttons that lead nowhere. If a feature is not ready, leave it out.
- Text is in French, says « tu », and stays short. Say « sortie », « dossard », « allure ».
- A rule about who may do what lives in `server/`, with a test for the person who should be refused.
- One change at a time, from the latest `main`. Do not stack pull requests on each other.
- Before a pull request: typecheck, lint, `npm test`, `npm run build:web`, `npm run e2e`.
