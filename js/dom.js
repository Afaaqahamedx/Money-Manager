// Builds elements. Text is always set as text, never as HTML.
export function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}
export const card = (title, text, ...extra) =>
  el('section', { className: 'glass card' }, el('h2', { textContent: title }), el('p', { textContent: text }), ...extra);
export const link = (href, textContent) => el('a', { href, textContent, className: 'btn' });
export const screen = (title, ...cards) =>
  [el('h1', { textContent: title }), el('div', { className: 'grid' }, ...cards)];

export const button = (textContent, onclick, extra = {}) =>
  el('button', { type: 'button', className: 'btn', textContent, onclick, ...extra });
export const field = (label, control) => el('label', { className: 'field' }, label, control);
export function select(options, value) {
  const s = el('select', {}, ...options.map(([v, t]) => el('option', { value: v, textContent: t })));
  if (value !== undefined) s.value = value;
  return s;
}
export const refresh = () => dispatchEvent(new Event('hashchange'));
export function toast(message, undo) {
  document.querySelector('.toast')?.remove();
  const box = el('div', { className: 'toast glass', role: 'status' }, message);
  if (undo) box.append(button('Undo', async () => { box.remove(); await undo(); refresh(); }));
  document.body.append(box);
  setTimeout(() => box.remove(), 6000);
}
