// Preloaded with `node --import ./scripts/json-hook.mjs ...` by the tests that import server code which reads .json data.
// Plain Node wants an import attribute on JSON imports; Vite (the site build) and wrangler (the Worker) do not. This adds it.
import { register } from 'node:module';
register('data:text/javascript,' + encodeURIComponent(
  "export async function load(u,c,n){ return u.endsWith('.json') ? n(u,{...c,importAttributes:{...c.importAttributes,type:'json'}}) : n(u,c); }"
));
