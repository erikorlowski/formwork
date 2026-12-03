# Phase 1 findings: Convex and file access in Framer

Tested 2026-12-02 on the Framer branch `convex-integration` (canvas and published branch preview) against the Convex dev deployment `elated-goldfinch-528`. The throwaway tests have been deleted.

## Results

| Test | Where | Result |
|---|---|---|
| Convex client loads in a code component | Canvas, branch preview | Works |
| Query, mutation, live update (including a write from another tab) | Branch preview | Works |
| Two code components on the same page share one client and one sign-in | Branch preview | Works: signing in or out in one updates the other |
| Sign in on one page, open another page in a new tab | Branch preview | Still signed in |
| Reload | Branch preview | Still signed in |
| Log out in one tab | Branch preview | Every tab signs out; signing in again signs every tab in |
| Wrong password | Branch preview | `INVALID_CREDENTIALS` |
| Team name case | Backend | Case-insensitive: "ROBO RAMS" is taken if "Robo Rams" exists, and either signs in |
| Pick folder, read a file, write a file | Branch preview (published) | Works |
| Reload, handle restored from IndexedDB, re-request permission on click, read again | Branch preview (published) | Works |
| Pick folder in the Framer editor's Preview | Editor Preview | **Blocked**: `SecurityError: Cross origin sub frames aren't allowed to show a file picker` |
| Folder picker on the canvas | Canvas | Not usable (static render); the API is present but nothing can be clicked |

## Exact versions

| Package | Version | How Framer loads it |
|---|---|---|
| `convex` | 1.51.0 | `https://esm.sh/convex@1.51.0/react?external=react,react-dom` (also `/browser` and `/server` with the same query) |
| `@convex-dev/auth` | 2.1.0 | `https://esm.sh/@convex-dev/auth@2.1.0/browser` (no dependency on `convex`) |

Every Convex subpath must use the same `?external=react,react-dom` query, or esm.sh builds a second copy of Convex.

## How it's wired

- **`convexClient.tsx`** (Framer code file) creates one `ConvexReactClient` and one Convex Auth `AuthClient` for the page, kept on `globalThis` in case Framer evaluates the module twice.
- Each code component wraps its content in `<WithConvex>` (a `ConvexProvider` for that shared client). There is no provider around the page, because every Framer code component is its own React tree.
- `useTeamAuth()` gives `{ isLoading, isAuthenticated }`; `signInTeam`, `registerTeam` and `signOutTeam` do the rest.
- Tokens are kept in `localStorage`, namespaced by the deployment URL. Other tabs follow through `storage` events; components on the same page follow through the shared module.
- The client connects lazily, so Framer's server-side pre-render doesn't open a WebSocket.
- Sign-in uses Convex Auth's `username-password` method: the team name is the username. Its username component stores the name lowercased and NFC-normalized for the uniqueness check, and its password component has its own rate limiter.

## Limits and decisions to carry forward

1. **Folder access only works on the published site.** The editor's Preview runs the page in a cross-origin frame, where Chrome blocks the picker. When the picker throws `SecurityError` (or the page is in a cross-origin frame), show the existing Message component (Info): "Open the published site to choose a folder", with a button that opens the same page in a new tab. Drop the current folder-upload fallback in `FolderPicker.tsx`: it can't be remembered and can't write files.
2. **URL imports need `// @ts-ignore`** on the line directly above, and the import must be on one line, or Framer's typecheck still reports it. Calls on these untyped imports can't take type arguments.
3. **Passwords need at least 10 characters** (Convex Auth default; it also rejects very common passwords). The lowest it allows is 8.
4. **Convex Auth site URLs:** the password method has no redirects, so there is no site URL setting to restrict. This only matters if an OAuth or magic-link method is added.
5. **Deleting a Team:** Convex Auth 2.1 has no function to delete an account. Not needed by any workflow.
6. **Code Explorer** logs React error #425 (server/client text mismatch) on production as well as on the branch. It predates this work.

## Left on the dev deployment

- Two test teams, "Phase1 Test 1796259619246" and "Phase1 Browser 1796260140385" (see 5 above).
- The `phase1Pings` table (3 rows) is no longer in the schema. It can be cleared from the Convex dashboard.
