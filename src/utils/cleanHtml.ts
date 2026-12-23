import sanitizeHtml from 'sanitize-html';

/**
 * Keeps only the tags the course editor can make, so saved text cannot run scripts.
 * Allows the same tags as `cleanHtml` in the frontend.
 */
export const cleanHtml = (html: string) =>
  sanitizeHtml(html, {
    allowedTags: [
      ...['p', 'br', 'strong', 'em', 'u', 'h3', 'ul', 'ol', 'li', 'a'],
      ...['table', 'thead', 'tbody', 'tr', 'th', 'td'],
    ],
    allowedAttributes: {
      a: ['href', 'rel'],
      th: ['colspan', 'rowspan'],
      td: ['colspan', 'rowspan'],
    },
    allowedSchemes: ['http', 'https', 'mailto'],
    transformTags: {
      b: 'strong',
      i: 'em',
      // The course page already uses h1 and h2.
      h1: 'h3',
      h2: 'h3',
      h4: 'h3',
      h5: 'h3',
      h6: 'h3',
      a: (tagName, { href = '' }) => ({
        tagName,
        attribs: {
          // Without "https://", the browser reads "example.com" as a page on this site.
          href: /^([a-z][a-z\d+.-]*:|[/#])/i.test(href)
            ? href
            : `https://${href}`,
          rel: 'nofollow noopener',
        },
      }),
    },
  });

/** False when only tags and spaces are left, such as in "<p>&nbsp;</p>". */
export const hasText = (html: string) =>
  sanitizeHtml(html, { allowedTags: [], allowedAttributes: {} }).trim() !== '';
