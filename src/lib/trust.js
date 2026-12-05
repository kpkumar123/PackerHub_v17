// Turns src/data/trust.js and src/data/partners.js into the badges shown on the site. A badge exists only when its data does.
import { SITE, mapHref } from '../config/site.js';
import { trust } from '../data/trust.js';
import { partners } from '../data/partners.js';
import { reviews } from '../data/reviews.js';

export const GST_PORTAL = 'https://services.gst.gov.in/services/searchtp';
const today = () => new Date().toISOString().slice(0, 10);
const validNow = (till) => !till || till >= today();

export const GSTIN_RE = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

/** Badges for PackersHub itself. [{ key, label, detail, state: 'verified' | 'listed', href?, icon }] */
export function companyBadges() {
  const out = [];
  if (trust.gstin && GSTIN_RE.test(trust.gstin)) {
    out.push({
      key: 'gst',
      label: trust.gstVerified ? 'GST verified' : 'GST registered',
      detail: trust.gstin + (trust.gstVerified && trust.gstVerifiedOn ? ` (checked ${trust.gstVerifiedOn})` : ''),
      state: trust.gstVerified ? 'verified' : 'listed',
      href: GST_PORTAL,
      icon: 'badge',
    });
  }
  const i = trust.iba;
  if (i.status === 'approved' && i.memberNo && validNow(i.validTill)) {
    out.push({ key: 'iba', label: 'IBA approved', detail: `No. ${i.memberNo}${i.validTill ? `, valid till ${i.validTill}` : ''}`, state: 'verified', href: i.verifyUrl || undefined, icon: 'shield' });
  } else if (i.status === 'applied') {
    out.push({ key: 'iba', label: 'IBA approval applied', detail: 'Pending, not yet approved', state: 'listed', icon: 'shield' });
  }
  out.push({ key: 'office', label: 'Office you can visit', detail: `${SITE.address.street}, ${SITE.address.locality}, ${SITE.address.postalCode}`, state: 'verified', href: mapHref(), icon: 'pin' });
  if (reviews.length > 0) out.push({ key: 'reviews', label: `${reviews.length} customer review${reviews.length === 1 ? '' : 's'}`, detail: 'Real customers, with dates', state: 'verified', href: '/trust/#reviews', icon: 'check' });
  return out;
}

const partnerOk = (p) => p.active !== false && /^[6-9]\d{9}$/.test(String(p.phone || '').replace(/\D/g, '').slice(-10));
export const activePartners = () => partners.filter(partnerOk);

/** Badges for one partner. */
export function partnerBadges(p) {
  const out = [];
  if (p.gstin && GSTIN_RE.test(p.gstin)) out.push({ key: 'gst', label: p.gstVerified ? 'GST verified' : 'GST registered', detail: p.gstin, state: p.gstVerified ? 'verified' : 'listed', href: GST_PORTAL });
  if (p.ibaMemberNo && validNow(p.ibaValidTill)) out.push({ key: 'iba', label: 'IBA approved', detail: `No. ${p.ibaMemberNo}${p.ibaValidTill ? `, valid till ${p.ibaValidTill}` : ''}`, state: 'verified' });
  if (p.address) out.push({ key: 'office', label: 'Office address', detail: p.address, state: 'verified' });
  return out;
}

/** Verified partners that cover a city (by city slug or state). */
export const partnersFor = (city) => activePartners().filter((p) => (p.cities || []).includes(city.slug));
