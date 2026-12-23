import { escapeAttrValue, FilterXSS, friendlyAttrValue, parseAttr } from 'xss';

/** Tags whose content is code or form data, not text to show. */
const removedWithContent = ['script', 'style', 'textarea', 'option'];

const renamedTags = new Map([
  ['b', 'strong'],
  ['i', 'em'],
  // The course page already uses h1 and h2.
  ...['h1', 'h2', 'h4', 'h5', 'h6'].map((tag) => [tag, 'h3'] as const),
]);

/** Returns an empty string for a link that is missing or not safe. */
const cleanHref = (value: string) => {
  // Decodes the value first, so "&#106;avascript:" cannot hide its scheme.
  const href = friendlyAttrValue(value);
  if (!href) return '';
  if (/^(https?:|mailto:|[/#])/i.test(href)) return href;
  // Any other scheme, such as "javascript:", can run code when clicked.
  if (/^[a-z][a-z\d+.-]*:/i.test(href)) return '';
  // Without "https://", the browser reads "example.com" as a page on this site.
  return `https://${href}`;
};

const cleanLink = (html: string) => {
  let href = '';
  parseAttr(html.slice('<a'.length, -1), (name, value) => {
    if (name === 'href') href = cleanHref(value);
    return '';
  });
  const hrefAttribute = href && ` href="${escapeAttrValue(href)}"`;
  return `<a${hrefAttribute} rel="nofollow noopener">`;
};

const formattingFilter = new FilterXSS({
  whiteList: {
    ...{ p: [], br: [], strong: [], em: [], u: [], h3: [] },
    ...{ ul: [], ol: [], li: [], a: [] },
    ...{ table: [], thead: [], tbody: [], tr: [] },
    th: ['colspan', 'rowspan'],
    td: ['colspan', 'rowspan'],
  },
  stripIgnoreTag: true,
  stripIgnoreTagBody: removedWithContent,
  onTag: (tag, html, { isClosing }) => {
    if (tag === 'a' && !isClosing) return cleanLink(html);
    const newTag = renamedTags.get(tag);
    if (newTag) return isClosing ? `</${newTag}>` : `<${newTag}>`;
  },
});

const textFilter = new FilterXSS({
  whiteList: {},
  stripIgnoreTag: true,
  stripIgnoreTagBody: removedWithContent,
});

/**
 * Closes tags left open and removes closing tags without a match, so the text cannot
 * change the page around it. Only for filtered HTML, where attributes never contain ">".
 */
const balanceTags = (html: string) => {
  const openTags: string[] = [];
  const closeFrom = (index: number) =>
    openTags
      .splice(index)
      .reverse()
      .map((tag) => `</${tag}>`)
      .join('');

  const balanced = html.replace(
    /<(\/?)([a-z\d]+)[^>]*>/g,
    (match, slash: string, tag: string) => {
      if (tag === 'br') return '<br />';
      if (!slash) {
        openTags.push(tag);
        return match;
      }
      const index = openTags.lastIndexOf(tag);
      return index === -1 ? '' : closeFrom(index);
    }
  );
  return balanced + closeFrom(0);
};

/**
 * Keeps only the tags the course editor can make, so saved text cannot run scripts.
 * Allows the same tags as `cleanHtml` in the frontend.
 */
export const cleanHtml = (html: string) =>
  balanceTags(formattingFilter.process(html));

/** False when only tags and spaces are left, such as in "<p>&nbsp;</p>". */
export const hasText = (html: string) =>
  textFilter
    .process(html)
    .replace(/&(nbsp|#160|#xa0);/gi, ' ')
    .trim() !== '';
