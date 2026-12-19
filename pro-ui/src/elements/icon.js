// <pro-icon name="mic" label="Microphone">: a drawing in the colour of the words
// around it. Without a label it is only for the eye.
import { ProElement, sheet } from '../core/element.js';
import { icon, iconNames, registerIcons } from '../core/icons.js';

registerIcons({ 'freeze-off': '<path d="M8 2v3.5M8 10v4M2.8 5l3 1.7M9.7 9.2l3.5 1.8M2.8 11l4-2.3M10 7l3.2-2M2 2l12 12"/>' });
export class ProIcon extends ProElement {
  static props = { name: '', size: null, filled: false, label: '' };
  static css = sheet(':host { display: inline-block; vertical-align: middle; color: inherit; } .icon { width: var(--size, var(--pro-icon)); height: var(--size, var(--pro-icon)); }');
  draw() {
    this.shadowRoot.innerHTML = icon(this.filled && iconNames().includes(`${this.name}-filled`) ? `${this.name}-filled` : this.name);
    if (this.size) this.style.setProperty('--size', `calc(${this.size} * var(--pro-u))`); else this.style.removeProperty('--size');
    // The page may name it by `aria-label` too, and only what was written here is taken off again.
    const said = this.getAttribute('aria-label'), name = this.label || (said !== this._said && said) || null;
    if (this.label) this._said = this.label;
    for (const [attr, v] of [['role', name && 'img'], ['aria-label', name], ['aria-hidden', name ? null : 'true']]) if (v === null) this.removeAttribute(attr); else this.setAttribute(attr, v);
  }
}
ProIcon.define('pro-icon');
