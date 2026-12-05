import { SITE } from '../config/site.js';

// Everything public is open to search engines and AI answer engines on purpose.
// Each bot has its own group, and a crawler obeys ONLY the most specific group that names it, so the private
// paths must be repeated inside every group (otherwise "User-agent: Googlebot / Allow: /" would re-open /admin/).
const bots = [
  'Googlebot', 'Googlebot-Image', 'Bingbot', 'Applebot', 'DuckDuckBot',
  'GPTBot', 'OAI-SearchBot', 'ChatGPT-User',
  'ClaudeBot', 'Claude-User', 'Claude-SearchBot', 'anthropic-ai',
  'PerplexityBot', 'Perplexity-User',
  'Google-Extended', 'Applebot-Extended', 'CCBot', 'Bytespider', 'cohere-ai', 'Meta-ExternalAgent', 'Amazonbot', 'DuckAssistBot', 'MistralAI-User',
];
const rules = ['Allow: /', 'Disallow: /admin/', 'Disallow: /api/', 'Disallow: /staff/', 'Disallow: /driver/', 'Disallow: /pay/', 'Disallow: /*?utm_', 'Disallow: /*?fbclid=', 'Disallow: /*?gclid='];

export function GET() {
  const body = [
    `# ${SITE.name} robots.txt (${SITE.url})`,
    'User-agent: *',
    ...rules,
    '',
    ...bots.flatMap((b) => [`User-agent: ${b}`, ...rules, '']),
    `Sitemap: ${SITE.url}/sitemap.xml`,
    `Sitemap: ${SITE.url}/sitemap-all.xml`,
    ...['core', 'areas', 'near', 'blog', 'images'].map((g) => `Sitemap: ${SITE.url}/sitemap-${g}.xml`),
    `# AI summary of this site: ${SITE.url}/llms.txt (full reference: ${SITE.url}/llms-full.txt)`,
    '',
  ].join('\n');
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
