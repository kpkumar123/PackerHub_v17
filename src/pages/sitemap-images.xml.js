import { groupUrls, urlsetXml, xml } from '../lib/sitemaps.js';
export const GET = () => xml(urlsetXml(groupUrls('images')));
