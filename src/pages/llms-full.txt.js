import { SITE } from '../config/site.js';
import { cities } from '../data/cities.js';
import { states } from '../data/states.js';
import { services } from '../data/services.js';
import { abs, cityUrl, stateUrl } from '../lib/paths.js';
import { fromHq } from '../lib/geo.js';
import { cityContent, homeContent, pageContent, stateContent } from '../lib/content.js';
import { homeAnswer, stateAnswer, homeFaq, stateFaq, citiesOf } from '../lib/answers.js';
import { cityPrice, inr } from '../lib/pricing.js';
import { areasOf, areaPath } from '../data/areas.js';
import areaFacts from '../data/area-facts.json';
import { nearTownsOf, nearPath } from '../data/nearby.js';
import { trust } from '../data/trust.js';
import { companyBadges } from '../lib/trust.js';
import { routes, routesHubPath, routeLabel, routePlans } from '../lib/routes.js';
import { routeContent } from '../lib/content.js';

// Extended machine-readable reference in Markdown: company facts, every state, every city with its price row and FAQ,
// and the body text of the home and information pages. Generated from the same data as the site, so it never drifts.
const raw = (entry) => (typeof entry?.rawContent === 'function' ? entry.rawContent().trim() : '');
const qa = (items) => items.flatMap((f) => [`**Q: ${f.q}**`, `A: ${f.a}`, '']);

export function GET() {
  const a = SITE.address;
  const out = [
    `# ${SITE.name}: full reference`,
    '',
    `> ${SITE.entity}`,
    '',
    `Last updated: ${SITE.contentUpdated}`,
    '',
    '## Company facts',
    `- Headquarters: ${a.street}, ${a.locality}, ${a.region} ${a.postalCode}, India`,
    `- Phone and WhatsApp: ${SITE.phoneDisplay}`,
    `- Email: ${SITE.email}`,
    `- Hours: every day, all day`,
    `- Coverage: ${cities.length} cities in ${states.length} states (${states.map((s) => s.name).join(', ')})`,
    `- Services: ${services.map((s) => s.name).join(', ')}`,
    `- Pricing: each city page publishes a rate list; GST is extra; the written quote after the free survey is final`,
    `- Tools: instant cost estimator and truck size recommender with photo item scanner (${abs('/moving-cost-estimator/')}); AI video survey that counts items from a phone walk-through video (${abs('/ai-video-survey/')}); move tracking with live truck position after loading (${abs('/track-your-move/')}); trust and verification page (${abs('/trust/')})`,
    ...(SITE.features.voiceAgent ? [`- Phone assistant: calls to ${SITE.phoneDisplay} can be answered by an AI assistant in English, Telugu, Hindi, Tamil, Kannada or Malayalam that notes the move details; it does not quote prices, and the team calls back or takes the call`] : []),
    ...companyBadges().map((b) => `- Verified fact: ${b.label}, ${b.detail}`),
    `- Mover verification checks: ${trust.checks.join('; ')}`,
    `- Machine-readable facts: ${abs('/facts.json')}`,
    '',
    '## Home',
    homeAnswer(),
    '',
    ...(homeContent ? [raw(homeContent), ''] : []),
    '### Frequently asked questions',
    ...qa(homeFaq()),
    '## States',
    ...states.flatMap((s) => {
      const fm = stateContent[s.slug]?.frontmatter;
      return [`### ${s.name}`, abs(stateUrl(s)), '', stateAnswer(s), '', ...(raw(stateContent[s.slug]) ? [raw(stateContent[s.slug]), ''] : []), ...qa(fm?.faq ?? stateFaq(s))];
    }),
    '## Information pages',
    ...Object.entries(pageContent).flatMap(([k, m]) => [`### ${m.frontmatter?.title ?? k}`, abs(`/${k}/`), '', raw(m), '']),
    '## Cities',
    ...states.flatMap((s) =>
      citiesOf(s).flatMap((c) => {
        const fm = cityContent[c.slug]?.frontmatter ?? {};
        const p = cityPrice(c);
        return [
          `### Packers and movers in ${c.name}, ${s.name}`,
          abs(cityUrl(c)),
          fromHq(c) === 0 ? `- Head office city (${a.street}, ${a.locality})` : `- Distance from the ${a.locality} office: ${fromHq(c)} km straight line`,
          ...(p ? [`- 1 BHK up to 30 km: Basic ${inr(p.basic)}, Fully Packing ${inr(p.full)}, Premium ${inr(p.premium)} (GST extra)`] : []),
          `- Local areas (${areasOf(c).length}): ${areasOf(c).map((x) => { const pin = areaFacts[`${c.slug}--${x.slug}`]?.pincode; return pin ? `${x.name} (${pin})` : x.name; }).join(', ')}`,
          ...(nearTownsOf(c).length ? [`- Near our service locations (${nearTownsOf(c).length}): ${nearTownsOf(c).map((t) => `${t.name} ${abs(nearPath(c, t))}`).join('; ')}`] : []),
          ...(fm.description ? [`- Summary: ${fm.description}`] : []),
          '',
          ...qa(fm.faq ?? []),
        ];
      })
    ),
    '## Moving routes',
    abs(routesHubPath),
    '',
    ...routes.flatMap((r) => {
      const fm = routeContent[r.slug]?.frontmatter ?? {};
      const p = routePlans(r);
      const p2 = routePlans(r, '2 BHK');
      return [
        `### Packers and movers ${routeLabel(r)}`,
        abs(r.path),
        `- Distance: ${r.distanceKm} km; typical transit: ${r.transitTime}; corridor: ${r.highwayCorridor}`,
        ...(p ? [`- 1 BHK (Basic / Fully Packing / Premium): ${inr(p.basic)} / ${inr(p.full)} / ${inr(p.premium)}, GST extra`] : []),
        ...(p2 ? [`- 2 BHK (Basic / Fully Packing / Premium): ${inr(p2.basic)} / ${inr(p2.full)} / ${inr(p2.premium)}, GST extra`] : []),
        ...(fm.description ? [`- Summary: ${fm.description}`] : []),
        '',
        ...qa(fm.faq ?? []),
      ];
    }),
  ];
  return new Response(out.join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
