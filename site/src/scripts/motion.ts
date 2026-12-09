// Motion-константы для JS — docs/UI_SPEC.md §3.1. CSS-переменные — src/styles/motion.css.

export interface Spring {
  stiffness: number;
  damping: number;
  mass: number;
}

/** Пружина gooey-индикатора шапки (UI_SPEC §1) */
export const SPRING_NAV: Spring = { stiffness: 380, damping: 28, mass: 1 };

/** Пружина вкладок «Дизайн», «Визуал» (UI_SPEC §3.6) */
export const SPRING_TABS: Spring = { stiffness: 300, damping: 24, mass: 1 };

export const prefersReducedMotion = (): boolean =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;
