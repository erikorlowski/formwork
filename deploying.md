# Deploying FormWork to production

Everything so far runs on the Convex **dev** deployment (`elated-goldfinch-528`) and the Framer branch preview of `convex-integration`. These steps put it on production. Each one changes something live, so do them in order.

## 1. Convex production deployment

```bash
npx convex deploy                                   # creates/updates the production deployment; prints its URL
npx convex env set ANTHROPIC_API_KEY <key> --prod   # the only environment variable FormWork needs
npm run seed:catalog -- --prod                      # load the Hardware Device / Device Parameter / Common Class catalog
```

- Convex Auth needs no keys or site URL for the username-password method: the deployment signs its own tokens, and there are no sign-in redirects to restrict.
- Re-run `npm run seed:catalog -- --prod` after changing the catalog in the Framer CMS (export with `scripts/framer-export-cms.js`, then `node scripts/build-catalog-seed.mjs <export>` first).
- A Team's monthly AI limit: `npx convex run teams:setMonthlyAiLimit '{"teamName": "…", "limit": 300}' --prod`, or edit `monthlyAiLimit` in the dashboard's `teams` table.

## 2. Point the live site at production

In the Framer code file `convexClient.tsx`, set:

```ts
const PRODUCTION_URL: string | null = "https://<your-production-deployment>.convex.cloud"
const PRODUCTION_HOSTS = ["curious-portion-713182.framer.app" /* , "your-custom-domain.org" */]
```

Only those hostnames use production; branch previews and the editor keep using dev. Sessions are stored per deployment, so teams sign in again on the live site (and register their Team there: dev and production have separate data).

## 3. Framer

Review the `convex-integration` branch, merge it into main, and publish.

After a merge Framer can fail to render a page until the files that import a changed code file are saved again (open and save `CreateForm.tsx`, `CreateFormParts.tsx` and `createStore.tsx` if a Create page is blank).

## 4. Check

On the live site in Chrome or Edge: register a Team, add a Computer (choose its folder), open Code Explorer, save a File, create a Subsystem, and ask one AI question. The Team AI budget meter should show 1 request.
