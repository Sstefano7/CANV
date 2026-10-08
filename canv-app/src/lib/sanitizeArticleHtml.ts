const ALLOWED_TAGS = new Set(['P', 'BR', 'H2', 'H3', 'STRONG', 'EM', 'U', 'UL', 'OL', 'LI', 'A']);

/** Defense in depth for previously stored articles and editor previews. */
export function sanitizeArticleHtml(input: string): string {
  if (typeof window === 'undefined' || typeof DOMParser === 'undefined') return '';
  const document = new DOMParser().parseFromString(input, 'text/html');
  for (const element of Array.from(document.body.querySelectorAll('*'))) {
    if (!ALLOWED_TAGS.has(element.tagName)) {
      if (element.tagName === 'SCRIPT' || element.tagName === 'STYLE') element.remove();
      else element.replaceWith(...Array.from(element.childNodes));
      continue;
    }
    for (const attribute of Array.from(element.attributes)) {
      if (element.tagName !== 'A' || attribute.name.toLowerCase() !== 'href') {
        element.removeAttribute(attribute.name);
        continue;
      }
      const href = attribute.value.trim();
      if (!/^(https?:|mailto:|\/)/i.test(href)) element.removeAttribute(attribute.name);
    }
  }
  return document.body.innerHTML;
}
