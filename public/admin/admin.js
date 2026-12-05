(() => {
  const $ = (s) => document.querySelector(s);
  const api = async (route, opt = {}) => {
    const r = await fetch('/api/admin/' + route, { ...opt, headers: { 'Content-Type': 'application/json', 'X-Admin': '1' }, credentials: 'same-origin' });
    const d = await r.json().catch(() => ({}));
    if (r.status === 401 && route !== 'login') { show(false); }
    if (!r.ok) throw new Error(d.error || 'Error ' + r.status);
    return d;
  };
  const say = (t, bad) => { const m = $('#msg'); m.textContent = t; m.className = bad ? 'e' : ''; m.style.display = 'block'; scrollTo(0, 0); };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let cur = null; // { path, sha }

  const groups = [
    ['Landing pages: cities', 'src/copy/cities'], ['Landing pages: states', 'src/copy/states'], ['Extra pages (About, Services…)', 'src/copy/pages'],
    ['Blog posts', 'src/copy/blog'], ['Site data (FAQ, reviews, chat, services)', 'src/data'], ['Contact details and site settings', 'src/config'],
  ];
  function show(on) { $('#login').style.display = on ? 'none' : 'block'; $('#app').style.display = on ? 'grid' : 'none'; $('#out').hidden = !on; }

  async function buildNav() {
    const nav = $('#nav'); nav.innerHTML = '<a data-act="home">Home page text</a><a data-act="newblog"><b>+ New blog post</b></a><a data-act="media">Upload image</a>';
    for (const [label, dir] of groups) {
      try {
        const { items } = await api('list?dir=' + encodeURIComponent(dir));
        nav.insertAdjacentHTML('beforeend', `<h3>${esc(label)}</h3>` + (items.length ? items.map((f) => `<a data-path="${f.path}">${esc(f.name)}</a>`).join('') : '<small>No files yet</small>'));
      } catch (e) { nav.insertAdjacentHTML('beforeend', `<h3>${esc(label)}</h3><small class="bad">${esc(e.message)}</small>`); }
    }
  }
  $('#nav').addEventListener('click', (e) => {
    const a = e.target.closest('a'); if (!a) return;
    document.querySelectorAll('nav a.on').forEach((x) => x.classList.remove('on')); a.classList.add('on');
    if (a.dataset.path) open(a.dataset.path); else if (a.dataset.act === 'home') open('src/copy/home.md', true);
    else if (a.dataset.act === 'newblog') newBlog(); else if (a.dataset.act === 'media') media();
  });

  const fmGet = (t, k) => { const m = new RegExp('^' + k + ':\\s*(.*)$', 'm').exec(t.split(/\n---/)[0] || ''); if (!m) return ''; try { return JSON.parse(m[1]); } catch { return m[1].replace(/^["']|["']$/g, ''); } };
  const fmSet = (t, k, v) => {
    const line = k + ': ' + JSON.stringify(v), head = t.split(/\n---/)[0];
    if (new RegExp('^' + k + ':', 'm').test(head)) return t.replace(new RegExp('^' + k + ':.*$', 'm'), () => line);
    return /^---\n/.test(t) ? t.replace(/^---\n/, () => '---\n' + line + '\n') : '---\n' + line + '\n---\n\n' + t;
  };

  async function open(path, isNewOk) {
    const f = await api('file?path=' + encodeURIComponent(path)).catch((e) => { say(e.message, 1); return null; });
    if (!f) return;
    if (!f.sha && !isNewOk) { say('File not found', 1); return; }
    cur = { path, sha: f.sha };
    const md = path.endsWith('.md'), blog = path.includes('/blog/');
    $('#pane').innerHTML = `<h2>${esc(path)}</h2>` + (md ? `
      <div class="grid"><div><label>SEO title <span class="c" id="ct"></span></label><input id="f-title"></div>
      <div><label>Heading (H1)</label><input id="f-h1"></div></div>
      <label>Meta description <span class="c" id="cd"></span></label><textarea id="f-description" rows="2"></textarea>
      <div class="grid"><div><label>Page image URL (shown on the landing page)</label><input id="f-image" placeholder="/uploads/my-photo.jpg"></div>
      <div><label>Image alt text</label><input id="f-imageAlt"></div></div>
      <div class="bar"><input type="file" id="up" accept="image/*" style="max-width:18rem"><button id="upb">Upload and use as page image</button></div>` : '') + `
      <label>Full file (front matter + content) ${md ? '— Markdown' : '— edit carefully; invalid code will break the build'}</label>
      <textarea id="ed" spellcheck="false"></textarea>
      <div class="bar"><button class="p" id="save">Save and publish</button>${blog ? '<button class="d" id="del">Delete post</button>' : ''}</div>`;
    const ed = $('#ed'); ed.value = f.content;
    if (md) {
      const sync = () => { $('#ct').textContent = `${$('#f-title').value.length}/60`; $('#cd').textContent = `${$('#f-description').value.length}/158`; };
      for (const k of ['title', 'h1', 'description', 'image', 'imageAlt']) { const el = $('#f-' + k); el.value = fmGet(f.content, k); el.addEventListener('input', () => { ed.value = fmSet(ed.value, k, el.value); sync(); }); }
      sync();
      $('#upb').onclick = async () => { const p = await upload($('#up')); if (p) { $('#f-image').value = p; ed.value = fmSet(ed.value, 'image', p); } };
    }
    $('#save').onclick = async () => {
      $('#save').disabled = true;
      try { const r = await api('file', { method: 'PUT', body: JSON.stringify({ path, content: ed.value, sha: cur.sha }) }); cur.sha = r.sha; say('Saved. The live site will update in 1 to 2 minutes.'); }
      catch (e) { say(e.message + (/sha|409/.test(e.message) ? ' — reload this file and try again.' : ''), 1); }
      $('#save').disabled = false;
    };
    const del = $('#del'); if (del) del.onclick = async () => {
      if (!confirm('Delete this post permanently?')) return;
      try { await api('file', { method: 'DELETE', body: JSON.stringify({ path, sha: cur.sha }) }); say('Deleted.'); $('#pane').innerHTML = ''; buildNav(); } catch (e) { say(e.message, 1); }
    };
  }

  // Shrink a photo in the browser before it is uploaded: longest side at most 1600 px, saved as WebP (JPEG if the browser cannot).
  // A 6 MB phone photo becomes about 150 to 300 KB. The website then makes AVIF/WebP sizes of it at build time.
  const MAX_SIDE = 1600;
  async function shrink(file) {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return { blob: file, ext: null, note: '' }; // GIF and others are sent as they are
    let bmp;
    try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
    catch { bmp = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = URL.createObjectURL(file); }); }
    const w0 = bmp.width, h0 = bmp.height, k = Math.min(1, MAX_SIDE / Math.max(w0, h0));
    const w = Math.round(w0 * k), h = Math.round(h0 * k);
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const ctx = cv.getContext('2d'); ctx.drawImage(bmp, 0, 0, w, h);
    if (bmp.close) bmp.close();
    const toBlob = (type, q) => new Promise((res) => cv.toBlob(res, type, q));
    let blob = await toBlob('image/webp', 0.82), ext = 'webp';
    if (!blob || blob.type !== 'image/webp') { blob = await toBlob('image/jpeg', 0.82); ext = 'jpg'; }
    if (!blob) return { blob: file, ext: null, note: '' };
    if (blob.size >= file.size && k === 1) return { blob: file, ext: null, note: '' }; // already small: keep the original
    const mb = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.round(n / 1e3) + ' KB');
    return { blob, ext, note: ` Resized ${w0}x${h0} to ${w}x${h}, ${mb(file.size)} to ${mb(blob.size)}.` };
  }
  async function upload(input) {
    const file = input.files[0]; if (!file) { say('Choose an image first.', 1); return null; }
    if (file.size > 30e6) { say('Image is over 30 MB. Choose a smaller one.', 1); return null; }
    let out;
    try { out = await shrink(file); } catch { out = { blob: file, ext: null, note: '' }; }
    if (out.blob.size > 3e6) { say('Image is still over 3 MB after resizing. Choose a smaller one.', 1); return null; }
    const ext = out.ext || (file.name.split('.').pop() || 'jpg').toLowerCase().replace('jpeg', 'jpg');
    const name = file.name.replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'image';
    const data = await new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(out.blob); });
    const path = `public/uploads/${name}.${ext}`;
    try { await api('file', { method: 'PUT', body: JSON.stringify({ path, content: data, binary: true, sha: (await api('file?path=' + encodeURIComponent(path))).sha || undefined }) }); say('Image uploaded.' + out.note); return `/uploads/${name}.${ext}`; }
    catch (e) { say(e.message, 1); return null; }
  }
  function media() {
    $('#pane').innerHTML = '<h2>Upload image</h2><p>PNG, JPG, WebP or GIF. Large photos are resized to 1600 px and saved as WebP automatically (up to 30 MB to choose from). The website then makes smaller AVIF and WebP versions for every screen size when it is next published.</p><input type="file" id="up" accept="image/*"><div class="bar"><button class="p" id="go">Upload</button></div><p id="res"></p>';
    $('#go').onclick = async () => { const p = await upload($('#up')); if (p) $('#res').innerHTML = 'Use this address: <code>' + esc(p) + '</code>'; };
  }
  function newBlog() {
    const today = new Date().toISOString().slice(0, 10);
    $('#pane').innerHTML = `<h2>New blog post</h2>
      <label>Title <span class="c" id="ct"></span></label><input id="b-title">
      <label>URL slug (letters, numbers, hyphens)</label><input id="b-slug">
      <label>Meta description <span class="c" id="cd"></span></label><textarea id="b-desc" rows="2"></textarea>
      <div class="grid"><div><label>Date</label><input id="b-date" type="date" value="${today}"></div><div><label>Status</label><select id="b-draft"><option value="false">Published</option><option value="true">Draft (hidden)</option></select></div></div>
      <label>Article (Markdown: ## headings, - lists, **bold**)</label><textarea id="ed" rows="16"></textarea>
      <div class="bar"><button class="p" id="pub">Create post</button></div>`;
    $('#b-title').addEventListener('input', (e) => { $('#ct').textContent = e.target.value.length + '/60'; const s = $('#b-slug'); if (!s.dataset.t) s.value = e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); });
    $('#b-slug').addEventListener('input', (e) => { e.target.dataset.t = 1; });
    $('#b-desc').addEventListener('input', (e) => { $('#cd').textContent = e.target.value.length + '/158'; });
    $('#pub').onclick = async () => {
      const slug = $('#b-slug').value.trim(), title = $('#b-title').value.trim();
      if (!/^[a-z0-9-]+$/.test(slug) || !title) { say('Enter a title and a valid slug.', 1); return; }
      const d = $('#b-date').value, text = `---\ntitle: ${JSON.stringify(title)}\ndescription: ${JSON.stringify($('#b-desc').value.trim())}\ndate: ${d}\nupdated: ${d}\ndraft: ${$('#b-draft').value}\n---\n\n${$('#ed').value.trim()}\n`;
      try { await api('file', { method: 'PUT', body: JSON.stringify({ path: `src/copy/blog/${slug}.md`, content: text }) }); say('Post created. It goes live in 1 to 2 minutes.'); buildNav(); open(`src/copy/blog/${slug}.md`); }
      catch (e) { say(/422|409|sha/.test(e.message) ? 'A post with this slug already exists.' : e.message, 1); }
    };
  }

  $('#login').addEventListener('submit', async (e) => {
    e.preventDefault(); $('#lm').textContent = '';
    try { await api('login', { method: 'POST', body: JSON.stringify({ password: $('#pw').value }) }); $('#pw').value = ''; show(true); buildNav(); }
    catch (err) { $('#lm').textContent = err.message; }
  });
  $('#out').onclick = async () => { await api('logout', { method: 'POST', body: '{}' }).catch(() => {}); show(false); };
  api('me').then(() => { show(true); buildNav(); }).catch(() => show(false));
})();
