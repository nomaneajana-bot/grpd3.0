# grpd

Une app pour courir en groupe : trouver une sortie, choisir son allure, prendre son dossard, la partager, et gérer un club. The web app works from end to end; phone builds come later from the same code.

## Where things are

| Folder | What it holds |
|---|---|
| `app/` | One file per screen (Expo Router). The file path is the address. |
| `src/` | The look (`theme.ts`, `art.ts`, `ui.tsx`) and the pieces the screens share |
| `shared/` | Types and dates used by both the app and the server |
| `server/` | The server: `router.ts` lists every address, `routes/` holds the rules |
| `api/` | The single Vercel function that calls `server/router.ts` |
| `prisma/` | Database tables and migrations |
| `scripts/` | Local server, full walk-through test, Vercel build, icon drawing |

To change colours or type, edit `src/theme.ts`. The default pace groups are in `shared/types.ts`; each club can set its own in the app. Every picture is drawn in `src/art.ts`.

`docs/` and `product/` describe the app **before** December 2026. They are kept as records.

## Run it on your computer

You need Node 20 and a local Postgres. Put `DATABASE_URL` in `.env`, then:

```bash
npm install
npx prisma migrate deploy
npm run serve      # the server, on port 3000
npm run web        # the app, in a second terminal
```

## Check it

```bash
npm run typecheck && npm run lint
npm test                              # every server rule, allowed and refused
npm run build:web && npm run e2e      # three people using the built site
```

`npm test` and `npm run e2e` empty the database they use, and refuse to run on anything but a local one.

## Online (Vercel)

The live build applies database migrations. Preview builds do not, unless their branch sets `TEST_DATABASE=yes` next to its own `DATABASE_URL`. Settings:

| Name | Needed | For |
|---|---|---|
| `DATABASE_URL` | yes | Postgres. Previews should have their own, separate from the live one. |
| `RESEND_API_KEY`, `EMAIL_FROM` | for emails | Password reset, and notices when a run changes. Without them the app hides or rewords what depends on email. |
| `PUBLIC_URL` | recommended | The site's address, used in links sent by email |
| `EXPO_PUBLIC_CONTACT_EMAIL` | recommended | Shown on the terms and privacy pages |
