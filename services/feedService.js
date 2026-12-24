import { absoluteMediaUrls, createExcerpt, decodeHtmlEntities, escapeHtml } from '../public/assets/js/shared/text.js';

// Fixed like the canonical address in views/readPost.ejs: feed readers recognise a post by its address,
// so it must not depend on the host name of a request.
export const SITE_URL = 'https://speculumx.at';
export const FEED_PATH = '/feed.xml';

const FEED_TITLE = 'Sub specie aeternitatis';
const FEED_DESCRIPTION = 'Ein Blog über Philosophie und alles, was mich sonst so interessiert.';
const EXCERPT_LENGTH = 300;

// Characters that XML 1.0 does not allow, not even escaped. One of them makes the whole feed unreadable.
// eslint-disable-next-line no-control-regex
const INVALID_XML = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;
const xmlText = (value) => escapeHtml(String(value ?? '').replace(INVALID_XML, ''));
// "]]>" would end the section early, so it is split over two sections
const cdata = (value) => `<![CDATA[${String(value ?? '').replace(INVALID_XML, '').replaceAll(']]>', ']]]]><![CDATA[>')}]]>`;

const postUrl = (post) => `${SITE_URL}/blogpost/${encodeURIComponent(String(post.slug || post.id))}`;

/**
 * Feed readers show a post outside the site, where relative addresses lead nowhere.
 * Looks at tags only, not at code samples.
 * @param {string} html
 * @param {string} base - address of the post
 * @returns {string}
 */
function absoluteUrls(html, base) {
  return absoluteMediaUrls(html).replace(/<[a-z][^>]*>/gi, tag => tag.replace(
    /(\s(?:src|href|poster)=)(["'])(.*?)\2/gi,
    (attribute, name, quote, address) => {
      if (/^\s*[a-z][a-z0-9+.-]*:/i.test(address)) return attribute;
      try {
        return `${name}${quote}${new URL(address, base).href}${quote}`;
      } catch {
        return attribute;
      }
    },
  ));
}

function feedItem(post) {
  const url = postUrl(post);
  const content = post.content || '';
  const author = post.author && post.author !== 'author' ? post.author : '';
  const lines = [
    `<title>${xmlText(decodeHtmlEntities(post.title || ''))}</title>`,
    `<link>${xmlText(url)}</link>`,
    `<guid isPermaLink="true">${xmlText(url)}</guid>`,
    `<pubDate>${new Date(post.created_at).toUTCString()}</pubDate>`,
    ...(author ? [`<dc:creator>${xmlText(decodeHtmlEntities(author))}</dc:creator>`] : []),
    ...(Array.isArray(post.tags) ? post.tags : []).map(tag => `<category>${xmlText(decodeHtmlEntities(tag))}</category>`),
    `<description>${xmlText(createExcerpt(content, EXCERPT_LENGTH))}</description>`,
    `<content:encoded>${cdata(absoluteUrls(content, url))}</content:encoded>`,
  ];
  return `    <item>\n${lines.map(line => `      ${line}`).join('\n')}\n    </item>`;
}

/**
 * RSS 2.0 feed with the full text of the given posts. The same posts always give the same document,
 * so a reader that already has it gets a 304 (ETag).
 * @param {Array<object>} posts - published posts, newest first
 * @returns {string}
 */
export function buildFeed(posts) {
  const changes = posts.map(post => new Date(post.updated_at || post.created_at).getTime()).filter(Number.isFinite);
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:dc="http://purl.org/dc/elements/1.1/">',
    '  <channel>',
    `    <title>${xmlText(FEED_TITLE)}</title>`,
    `    <link>${SITE_URL}/</link>`,
    `    <atom:link href="${SITE_URL}${FEED_PATH}" rel="self" type="application/rss+xml"/>`,
    `    <description>${xmlText(FEED_DESCRIPTION)}</description>`,
    '    <language>de</language>',
    ...(changes.length ? [`    <lastBuildDate>${new Date(Math.max(...changes)).toUTCString()}</lastBuildDate>`] : []),
    ...posts.map(feedItem),
    '  </channel>',
    '</rss>',
  ];
  return `${lines.join('\n')}\n`;
}
