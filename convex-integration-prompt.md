# Connect FormWork to Convex and make it production-ready

You have access to my Framer project and to Convex. Your job is to turn the FormWork prototype into a working product backed by Convex, without changing how it looks.

## What FormWork is

FormWork is a web app for FIRST Robotics Competition (FRC) teams. Students log in as their team, choose a computer, browse and edit their Java robot code, generate new Java classes from forms, and get help from AI. It's built in Framer: the pages and design components are on the Framer canvas, and the complex parts are Framer code components (React, in `.tsx` code files).

- **Framer project:** "Erik O", id `GuU1pdc6ro4MBqMcaqCX`. Editor: https://framer.com/projects/Erik-O--GuU1pdc6ro4MBqMcaqCX-icbde
- **Pages:** Home `/`, Register Team `/register-team`, Code Explorer `/code-explorer`, Create Subsystem `/create-subsystem`, Create Command `/create-command`, Create Base Class `/create-base-class`. The three Create pages share a layout template.
- **Code files in Framer:** `TextField`, `FolderPicker`, `FileTree`, `CodeView`, `AskAIPanel`, `aiBudget`, `CreateForm`, `CreateFormParts`, `TypePicker`, `JavaPreview`, `formworkUI`, `formworkTheme`, `explorerStore`, `createStore`, `javaGenerator`, `javaCatalog`, `javaEditorSetup`, `projectBridge`, `sampleProject` (all `.tsx`) and the override `closeTab.tsx`.
- **Today everything is sample data.** `sampleProject.tsx` is a fake robot project, the AI answers are canned, the AI budget numbers are made up, `javaCatalog.tsx` is a hand-generated copy of three Framer CMS collections, and nothing is written to disk.

## Read these first

They're in the root of this repo:

- `workflows.txt`: the 15 workflows, and at the top, **the decisions that apply to every workflow**. Treat these as requirements.
- `components.md`: every component, what it does, and which code file it's in.
- `code-explorer.md`: the Code Explorer plan, including **"Production with Convex"** (what changes) and **"States to design"** (error and empty states to support).

Then read the current code of every Framer code file before changing anything.

## Decisions already made (don't reopen them)

1. **Sign-in:** one login per Team, a shared team name and password, using **Convex Auth's Password provider**. The team name is the account identifier.
2. **Robot code stays on disk.** The browser reads and writes the project folder through the **File System Access API** (Chrome and Edge). Convex stores Teams, Computers and Projects, but **never Folders, Files or file contents**. The Folders and Files CMS collections and the old plan to mirror them into Convex are dropped.
3. **Folder access is remembered per browser:** the `FileSystemDirectoryHandle` for each Computer is kept in IndexedDB, keyed by the Computer's Convex id. Convex stores only the folder's name for display.
4. **AI runs in Convex actions.** The API key exists only in Convex environment variables. Prompts, file contents and answers are never stored or logged in Convex.
5. **Team AI budget:** one request per Ask AI question or AI Line assistant request, counted per Team per calendar month. **At the limit, the request is refused on the server** and both tools show that the budget is used up. The monthly limit is a field on the Team (default 200, changed in the Convex dashboard).
6. **Catalog in Convex:** Hardware Device, Device Parameter and Common Class move to Convex tables. The Create pages load them from Convex, and `javaCatalog.tsx` stops being the source.

## Rules

**Framer**
- Do all Framer work on a **new Framer branch called `convex-integration`**, made from main. Check the active branch before every change. If it's main, stop and tell me.
- **Never merge a Framer branch and never publish.** I'll review and publish myself.
- **Don't change how anything looks.** Keep the layouts, components, colors, text styles and spacing. New states (loading, errors, budget used up, browser not supported) must use the existing components and color tokens whenever possible (`formworkUI.tsx`, `formworkTheme.tsx`, and Message, Empty State and Button on the canvas).
- Code components can't contain canvas components, and Framer code can't read the CMS. Work within that.
- After changing code files, check that pages still render (canvas screenshots) and that typecheck has no new errors. Errors about sibling `./x.tsx` imports not resolving are expected in Framer's typecheck and harmless.
- Known Framer issue: after a code file is renamed or added through a merge, a page can fail to render until the importing files are saved again.

**Convex**
- Work against a **dev deployment**. **Don't deploy to production** or set production environment variables without asking me.
- Every public query, mutation and action must check that the user is signed in and only touch that Team's data. Use argument validators everywhere. Keep internal logic in `internal` functions.
- Follow current Convex best practices (look them up rather than relying on memory), including Convex Auth setup and its site URL settings for the Framer domains.

**Git**
- Work on a git branch in this repo, not the default branch. Commit in small steps with clear messages. Don't push or open a pull request unless I ask.
- Never commit secrets (`.env.local`, API keys).

**When to stop and ask me**
- Before anything listed above as "ask", or anything irreversible.
- If a decision isn't covered by this file or the three docs.
- If a step can't be done with your tools: tell me how to do it by hand in Framer or the Convex dashboard, then carry on with the rest.

## Plan of work

Go in this order. Stop after Phase 1 to show me the results before building the rest.

### Phase 1: Prove the risky parts first (stop and report after this)

Build small throwaway tests, then delete them:
1. **Convex from Framer code components.** Load the Convex browser client in Framer (an exact pinned version, loaded once and shared through one module, for example `convexClient.tsx`). Check that queries, live updates and mutations work on the canvas and on the published branch preview. Note that each Framer code component is its own React tree, so auth state and the client must be shared through a module, not one provider wrapped around the page.
2. **Convex Auth across components and pages.** Sign in on Home, then confirm Code Explorer and a Create page opened in a new tab are still signed in. Confirm Log out signs out everywhere.
3. **File System Access in the published site.** Pick a folder, remember the handle in IndexedDB, reload, re-request permission (this needs a user click), read a file, and write a file. Do this on the published preview, not only the canvas. Check whether Framer's preview or canvas runs code in an iframe that blocks the picker, and what message to show in that case.

Write down what worked, the exact package versions, and any limits, then **stop and wait for me**.

### Phase 2: Convex backend

- **Schema**, with indexes for every lookup:
  - Convex Auth tables, with one user per Team. Store the team name, normalized for a case-insensitive uniqueness check.
  - `teams`: name, monthly AI limit (default 200)
  - `computers`: team, name, created time
  - `projects`: computer, title, folder name
  - `aiUsage`: team, month (`"YYYY-MM"`), count
  - `hardwareDevices`, `deviceParameters`, `commonClasses`: fields as in the Framer CMS collections
- **Functions:** register, sign in and sign out (Convex Auth); list, create, rename and remove computers (removing a computer also removes its project); update a computer's project folder name; read the catalog; read the current month's AI usage and limit.
- **Catalog seed:** read the three CMS collections from Framer (Hardware Device, Device Parameter, Common Class) and load them with an internal mutation that can safely run again. Keep the references between devices and parameters.
- **Tests:** add tests for the functions (for example with `convex-test`), especially for the auth checks, Team isolation and the budget limit.

### Phase 3: Accounts and computers in Framer (Workflows 1–6 and 13)

- Register Team and Home use Convex Auth. Keep the existing error messages ("Incorrect team name or password", the name-taken message) and Enter to submit.
- Home lists the Team's computers live from Convex. Adding a computer, changing its folder and removing it go through Convex and update the IndexedDB folder handle. The Confirm Dialog before removing stays.
- Selecting a computer checks folder permission first (Workflow 4) and asks again if needed.
- The Top Bar shows the real Team, Computer and folder name.

### Phase 4: The project on disk (Workflows 7, 8, 9, 10 and 14)

- Replace `sampleProject.tsx` with reading the real folder: build the tree lazily, skip build output and hidden folders (`build`, `bin`, `.gradle`, `.git`, `.idea`, `.vscode`, and so on), and handle the empty, not-found and permission-lost states from `code-explorer.md`.
- **Save** (Workflow 14) writes the File to disk. Before writing, check whether the File changed on disk since it was opened and ask the team member to overwrite or reload.
- The Create pages check for a duplicate name on disk, write the new File into the right folder (see `components.md` §7), and still tell an open Code Explorer tab through `BroadcastChannel`. Simplify `projectBridge.tsx` so it no longer keeps files in localStorage.
- The Subsystem Picker lists the real `.java` files in the subsystems folder.

### Phase 5: AI and the budget (Workflows 11, 12 and 15)

- One Convex action per tool. Use an Anthropic Claude model by default (look up the current model ids; keep the model name in one place), with the key in a Convex environment variable. If you think another provider is better, ask me first.
- **Budget:** before calling the model, an internal mutation checks and increments the Team's count for the month in one step, and refuses if the limit is reached. If the model call fails, give the request back. Add a per-Team rate limit so one tab can't fire requests in a loop.
- **AI Line assistant:** send the chosen line, the open File and the instruction. Return suggested code, a one-sentence explanation, whether it replaces the line, and "Also looked at" file names. Keep Accept, Edit and Reject as they are.
- **Ask AI:** send the question, the open File and a size-limited set of other relevant Files chosen in the browser. Return the answer text, optional code, Location Links (file path, line and a label) and "Looked at" names, so the current UI can show them unchanged. Answers are not saved, and the conversation clears on reload.
- Ask for structured output and check it before showing it. Handle the error and "missing context" states from `components.md`. Keep the "AI suggestions can be wrong" note.
- **Budget meter:** `aiBudget.tsx` reads the count and limit live from Convex. Both tools turn off their send or suggest actions at 100% and say why. Keep the meter's look and the 80% and 100% colors and labels.

### Phase 6: Catalog

- The Create pages load Hardware Devices, Device Parameters and Common Classes from Convex, with a loading state. Stop using `javaCatalog.tsx` as the data source. Remove it once nothing imports it.

### Phase 7: Ready for production

- Walk through all 15 workflows end to end on the published branch preview, including the error states, and fix what breaks.
- **Browser support:** in browsers without the File System Access API, show a clear message with the existing Message component instead of a broken page.
- **Security pass:**
  - auth checks on every function
  - no Team can read another Team's data
  - no file contents in logs
  - secrets only in environment variables
  - Convex Auth site URLs limited to the Framer domains
- Remove the sample data and canned answers that are no longer used.
- Choose the Convex URL from the site's hostname (dev for the branch preview, production for the live domain), or tell me which approach you recommend.
- Update `workflows.txt`, `components.md` and `code-explorer.md` so they match what was built.

## When you're done, tell me

- What was built in each phase, and anything you left out or couldn't do.
- The Framer branch name and its editor link, and the git branch and commits.
- The Convex environment variables I need to set for production, and the steps to deploy.
- Anything I need to do by hand in Framer or the Convex dashboard.
- Any decisions you made that I should check.
- Anything that's not being used anymore in Framer (such as CMS collections) that I should consider deleting
