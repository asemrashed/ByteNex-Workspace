import sanitizeHtml from "sanitize-html";

const ALLOWED_TAGS = [
  "p",
  "br",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "del",
  "mark",
  "h1",
  "h2",
  "h3",
  "h4",
  "ul",
  "ol",
  "li",
  "blockquote",
  "pre",
  "code",
  "a",
  "img",
  "hr",
  "div",
  "label",
  "input",
  "span",
];

/**
 * Sanitize Tiptap / user-supplied HTML strictly before rendering or saving.
 * Supports TaskList / TaskItem checkboxes cleanly.
 */
export function sanitizeRichHtml(dirty: string): string {
  return sanitizeHtml(dirty, {
    allowedTags: ALLOWED_TAGS,
    allowedAttributes: {
      a: ["href", "target", "rel"],
      img: ["src", "alt", "title", "width", "style"],
      mark: ["data-color", "style"],
      ul: ["data-type"],
      li: ["data-type", "data-checked"],
      input: ["type", "checked", "disabled"],
      div: ["data-type"],
      "*": [],
    },
    allowedStyles: {
      img: {
        width: [/^\d+(px|%)$/],
        "max-width": [/^100%$/],
        height: [/^auto$/],
      },
      mark: {
        "background-color": [/^#[0-9a-fA-F]{3,8}$/, /^rgb\(/],
      },
    },
    allowedSchemes: ["http", "https", "mailto"],
    allowedSchemesByTag: {
      img: ["http", "https", "data"],
    },
    transformTags: {
      a: sanitizeHtml.simpleTransform("a", {
        target: "_blank",
        rel: "noopener noreferrer",
      }),
    },
  });
}

/**
 * Count completed & total checklist items inside Tiptap HTML.
 */
export function getChecklistProgress(html: string | null | undefined): {
  total: number;
  done: number;
} {
  if (!html) return { total: 0, done: 0 };
  const matches = html.match(/<li[^>]*data-type=["']taskItem["'][^>]*>/gi) || [];
  let done = 0;
  for (const tag of matches) {
    if (/data-checked=["']true["']/i.test(tag)) done += 1;
  }
  return { total: matches.length, done };
}
