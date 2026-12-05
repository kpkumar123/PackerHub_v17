import { SITE } from '../config/site.js';
import { states } from '../data/states.js';
import { cities } from '../data/cities.js';
import { services } from '../data/services.js';
import { abs, stateUrl, cityUrl } from '../lib/paths.js';
import { blogPosts, pageContent } from '../lib/content.js';
import { fromHq } from '../lib/geo.js';
import { routes, routesHubPath, routeLabel, routePlans } from '../lib/routes.js';
import { servicePages, servicePath } from '../data/service-pages.js';
import { allAreas } from '../data/areas.js';
import { allNearPages, nearTownsOf } from '../data/nearby.js';
import { inr } from '../lib/estimator.js';

// llms.txt: a plain-text map of the site for AI answer engines (llmstxt.org layout: H1, blockquote, then H2 link lists
// with one-line descriptions). Facts only, generated from data. It does not influence Google Search ranking.
export function GET() {
  const a = SITE.address;
  const lines = [
    `# ${SITE.name}`,
    '',
    `> ${SITE.entity}`,
    '',
    `Services: ${services.map((s) => s.name.toLowerCase()).join(', ')}. A free survey comes first and a written quote follows it; GST is charged extra. Prices for each city are published on that city's page.`,
    '',
    '## Contact',
    `- Phone and WhatsApp: ${SITE.phoneDisplay}`,
    `- Email: ${SITE.email}`,
    `- Office: ${a.street}, ${a.locality}, ${a.region} ${a.postalCode}, India`,
    `- Hours: every day, all day (${SITE.hours.schema})`,
    '',
    '## Main pages',
    `- [Home](${abs('/')}): services, coverage of ${cities.length} cities in ${states.length} states, free quote form`,
    `- [Contact](${abs('/contact/')}): phone, WhatsApp, email, office address and map`,
    `- [Moving cost estimator](${abs('/moving-cost-estimator/')}): free tool, instant price range for house, bike and car moves between any two of ${cities.length} cities, truck size recommendation and photo-based item scanner; prices come from each city's published rate table, GST extra`,
    `- [AI video survey](${abs('/ai-video-survey/')}): free tool, record a walk-through video of your home, the AI lists furniture and appliances from still frames cut on the phone (the video is not uploaded), then the estimator shows the truck size and a price range; the free survey fixes the written quote`,
    `- [Track your move](${abs('/track-your-move/')}): booking ID plus last 4 digits of the customer's mobile shows move stages and live truck position after loading`,
    `- [Trust and verification](${abs('/trust/')}): office address, GST and IBA details when published, how movers are verified, real customer reviews only`,
    ...Object.entries(pageContent).map(
      ([k, m]) => `- [${m.frontmatter?.title ?? k}](${abs(`/${k}/`)}): ${m.frontmatter?.description ?? 'Information page'}`
    ),
    '',
    '## Service pages',
    ...servicePages.map((s) => `- [${s.name}](${abs(servicePath(s))}): ${s.metaDescription}`),
    '',
    `Machine-readable company facts: ${abs('/facts.json')}`,
    '',
    '## Site structure',
    `- ${1 + states.length + cities.length + routes.length + servicePages.length + allAreas.length + allNearPages.length} core pages: 1 home page, ${states.length} state pages (${states.map((s) => s.name).join(', ')}), ${cities.length} city pages (20 per state), ${routes.length} intercity route pages, ${servicePages.length} service pages, ${allAreas.length} local area pages and ${allNearPages.length} near-town pages`,
    `- State: ${SITE.url}/{state}/  City: ${SITE.url}/{state}/{city}/  Area: ${SITE.url}/{state}/{city}/{area}/ (15 to 40 areas per city)`,
    `- Near our service locations: ${SITE.url}/{state}/{city}/near/{town}/ (the towns around each city; 15 per city)`,
    `- Route: ${SITE.url}/packers-and-movers-{origin}-to-{destination}/`,
    `- Sitemaps: ${['core', 'areas', 'near', 'blog', 'images'].map((g) => abs(`/sitemap-${g}.xml`)).join(', ')} (index: ${abs('/sitemap.xml')})`,
    `- Ask the AI move assistant on any city, area or near-town page; it answers from that page's published prices and never invents a price`,
    '',
    '## States',
    ...states.map(
      (s) =>
        `- [Packers and movers in ${s.name}](${abs(stateUrl(s))}): ${cities.filter((c) => c.state === s.slug).length} cities with price tables`
    ),
    '',
    ...states.flatMap((s) => [
      `## Cities in ${s.name}`,
      ...cities
        .filter((c) => c.state === s.slug)
        .map((c) => `- [Packers and movers in ${c.name}](${abs(cityUrl(c))}): rate list, local areas and FAQ for ${c.name}; ${fromHq(c)} km straight-line from the ${a.locality} office${nearTownsOf(c).length ? `; towns near ${c.name}: ${nearTownsOf(c).slice(0, 5).map((t) => t.name).join(', ')}` : ''}`),
      '',
    ]),
  ];
  lines.push(
    '## Moving routes',
    `- [City to city routes](${abs(routesHubPath)}): all ${routes.length} intercity routes with distance, delivery time and starting prices`,
    ...routes.map((r) => `- [Packers and movers ${routeLabel(r)}](${abs(r.path)}): ${r.distanceKm} km, ${r.transitTime}; 1 BHK on the Basic plan from ${inr(routePlans(r).basic)}, GST extra`),
    ''
  );
  const posts = blogPosts();
  if (posts.length) {
    lines.push('## Blog', `- [All moving guides](${abs('/blog/')}): ${posts.length} guides for 100 cities`, '');
    for (const s of states) {
      const list = posts.filter((p) => p.frontmatter.state === s.slug);
      if (!list.length) continue;
      lines.push(`## ${s.name} moving guides`, ...list.map((p) => `- [${p.frontmatter.title}](${abs(`/blog/${p.slug}/`)}): ${p.frontmatter.description ?? ''}`.trimEnd()), '');
    }
  }
  lines.push('## Optional', `- [Full reference](${abs('/llms-full.txt')}): every city with its FAQ, plus the text of the main pages`, `- [Sitemap](${abs('/sitemap.xml')})`, '');
  return new Response(lines.join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
