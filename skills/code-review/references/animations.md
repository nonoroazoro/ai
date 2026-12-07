# UI Animations and Motion Reference

Use this reference whenever the reviewed scope touches CSS transitions/animations (`transition`, `animation`, `@keyframes`, `@starting-style`, `@view-transition`, `animation-timeline`, `scroll-behavior: smooth`, animated `transform`/`opacity`/`clip-path`), utility-class motion (`transition-*`, `duration-*`, `ease-*`, `animate-*`, `fade-in-*`, `zoom-in-*`, `slide-in-*`, `motion-reduce:*`, or state-variant `scale-*`/`translate-*`), JS/framework motion (WAAPI `.animate()`, `startViewTransition`, `<ViewTransition>`, Vue/Headless UI `<Transition>`, Svelte `transition:`/`in:`/`out:`, Motion / Framer Motion, React Spring, GSAP, `requestAnimationFrame` motion, drag/swipe gestures), or animated UI overlays and disclosures (`data-[state=open|closed]`, `data-[starting-style]`, `data-[ending-style]`, modals, drawers, popovers, dropdowns, menus, tooltips, toasts, accordions, tabs).

Judge motion by whether it **feels right**, not whether it merely runs. Sluggish curves, unanchored origins, animations on high-frequency or keyboard actions, non-interruptible dynamic UI, and main-thread layout animations are defects. Default to flagging defective or gratuitous motion; approval is earned. Audit existing or introduced motion only: never demand adding animation to intentionally instant or static UI.

## 1. Purpose and Frequency ("Should It Animate?")

Every animation must earn its existence through spatial consistency, state indication, explanation, action feedback, or softening a jarring state jump. Decorative motion on frequently seen UI is a finding.

| Interaction Frequency | Typical Triggers | Rule |
| --- | --- | --- |
| `100+/day` or keyboard-initiated | Keyboard shortcuts, command palette toggle, keyboard list navigation | **No animation. Ever.** |
| `Tens/day` | Routine hover states, frequent tab/list/filter switching | Remove or keep minimal and fast |
| `Occasional` | Modals, drawers, sheets, toasts, disclosures | Standard purposeful motion |
| `Rare / first-time` | Onboarding, empty-state moments, celebrations | Delight allowed when non-blocking |

## 2. Easing Curves

Match easing to motion intent:

- Entering or exiting UI -> strong **`ease-out`** (starts fast, feels responsive)
- Moving or morphing on screen -> strong **`ease-in-out`**
- Drawer or sheet slide -> iOS-like drawer curve
- Hover color or opacity transition -> **`ease`**
- Constant progress (marquee, progress bar, hold timer) -> **`linear`**
- Default fallback -> strong **`ease-out`**

**Hard rule**: Never use `ease-in` on UI interactions; starting slow delays visual response at the exact moment the user watches. Built-in CSS `ease-out` and `ease-in-out` are too weak for deliberate spatial UI motion; recommend custom curves:

```css
--ease-out: cubic-bezier(0.23, 1, 0.32, 1);     /* UI entrances and exits */
--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1); /* on-screen movement and morphing */
--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);  /* drawers and sheets */
```

Documented exceptions: Sonner-style toasts intentionally use `400ms ease` for calm cohesion, and subtle `:hover` color/opacity shifts may use `ease`.

## 3. Duration Budgets

**Hard rule**: Keep tweened UI animations under `300ms` unless a documented exception applies. Physics and perceptual springs settle asymptotically and are judged by responsiveness and subtle bounce (`0.1-0.3`) rather than fixed `300ms` tween caps.

| UI Element | Budget | Notes |
| --- | --- | --- |
| Button / pressable `:active` | `100-160ms` | Pair with `transform: scale(0.95-0.98)` (default `0.97`) |
| Tooltips, menus, small popovers | `125-200ms` | Subsequent tooltips in an active group should open instantly (`0ms`, skip delay) |
| Dropdowns, selects | `150-250ms` | Strong `--ease-out` |
| Toasts (documented exception) | `400ms` | `ease` (Sonner-style) |
| Modals, drawers, sheets (exception) | `200-500ms` | `--ease-out` or `--ease-drawer` |
| Springs (gesture / alive UI) | Asymptotic | Judge by settle feel (`duration: 0.4-0.5, bounce: 0.1-0.2` in Apple-style params) |
| Marketing / explanatory motion | `>300ms` allowed | Requires clear purpose and must never block interaction |

## 4. Physicality and Origin

- **Never animate from `scale(0)`**: Nothing in the physical world materializes from a zero point. Start floating/overlay entrances from `scale(0.9-0.97)` (default `scale(0.95)`) paired with `opacity: 0`. Flag pure-opacity entrances on floating overlays (popovers, dropdowns, menus, tooltips, dialogs) outside `prefers-reduced-motion`; full-bleed backdrop/scrim overlays, in-flow content crossfades (such as skeleton-to-card swaps), and color/hover transitions are exempt and should fade opacity without scaling.
- **Trigger-anchored `transform-origin`**: Popovers, dropdowns, menus, and tooltips must scale from their trigger (`var(--transform-origin)`, Radix `--radix-popover-content-transform-origin`, or placement-matched origin), never `center`.
- **Modal exemption**: Viewport-centered modals and dialogs stay anchored at `transform-origin: center`.
- **Percentage translations**: Prefer `translateY(100%)` / `translateX(-100%)` over hardcoded pixel offsets so drawers and toasts adapt to their own rendered dimensions.

## 5. Interruptibility, Unmount Lifecycle, Springs, and Asymmetric Timing

- **Interruptibility and unmount safety**: Rapidly triggered or reversible UI (toasts, toggles, gestures) should retarget mid-flight via CSS `transition`, WAAPI, or springs instead of `@keyframes` that restart from zero. Before recommending replacing `@keyframes` / `animate-in` / `animate-out` with CSS `transition` on an unmounting overlay, verify how unmount presence works:
  - **Safe for `transition` / spring**: Persistent DOM nodes, Base UI (`data-[starting-style]` / `data-[ending-style]`), or components using `forceMount` + Motion `AnimatePresence`.
  - **Radix `@radix-ui/react-presence` caveat**: Radix `Presence` detects exit completion via `getComputedStyle(node).animationName`; replacing exit `@keyframes` with CSS `transition` makes `animationName: none` and causes `0ms` instant unmount. Keep exit `@keyframes` on Radix `Presence` components (tuning curve, duration, and `scale(0.95)` instead) unless migrating presence management intentionally.
- **Entry/exit transitions without JS flashes**: For persistent or top-layer (`<dialog>`, `[popover]`) elements, pair `@starting-style` with CSS `transition` (add `transition-behavior: allow-discrete` and `overlay` only when animating `display: none` / top-layer exits, or use a `data-mounted` fallback for legacy browsers):
  ```css
  .toast {
    opacity: 1;
    transform: translateY(0);
    transition: opacity 400ms ease, transform 400ms ease;
    @starting-style {
      opacity: 0;
      transform: translateY(100%);
    }
  }
  ```
- **Springs**: Reserve for momentum drag, interruptible gestures, "alive" expanding surfaces, or decorative pointer tracking (interpolate pointer coordinates with `useSpring` rather than binding raw mouse coordinates).
  - Apple-style spring (recommended): `{ type: "spring", duration: 0.5, bounce: 0.2 }`
  - Physics spring: `{ type: "spring", mass: 1, stiffness: 100, damping: 10 }`
  - Keep `bounce` subtle (`0.1-0.3`); avoid bounce in standard productivity UI.
- **Asymmetric timing**: Run deliberate user-intent phases slowly (such as press-and-hold confirmation at `2s linear`) and snap system responses or release/cancel phases (`150-200ms var(--ease-out)`). Flag symmetric enter/exit timing on press-hold or hold-to-confirm interactions.

## 6. GPU Performance, Gestures, Polish, and Accessibility

- **GPU-composited properties**: Animate `transform` and `opacity`. Documented exceptions: `clip-path` (reveals, hold overlays, active-tab clipping, sliders) and measured-height accordions.
- **Rendering pitfalls to flag**:
  - `transition: all` or Tailwind `transition-all` (animates unintended layout and paint properties).
  - Animating layout or geometry properties (`width`, `height`, `margin`, `padding`, `inset`/`top`/`right`/`bottom`/`left`, `gap`, `border-width`, `flex`/`grid` sizing) outside measured-height accordions.
  - Updating a CSS custom property on a parent element per frame to drive child transforms (triggers subtree style recalculation; write `element.style.transform` directly on the target node).
  - Motion / Framer Motion `x`, `y`, `scale` shorthands under load when `package.json` uses `framer-motion` or `motion < 14.2` (run via main-thread `requestAnimationFrame` and drop frames when the page is busy; upgrade to `motion >= 14.2` or animate full `transform` strings). Flag `layout` / `layoutId` animations (always main-thread) when used on busy views where transform transitions suffice.
  - Main-thread JS `requestAnimationFrame` loops for predetermined motion that CSS transitions or WAAPI (`element.animate(...)`) can run on the compositor.
- **Gestures and drag**:
  - Support flick dismissal via velocity (`Math.abs(distance) / elapsedMs > ~0.11`), not distance threshold alone.
  - Apply rubber-band damping/friction beyond boundaries instead of abrupt hard stops.
  - Capture the pointer on drag start and ignore extra touch points while dragging (`if (isDragging) return`) to prevent multi-touch jumps.
- **Crossfade masking and bounded stagger**:
  - Bridge imperfect two-state crossfades with subtle `filter: blur(2px)` during the transition; keep animated blur `< 20px` to avoid GPU/Safari frame drops.
  - When animating a multi-item entrance on rare/first-time or occasional surfaces, stagger items by `30-80ms` while capping total cascade delay at `<= 250-300ms` (stagger only initial visible items, one entrance per container, non-blocking to input, and never stagger `Tens/day` filtered lists).
- **Accessibility and cohesion (verify project-wide config before flagging)**:
  - Respect `@media (prefers-reduced-motion: reduce)` / `motion-reduce:*` / `useReducedMotion()`: check global CSS resets and provider settings (such as `<MotionConfig reducedMotion="user">`) first; when unhandled, remove spatial movement, scale, and bounce while preserving gentle `opacity` or color transitions (`~150-200ms ease`) that aid comprehension.
  - Gate `:hover` transform animations behind `@media (hover: hover) and (pointer: fine)` to prevent sticky tap-hover states on touch devices (note: Tailwind CSS v4 `hover:*` already compiles inside `@media (hover: hover)`; check Tailwind version/config before flagging `hover:*` utilities).
  - Match motion personality to the product (crisp and restrained for dense tools and dashboards; warmer or bouncier only for playful surfaces). When uncertain whether motion improves feel, delete it.

## 7. On-Sight Escalation Triggers

Flag any of the following when verified in code and project configuration:

1. `transition: all` or `transition-all`
2. `scale(0)` / `scale-0` / `zoom-in-0` entrances, or pure-opacity entrances on floating overlays (popovers, dropdowns, menus, tooltips, dialogs; backdrops and in-flow crossfades excluded) outside reduced-motion mode
3. `ease-in` on any UI interaction, or weak built-in CSS easing on deliberate spatial UI transitions (Sonner-style toast `ease` and subtle hover color/opacity `ease` excepted)
4. Animation on keyboard shortcuts, command-palette toggles, or `100+/day` actions
5. Unjustified tweened UI duration `> 300ms` outside documented modal/drawer/toast/marketing exceptions (springs evaluated by settle feel)
6. `transform-origin: center` on trigger-anchored popovers, dropdowns, menus, or tooltips
7. `@keyframes` on rapidly re-triggered persistent UI (toasts, toggles) where CSS `transition` or springs work without breaking unmount presence
8. Animating layout properties (`width`, `height`, `margin`, `padding`, `inset`/`top`/`left`, `gap`, `border-width`, `flex`/`grid` sizing) outside measured-height accordions
9. Pre-`14.2` Motion / `framer-motion` `x`/`y`/`scale` shorthands under load (verified via `package.json`), or unnecessary `layout`/`layoutId` animations on busy views
10. Per-frame CSS variable updates on a parent element to drive child transforms
11. Spatial movement animation unhandled by component or global `prefers-reduced-motion` configuration
12. Ungated `:hover` transform animations where neither CSS nor Tailwind v4+ config gates hover by `@media (hover: hover)`
13. Symmetric enter/exit timing on press-and-release or hold-to-confirm interactions
14. Simultaneous bulk entrance on an already-animated rare/occasional group where a bounded `30-80ms` stagger (`<= 300ms` total cascade) belongs, or sluggish/unbounded stagger `> 80ms` per item

## 8. Remedial Preference Order and Reporting

Propose motion fixes in strict priority order (prefer earlier moves over later ones):

1. **Delete the animation** (keyboard-triggered, `100+/day`, or purposeless motion).
2. **Reduce it** (shorter duration, smaller offset/scale, fewer animated properties).
3. **Fix easing** (replace `ease-in` or weak built-in curves with `--ease-out`, `--ease-in-out`, or `--ease-drawer`).
4. **Fix origin and physicality** (anchor `transform-origin` to trigger; replace `scale(0)` with `scale(0.95)` + `opacity: 0`).
5. **Make it interruptible** (replace `@keyframes` with CSS `transition` + `@starting-style`, WAAPI, or a spring when unmount presence permits).
6. **Move it to the GPU** (replace layout properties, `transition: all`, pre-`14.2` shorthands under load, or parent CSS variables with direct `transform` and `opacity`).
7. **Make timing asymmetric** (slow deliberate input, snap system response).
8. **Polish** (`blur(2px)` crossfade bridge, bounded `30-80ms` stagger, velocity-based gesture dismissal).
9. **Add accessibility and cohesion** (`prefers-reduced-motion`, hover/pointer media gating, personality alignment).

When reporting UI motion findings, place snippet-level replacements in one concise summary table citing exact values from this reference, and keep prose findings focused on severity, impact, and grouped root causes without repeating the raw code diff:

| Location | Before | After | Why |
| --- | --- | --- | --- |
| `src/Menu.css:14` | `transition: all 350ms ease-in` | `transition: opacity 180ms var(--ease-out), transform 180ms var(--ease-out)` | Explicit GPU properties, `<250ms` dropdown budget, responsive `ease-out` |
| `src/Popover.css:28` | `transform: scale(0); transform-origin: center` | `transform: scale(0.95); opacity: 0; transform-origin: var(--transform-origin)` | Anchors popover to trigger and avoids materializing from zero |

When static inspection cannot confirm runtime feel (such as coordinated multi-property transitions or touch gestures), recommend verifying at 2-5x slow motion in the browser DevTools Animations panel or on a physical touch device.
