// A name written where it stands: Enter and leaving keep it, Escape does not,
// and an empty one is no name, so the old one stays. `gone` hears that the field is.
export function rename(host, box, { value, max = 80, prop = 'label', keep, gone } = {}) {
  if (box.querySelector('input.rename')) return;
  const field = Object.assign(document.createElement('input'), { className: 'rename', value, maxLength: max, type: 'text', autocomplete: 'off', spellcheck: false });
  field.setAttribute('aria-label', `Name of ${value}`);
  field.style.cssText = 'position:absolute;inset:0;z-index:9;width:100%;height:100%;min-width:0;border:0;padding:0 4px;background:var(--pro-field);color:var(--pro-text);box-shadow:inset 0 0 0 1px var(--pro-accent);border-radius:var(--pro-radius);font:var(--pro-type-size)/1 var(--pro-font);outline:none;user-select:text;-webkit-user-select:text';
  const was = box.style.position;
  if (getComputedStyle(box).position === 'static') box.style.position = 'relative';
  box.append(field);
  field.focus(); field.select();
  let done = false;
  const close = (is) => {
    if (done) return;
    done = true;
    const to = field.value.trim(), back = field.matches(':focus');
    field.remove(); box.style.position = was; gone?.();
    if (back) host.focus?.({ preventScroll: true });
    if (!is || !to || to === value) return;
    if (keep) keep(to); else { host[prop] = to; host.emit('change', { from: { [prop]: value }, to: { [prop]: to }, prop }); }
  };
  field.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.isComposing) return; if (e.key === 'Enter') close(true); if (e.key === 'Escape') { e.preventDefault(); close(false); } });
  field.addEventListener('blur', () => close(true));
  for (const t of ['pointerdown', 'mousedown', 'click', 'dblclick', 'input', 'change', 'contextmenu']) field.addEventListener(t, (e) => e.stopPropagation());
  return field;
}
