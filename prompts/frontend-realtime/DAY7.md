# Frontend — Day 7: Interactive UI, link import, recruiter assessments (frontend) ✅

**Status:** done. **38 client tests**, and three real-Chrome runs (interactive UI, proctoring regression, recruiter + candidate flow) with no page errors.

## 1. Interactive UI
| Where | What |
|---|---|
| `/` (logged out) | **Landing page**: hero, animated "live battle" typing demo, live problem count, feature cards |
| Practice list | Progress **ring** + per-difficulty bars · search (**`/`** focuses it) · difficulty and **tag chips** · status (solved/attempted/not tried) · source · sort (acceptance, difficulty, most solved) · ✓/◐ status icons · acceptance % · **🎲 Random** unsolved · filters live in the **URL** (shareable) |
| Problem page | **Draggable split** (pointer + arrow keys, double-click resets, remembered) · **Description / Submissions** tabs with **Load code** · **▶ Samples** button (pass/fail cards with input, expected and your output) · font size A−/A+ · **resizable console** · confetti on your first solve |
| Everywhere | **⌘/Ctrl+K command palette** (fuzzy search over pages + problems, arrow keys / Enter / Esc; off during proctored tests) · page fade-in · row stagger · button press feedback · card hover lift · `prefers-reduced-motion` respected |

- Page transitions are keyed by the first two path segments, so moving **inside** a contest or assessment never remounts its layout (a remount would look like leaving a proctored test). Proctoring regression re-run: passes.
- 🐞 Fixed: the command palette lost the first keystrokes typed right after ⌘K. The input now uses `autoFocus`.
- 🐞 Fixed: the default list order was easy → hard → medium (alphabetical). It now sorts by real difficulty.

## 2. Import from link (challenge editor)
An **⚡ Import from LeetCode or Codeforces** box prefills the whole form. A banner shows the source link and what still needs doing (hidden tests, the stdin convention for LeetCode, pasting the statement for Codeforces). Problem pages show **"Source: LeetCode · … ↗"**.
- 🐞 Fixed (found by the browser run): the import box was a `<form>` inside the editor's `<form>`. It's now a plain section, with Enter-to-import.

## 3. Recruiter assessments ("Hiring" in the navbar)
- **`/hiring`**: cards with started / in-progress / finished counts and copy-link
- **`/hiring/new`**: title, instructions, time limit, optional deadline, proctoring, and a reusable **`ProblemPicker`** (your challenges + public problems, points, reorder)
- **`/hiring/:id`**: invite link (copy, preview, rotate) and a **ranked candidates table** (email, status, score bar, per-question scores, time used, warnings), auto-refreshing every 20 s
- **`/hiring/:id/c/:userId`**: **candidate report** with per-question attempts, each submission's **code** in read-only Monaco, and the **proctoring timeline**
- **Candidate `/a/:token`** (`AssessmentShell` layout): intro with rules and a **consent checkbox** (shared data is listed) → **Start** (the same click enters full screen) → sticky bar with the **personal countdown** (red under 5 min) and **Finish test** → problems with your scores → auto-submit when time runs out → thank-you page. Same proctoring as contests (`useProctor` now takes a `reporter`).
- 🐞 Fixed (found by the browser run): the top-bar button was called "Submit test", right next to the editor's "Submit". Easy to confuse, so it's now **"Finish test"**.

## 4. ⚙ Generate tests (challenge editor)

Hidden tests can now come from three places: typed by hand, **⬆ Import ZIP**, or **⚙ Generate tests**.
The generate panel has:
- a generator editor (C++ by default), with templates in `src/lib/generatorTemplates.js`: array, two integers, string, grid, tree.
  Every template seeds its RNG with the test number `i`, makes tests 1–3 tiny and every 5th test max size, and stays under 256 KB.
  Switching language swaps an untouched template but never replaces the author's own code.
- a test count (1–50) and **Generate N tests**. The **Reference solution** section is the accepted solution. If it's empty,
  the panel warns and scrolls there.
- a review list (expand any test to see its input and output, size and run time), skipped tests with their reasons, and duplicates
  dropped. Then choose **Replace hidden tests**, **Append to existing** or **Discard**. This reuses the ZIP import's `applyTests`,
  which keeps the 50-test cap.
Test: `tests/generate-tests.test.jsx` (Monaco mocked as a textarea).

## 5. 🔀 Remix LeetCode contests (contest editor)

`components/RemixPanel.jsx` sits above the problem picker. Paste 2–4 contest ids or links (one per line), choose the number of problems (up to the room left, max 8), and press **Remix**. While it runs (1–3 minutes), it shows the elapsed time and the current step. Afterwards it lists each new problem with its difficulty, test count and its source (host-only), plus a **Review ↗** link to the challenge editor, and any skipped questions with the reason. New problems are added to the contest at 100/200/300 points (easy/medium/hard).
Test: `tests/remix-panel.test.jsx`.
