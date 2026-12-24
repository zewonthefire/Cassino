/** Runs in the page: a phone whose texts are set larger multiplies every size of letters and every fixed line height. */
export function agrandir(k) {
  // "600 17px/24px var(--police)": the size, then the height of a line when it is in pixels.
  const font = (x) => {
    let depth = 0;
    const parts = [''];
    for (const c of x) {
      if (c === '(') depth++;
      if (c === ')') depth--;
      if (!depth && (c === ' ' || c === '/')) parts.push(c, '');
      else parts[parts.length - 1] += c;
    }
    const at = parts.findIndex((p) => /^[\d.]+px$|^calc\(|^var\(--(petit|moyen|corps|rang|nom)/.test(p));
    if (at < 0) return x;
    parts[at] = `calc(${k} * ${parts[at]})`;
    if (parts[at + 1] === '/' && /px/.test(parts[at + 2])) parts[at + 2] = `calc(${k} * ${parts[at + 2]})`;
    return parts.join('');
  };
  const go = (rules) => {
    for (const x of rules) {
      if (x.cssRules?.length) go(x.cssRules);
      if (!x.style) continue;
      const raw = x.style.getPropertyValue('font');
      if (raw) x.style.setProperty('font', font(raw), x.style.getPropertyPriority('font'));
      else {
        const [size, line] = [x.style.getPropertyValue('font-size'), x.style.getPropertyValue('line-height')];
        if (size && !/^[\d.]+(em|%)$/.test(size)) x.style.setProperty('font-size', `calc(${k} * ${size})`);
        if (/px/.test(line)) x.style.setProperty('line-height', `calc(${k} * ${line})`);
      }
    }
  };
  for (const s of document.styleSheets) go(s.cssRules);
  window.dispatchEvent(new Event('resize'));
}
