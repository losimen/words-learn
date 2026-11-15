// Inline line icons: 24 px box, 1.5 px stroke, currentColor. Decorative — the control that shows one carries the label.
import type { ReactNode } from 'react';

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

/** Training: an index card with its red line. */
export const IconTrain = () => (
  <Icon>
    <rect x="3.75" y="5.75" width="16.5" height="12.5" rx="2" />
    <path d="M7 9.5h3.5M7 13.5h10" />
  </Icon>
);

/** Words: a ruled list. */
export const IconWords = () => (
  <Icon>
    <path d="M4.75 6.75h14.5M4.75 12h14.5M4.75 17.25h9" />
  </Icon>
);

/** Statistics: three ascending strokes. */
export const IconStats = () => (
  <Icon>
    <path d="M6.25 19v-5M12 19V9.5M17.75 19V5" />
  </Icon>
);

/** Settings: two sliders. */
export const IconSettings = () => (
  <Icon>
    <path d="M4.75 8.25h7.5M17.25 8.25h2M4.75 15.75h2M11.75 15.75h7.5" />
    <circle cx="14.75" cy="8.25" r="2.5" />
    <circle cx="9.25" cy="15.75" r="2.5" />
  </Icon>
);

export const IconClose = () => (
  <Icon>
    <path d="M6.75 6.75l10.5 10.5M17.25 6.75l-10.5 10.5" />
  </Icon>
);

export const IconSearch = () => (
  <Icon>
    <circle cx="10.75" cy="10.75" r="5.75" />
    <path d="M15 15l4.25 4.25" />
  </Icon>
);

export const IconPlus = () => (
  <Icon>
    <path d="M12 5.75v12.5M5.75 12h12.5" />
  </Icon>
);

/** Hide the on-screen keyboard: a keyboard with a chevron under it. */
export const IconKeyboardHide = () => (
  <Icon>
    <rect x="3.75" y="4.75" width="16.5" height="10" rx="2" />
    <path d="M7.5 8.25h.01M10.5 8.25h.01M13.5 8.25h.01M16.5 8.25h.01M8.5 11.5h7M9.75 18.25L12 20.25l2.25-2" />
  </Icon>
);
