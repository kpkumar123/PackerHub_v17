// Markdown content loaders. Drop .md files in src/copy and they appear on the site.
// Files whose name starts with "_" (templates) are ignored.
const keyed = (mods) =>
  Object.fromEntries(
    Object.entries(mods).map(([p, m]) => [p.split('/').pop().replace(/\.md$/, ''), m])
  );

export const cityContent = keyed(import.meta.glob('/src/copy/cities/[!_]*.md', { eager: true }));
export const stateContent = keyed(import.meta.glob('/src/copy/states/[!_]*.md', { eager: true }));
export const routeContent = keyed(import.meta.glob('/src/copy/routes/[!_]*.md', { eager: true }));
export const pageContent = keyed(import.meta.glob('/src/copy/pages/[!_]*.md', { eager: true }));
// Optional hand-written copy for one area page: src/copy/areas/<city-slug>--<area-slug>.md (for example nellore--stonehousepeta.md).
// An area page that has such a file becomes indexable automatically; without one it stays noindex (see SITE.features).
export const areaContent = keyed(import.meta.glob('/src/copy/areas/[!_]*.md', { eager: true }));
// Hand-written copy for one "near our service locations" town page: src/copy/near/<city-slug>--<town-slug>.md (for example nellore--sullurpeta.md).
// When the file exists its text replaces the generated intro on /{state}/{city}/near/{town}/, and its title, description, h1 and faq are used.
export const nearContent = keyed(import.meta.glob('/src/copy/near/[!_]*.md', { eager: true }));
const home = import.meta.glob('/src/copy/home.md', { eager: true });
export const homeContent = home['/src/copy/home.md'] ?? null;

export const BLOG_PAGE_SIZE = 24;

let _posts;
/** All published posts, newest first (ties broken by slug so the order never changes between builds). */
export function blogPosts() {
  if (_posts) return _posts;
  const mods = keyed(import.meta.glob('/src/copy/blog/[!_]*.md', { eager: true }));
  _posts = Object.entries(mods)
    .map(([slug, m]) => ({ slug, ...m }))
    .filter((p) => !p.frontmatter?.draft)
    .sort((a, b) => String(b.frontmatter?.date ?? '').localeCompare(String(a.frontmatter?.date ?? '')) || a.slug.localeCompare(b.slug));
  return _posts;
}
export const blogByState = (stateSlug) => blogPosts().filter((p) => p.frontmatter.state === stateSlug);
export const blogByCity = (citySlug) => blogPosts().filter((p) => p.frontmatter.citySlug === citySlug);
export const blogPageCount = () => Math.max(1, Math.ceil(blogPosts().length / BLOG_PAGE_SIZE));
export const blogPage = (n) => blogPosts().slice((n - 1) * BLOG_PAGE_SIZE, n * BLOG_PAGE_SIZE);
/** Up to `n` related posts: the same city first, then the same category in the same state, then the same category anywhere. */
export function relatedPosts(post, n = 6) {
  const fm = post.frontmatter;
  const rest = blogPosts().filter((p) => p.slug !== post.slug);
  const pick = [
    ...rest.filter((p) => p.frontmatter.citySlug === fm.citySlug),
    ...rest.filter((p) => p.frontmatter.state === fm.state && p.frontmatter.category === fm.category && p.frontmatter.citySlug !== fm.citySlug),
    ...rest.filter((p) => p.frontmatter.category === fm.category && p.frontmatter.state !== fm.state),
  ];
  return [...new Map(pick.map((p) => [p.slug, p])).values()].slice(0, n);
}
export const postDate = (p) => String(p.frontmatter?.date ?? '').slice(0, 10);
export const postUpdated = (p) => String(p.frontmatter?.updated ?? p.frontmatter?.date ?? '').slice(0, 10);
/** Wrap rendered markdown tables in `.tbl-wrap` so mobile tables fill 100% width and scroll horizontally only when needed. */
export const wrapTables = (html) =>
  String(html ?? '').replace(/<table\b/g, '<div class="tbl-wrap"><table').replace(/<\/table>/g, '</table></div>');
