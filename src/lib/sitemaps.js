// The URL groups behind the split sitemap. sitemap.xml is an index; each group is its own file so Search Console
// reports them separately (core / areas / near / blog) and one slow group never holds back the others.
// <lastmod> is the real content date, never the build date. changefreq and priority are left out on purpose (Google ignores both).
import { SITE } from '../config/site.js';
import { states } from '../data/states.js';
import { cities } from '../data/cities.js';
import { abs, stateUrl, cityUrl } from './paths.js';
import { isoDate } from './dates.js';
import { blogPosts, blogByState, blogPageCount, pageContent, cityContent, stateContent, areaContent, routeContent } from './content.js';
import { routes, routesHubPath } from './routes.js';
import { servicePages, servicePath } from '../data/service-pages.js';
import { allAreas, areaPath, areaKey } from '../data/areas.js';
import { allNearPages, nearPath } from '../data/nearby.js';
import { areaIndexable, nearIndexable } from './rollout.js';

const base = SITE.contentUpdated;
const day = (v, fallback) => isoDate(v, fallback);
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

export const SITEMAPS = [
  { file: 'sitemap-core.xml', label: 'core' },
  { file: 'sitemap-areas.xml', label: 'areas' },
  { file: 'sitemap-near.xml', label: 'near' },
  { file: 'sitemap-blog.xml', label: 'blog' },
  { file: 'sitemap-images.xml', label: 'images' },
];

// Image sitemap (blueprint module 37): the social/brand images on the home page, plus a city's own photo as soon as that city's
// .md file has an `image:` value (src/copy/cities/{city}.md). Cities without a photo are left out, so nothing is listed that is not on the page.
const imgUrl = (p) => (String(p).startsWith('http') ? p : `${SITE.url}${p}`);

const groups = {
  core: () => [
    { path: '/', lastmod: base },
    ...states.map((s) => ({ path: stateUrl(s), lastmod: day(stateContent[s.slug]?.frontmatter?.updated, base) })),
    ...cities.map((c) => ({ path: cityUrl(c), lastmod: day(cityContent[c.slug]?.frontmatter?.updated, base) })),
    { path: routesHubPath, lastmod: base },
    ...routes.map((r) => ({ path: r.path, lastmod: day(routeContent[r.slug]?.frontmatter?.updated, base) })),
    ...servicePages.map((s) => ({ path: servicePath(s), lastmod: day(s.updated, base) })),
    ...['/contact/', '/moving-cost-estimator/', '/ai-video-survey/', '/track-your-move/', '/trust/'].map((path) => ({ path, lastmod: base })),
    ...Object.entries(pageContent).map(([k, m]) => ({ path: `/${k}/`, lastmod: day(m.frontmatter?.updated, base) })),
  ],
  images: () => [
    {
      path: '/',
      lastmod: base,
      images: [
        { loc: imgUrl(SITE.ogImage), title: `${SITE.name} packers and movers` },
        { loc: imgUrl('/logo.png'), title: `${SITE.name} logo` },
        { loc: imgUrl(SITE.heroImages.home.src), title: SITE.heroImages.home.alt },
      ],
    },
    ...states.map((s) => ({
      path: stateUrl(s),
      lastmod: day(stateContent[s.slug]?.frontmatter?.updated, base),
      images: [{ loc: imgUrl(SITE.heroImages.state.src), title: `${SITE.heroImages.state.alt}. Packers and movers in ${s.name}.` }],
    })),
    ...cities
      .filter((c) => cityContent[c.slug]?.frontmatter?.image)
      .map((c) => {
        const fm = cityContent[c.slug].frontmatter;
        return { path: cityUrl(c), lastmod: day(fm.updated, base), images: [{ loc: imgUrl(fm.image), title: fm.imageAlt || `Packers and movers in ${c.name}` }] };
      }),
  ],
  areas: () =>
    allAreas
      .filter(({ city, area }) => areaIndexable(city, Boolean(areaContent[areaKey(city, area)])))
      .map(({ city, area }) => ({ path: areaPath(city, area), lastmod: day(areaContent[areaKey(city, area)]?.frontmatter?.updated, base) })),
  near: () => allNearPages.filter(({ city }) => nearIndexable(city)).map(({ city, town }) => ({ path: nearPath(city, town), lastmod: base })),
  blog: () => {
    const posts = blogPosts();
    if (!posts.length) return [];
    const top = posts[0].frontmatter.updated ?? posts[0].frontmatter.date;
    return [
      { path: '/blog/', lastmod: day(top, base) },
      ...Array.from({ length: Math.max(0, blogPageCount() - 1) }, (_, i) => ({ path: `/blog/page/${i + 2}/`, lastmod: day(top, base) })),
      ...states.filter((s) => blogByState(s.slug).length).map((s) => ({ path: `/blog/state/${s.slug}/`, lastmod: day(blogByState(s.slug)[0].frontmatter.updated ?? blogByState(s.slug)[0].frontmatter.date, base) })),
      ...posts.map((p) => ({ path: `/blog/${p.slug}/`, lastmod: day(p.frontmatter.updated ?? p.frontmatter.date, base) })),
    ];
  },
};

export const groupUrls = (label) => groups[label]();
const imageTags = (u) =>
  (u.images ?? []).map((i) => `<image:image><image:loc>${esc(i.loc)}</image:loc><image:title>${esc(i.title)}</image:title></image:image>`).join('');
export const urlsetXml = (urls) =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n` +
  urls.map((u) => `  <url><loc>${esc(abs(u.path))}</loc><lastmod>${u.lastmod}</lastmod>${imageTags(u)}</url>`).join('\n') +
  `\n</urlset>\n`;
export const indexXml = () => {
  const items = SITEMAPS.map((s) => {
    const urls = groups[s.label]();
    const last = urls.map((u) => u.lastmod).sort().pop() ?? base;
    return urls.length ? `  <sitemap><loc>${abs('/' + s.file)}</loc><lastmod>${last}</lastmod></sitemap>` : '';
  }).filter(Boolean);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${items.join('\n')}\n</sitemapindex>\n`;
};
export const allXml = () => {
  const imgsByPath = new Map(groups.images().map((u) => [u.path, u.images]));
  const seen = new Set();
  const combined = [];
  for (const label of ['core', 'areas', 'near', 'blog']) {
    for (const u of groups[label]()) {
      if (seen.has(u.path)) continue;
      seen.add(u.path);
      const images = imgsByPath.get(u.path);
      combined.push(images ? { ...u, images } : u);
    }
  }
  return urlsetXml(combined);
};
export const xml = (body) => new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
