import { useEditorStore } from '../store/editorStore';

interface Origin {
  x: number;
  y: number;
}

/**
 * Toggle between dark / light themes with a polished animation.
 *
 * - When the View Transitions API is available (modern WebKit/Chromium), the
 *   new theme is revealed with a circular clip-path expanding from the click
 *   origin — a crisp, IDEA/macOS-style reveal.
 * - Otherwise (or with reduced-motion), it falls back to a brief global
 *   color cross-fade.
 *
 * @param origin The point the reveal should expand from (usually the toggle
 *   button center). Defaults to the top-right corner where the button sits.
 */
export function toggleThemeAnimated(origin?: Origin): void {
  const store = useEditorStore.getState();
  const next = store.theme === 'dark' ? 'light' : 'dark';

  // Apply the theme synchronously so the transition snapshot captures the
  // correct "after" state, then update the store for persistence + icon state.
  const apply = () => {
    document.documentElement.classList.toggle('dark', next === 'dark');
    store.toggleTheme();
  };

  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const supportsViewTransition =
    typeof (document as Document & {
      startViewTransition?: (cb: () => void) => { ready: Promise<void> };
    }).startViewTransition === 'function';

  // Fallback: brief global color cross-fade (also used for reduced-motion).
  if (prefersReduced || !supportsViewTransition) {
    const root = document.documentElement;
    root.classList.add('theme-fade');
    apply();
    window.setTimeout(() => root.classList.remove('theme-fade'), 480);
    return;
  }

  const x = origin?.x ?? window.innerWidth - 40;
  const y = origin?.y ?? 40;
  // Radius must reach the farthest corner so the reveal fully covers the screen.
  const endRadius = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y)
  );

  // The two directions are mutual inverses (an iris opening vs. closing):
  //  - to dark : the NEW (dark) theme circle EXPANDS from the origin.
  //  - to light: the OLD (dark) theme circle SHRINKS back into the origin,
  //              revealing the light theme underneath — i.e. the reverse
  //              playback of the expand.
  const reverse = next === 'light';

  const smallCircle = `circle(0px at ${x}px ${y}px)`;
  const fullCircle = `circle(${endRadius}px at ${x}px ${y}px)`;

  const root = document.documentElement;
  // While reversing, the disappearing OLD layer must sit on top so its
  // shrinking clip reveals the layer below (see index.css).
  if (reverse) root.classList.add('theme-reverse');

  const doc = document as Document & {
    startViewTransition: (cb: () => void) => {
      ready: Promise<void>;
      finished: Promise<void>;
    };
  };
  const transition = doc.startViewTransition(apply);

  transition.ready
    .then(() => {
      root.animate(
        {
          clipPath: reverse
            ? [fullCircle, smallCircle] // shrink / collapse
            : [smallCircle, fullCircle], // expand / reveal
        },
        {
          duration: 500,
          // ease-out for the expand; its mirrored curve for the shrink so the
          // reverse direction truly reads as a rewind of the forward one.
          easing: reverse
            ? 'cubic-bezier(0.8, 0, 0.6, 1)'
            : 'cubic-bezier(0.4, 0, 0.2, 1)',
          // Animate the OLD layer when reversing, the NEW layer when expanding.
          pseudoElement: reverse
            ? '::view-transition-old(root)'
            : '::view-transition-new(root)',
        }
      );
    })
    .catch(() => {
      /* transition may be skipped; theme is already applied */
    });

  transition.finished.finally(() => root.classList.remove('theme-reverse'));
}
