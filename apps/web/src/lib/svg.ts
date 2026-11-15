// The SVG of a picture as an image source: the markup goes into a data URL, never into the page as HTML.

/** `data:image/svg+xml` of one <svg> element, percent-encoded (safe for an <img src>; scripts do not run in an image). */
export const svgDataUrl = (svg: string): string => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
