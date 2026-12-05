import { SITE } from '../config/site.js';
import { abs } from '../lib/paths.js';
import { blogPosts } from '../lib/content.js';

const esc = (s = '') => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function GET() {
  const items = blogPosts()
    .map(
      (p) => `  <item>
    <title>${esc(p.frontmatter.title)}</title>
    <link>${abs(`/blog/${p.slug}/`)}</link>
    <guid isPermaLink="true">${abs(`/blog/${p.slug}/`)}</guid>
    ${p.frontmatter.date ? `<pubDate>${new Date(p.frontmatter.date).toUTCString()}</pubDate>` : ''}
    <description>${esc(p.frontmatter.description)}</description>
  </item>`
    )
    .join('\n');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
  <title>${esc(SITE.name)} blog</title>
  <link>${abs('/blog/')}</link>
  <description>Articles from ${esc(SITE.name)}</description>
  <language>en-in</language>
${items}
</channel></rss>
`;
  return new Response(xml, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } });
}
