# Frontend — Day 4: Profiles, Leaderboard, Polish ✅

**Goal for the day:** players can see where they stand, winning feels like winning, and the whole app works on a phone.

**Status:** done and verified (a browser run on the production stack with one desktop and one phone-sized player: victory with confetti and +16, defeat with −16 on mobile, leaderboard, profile, mobile menu, no page errors).

---

## 1. Rating on the result screen (≈1 h)

- Realtime: after `POST /api/internal/matches` succeeds, emit **`battle:rated { roomId, matchId, ratingChanges }`** and keep it on the room (`RoomState.ratingChanges`), so a refresh still shows it
- `ResultModal`: `1200 → 1216 (+16)` in green, red, or grey. While the API is still recording, a pulsing placeholder (`aria-label="Calculating rating"`) shows instead of a fake number.
- On `battle:rated` the client calls `refreshUser()`, so the navbar rating updates right away

## 2. Celebration (≈1 h)

- **Confetti** (`canvas-confetti`): a centre burst plus two side cannons on a win. Skipped when the OS asks for **reduced motion**.
- **Sounds** (`lib/sound.js`): synthesized with the Web Audio API, so there are **no audio files** to ship. `tick` on each countdown second, `start`, `pass`/`fail` on a verdict, `win`/`lose` jingles.
- 🔊/🔇 mute toggle in the navbar, remembered in localStorage. Every sound follows a user click, which satisfies browser autoplay rules.

## 3. Leaderboard page `/leaderboard` (≈1 h)
🥇🥈🥉 for the top 3, rating, W/L/D, win rate, your row highlighted, and names linking to profiles. Horizontal scroll on narrow screens instead of squashing columns.

## 4. Profile page `/u/:username` (≈1.5 h)
- Stat cards: rating + rank, W-L-D record, win rate, unique problems solved
- **`RatingChart`**: a dependency-free SVG line with a gradient area and per-point tooltips. Below 2 points it shows a friendly message.
- Recent battles: result, opponent (linked), problem (linked to practice), reason, ±delta, date
- The navbar username links to your own profile. The lobby's "Recent battles" now shows ±rating too.

## 5. Mobile (≈2 h)
| Screen | Change |
|---|---|
| Navbar | links collapse into a **☰ menu** under `md`. Online count hides under `sm` |
| Battle | **Problem / Code / Chat tabs** under `lg`. Panels stay mounted (hidden with CSS), so chat and drafts keep their state |
| Battle editor | Monaco mounts the **first time the Code tab opens** (it measures itself on mount, so mounting while hidden wastes work) |
| Battle header | compact: names truncate, "no submissions" / "tries" hide on phones, smaller timer |
| Practice | stacked layout, so the page scrolls naturally on phones |
| Lobby | full-width action buttons |

## 6. Loading + empty states (≈45 min)
- `Skeleton.jsx` replaces spinners on Problems, Leaderboard, and Profile (shaped like the real content, so there's no layout jump)
- `EmptyState.jsx`: no problems for a filter, no players, no battles yet. Each one says what to do next.

## ✅ Verified
Screenshots are in `screenshots/day4-5/` (victory with rating, mobile defeat, leaderboard, profile, mobile menu, mobile editor).
