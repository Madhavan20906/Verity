// Motion language: ink and paper. Things are drawn, pressed, swept and settled; nothing bounces.
export const EASE_ENTER = [0.2, 0.8, 0.2, 1] as const;
export const EASE_EXIT = [0.4, 0, 1, 1] as const;

export const DURATION = { micro: 0.14, standard: 0.24, signature: 0.45 } as const;
export const STAGGER = 0.04;

export const settle = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0, transition: { duration: DURATION.standard, ease: EASE_ENTER } },
  exit: { opacity: 0, transition: { duration: DURATION.micro, ease: EASE_EXIT } },
};

export const staggered = (i: number) => ({
  ...settle,
  animate: { ...settle.animate, transition: { ...settle.animate.transition, delay: Math.min(i, 8) * STAGGER } },
});
