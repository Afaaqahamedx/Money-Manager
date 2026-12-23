// Digits, one decimal point, two decimal places, Indian commas. Anything else is refused.
export function formatTyped(text) {
  const raw = String(text).replace(/[,₹\s]/g, '');
  if (!/^\d{0,10}(\.\d{0,2})?$/.test(raw)) return null;
  const [whole, decimals] = raw.split('.');
  const grouped = whole === '' ? (decimals === undefined ? '' : '0') : Number(whole).toLocaleString('en-IN');
  return decimals === undefined ? grouped : `${grouped}.${decimals}`;
}
export function moneyInput(input) {
  let previous = formatTyped(input.value) ?? input.value;
  input.value = previous;
  input.autocomplete = 'off';
  input.addEventListener('input', () => {
    const caret = input.selectionStart ?? input.value.length;
    const next = formatTyped(input.value);
    if (next === null) {
      const back = Math.max(0, caret - (input.value.length - previous.length));
      input.value = previous;
      input.setSelectionRange(back, back);
      return;
    }
    // Put the cursor after the same number of digits, ignoring commas.
    let left = input.value.slice(0, caret).replace(/[^\d.]/g, '').length, at = 0;
    while (at < next.length && left > 0) if (next[at++] !== ',') left--;
    input.value = previous = next;
    input.setSelectionRange(at, at);
  });
  return input;
}
