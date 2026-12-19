import tokens from './tokens.css';

// The tokens stand in the stylesheet. A page that did not link it gets them here.
export const page = typeof document !== 'undefined';
if (page && !getComputedStyle(document.documentElement).getPropertyValue('--pro-row')) {
  const s = new CSSStyleSheet();
  s.replaceSync(tokens);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, s];
}
