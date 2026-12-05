// sitemap.xml is the INDEX (submit this one URL in Search Console). The URLs live in four files: see src/lib/sitemaps.js.
import { indexXml, xml } from '../lib/sitemaps.js';
export const GET = () => xml(indexXml());
