/* Shows a published site. The page travels compressed in the URL fragment. */
(async () => {
  const badge = document.getElementById('badge');
  const close = document.getElementById('badgeClose');
  if (close) close.addEventListener('click', () => { badge.hidden = true; });
  const fail = () => {
    const p = document.createElement('p');
    p.textContent = 'الرابط غير مكتمل أو غير صالح · This link is broken';
    document.body.append(p);
  };
  const SERVER = 'https://nona-server.barboodmarwan.workers.dev';
  /** A short link (/name): the page is fetched from the nona server. */
  const fetchSite = async (name) => {
    for (let i = 0; i < 4; i++) {
      const res = await fetch(`${SERVER}/app/${name}`, { cache: 'no-store' });
      if (res.ok) return await res.json();
      await new Promise((r) => setTimeout(r, 2000));
    }
    return null;
  };
  const unpack = async (code) => {
    const bytes = Uint8Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
    const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
    const parts = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 900000) return null;
      parts.push(value);
    }
    return new Blob(parts).text();
  };
  /** Lets the phone add this app to its home screen with its own picture (the nona cloud by default). */
  const addToHome = (name, icon, id) => {
    const src = icon || 'https://nano-apps.marwanbarbood.com/icon-192.png';
    const type = (src.match(/^data:([^;,]+)/) || [])[1] || 'image/png';
    const size = icon ? 'any' : '192x192';
    const manifest = { id, name, short_name: name.slice(0, 12), start_url: location.href, scope: '/', display: 'standalone', background_color: '#F5FAFF', theme_color: '#F5FAFF', icons: [{ src, sizes: size, type }] };
    const link = document.createElement('link');
    link.rel = 'manifest';
    link.href = URL.createObjectURL(new Blob([JSON.stringify(manifest)], { type: 'application/manifest+json' }));
    document.head.append(link);
    const touch = document.createElement('link');
    touch.rel = 'apple-touch-icon';
    touch.href = src;
    document.head.append(touch);
  };
  try {
    const code = location.hash.slice(1);
    const name = (location.pathname.match(/^\/([a-z0-9-]{2,34})\/?$/i) || [])[1];
    let html = null;
    let icon = null;
    if (code) html = code.length > 120000 ? null : await unpack(code);
    else if (name) {
      const record = await fetchSite(name.toLowerCase());
      html = record && record.html;
      icon = record && record.icon;
    }
    if (!html) return fail();
    // Sandboxed apps have no storage, so this page keeps it, separately for each published app.
    // A short link keeps its data when the app behind it is updated.
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code || name.toLowerCase()));
    const key = 'nona.appdata.' + [...new Uint8Array(digest)].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
    let saved = '{}';
    try { saved = JSON.stringify(JSON.parse(localStorage.getItem(key) || '{}')); } catch { /* storage blocked */ }
    const shim = `<script>(function(){var d=${saved.replace(/</g, '\\u003c')};function save(){parent.postMessage({nonaData:d},"*")}var s={getItem:function(k){return Object.prototype.hasOwnProperty.call(d,k)?d[k]:null},setItem:function(k,v){d[k]=String(v);save()},removeItem:function(k){delete d[k];save()},clear:function(){d={};save()},key:function(i){return Object.keys(d)[i]||null},get length(){return Object.keys(d).length}};["localStorage","sessionStorage"].forEach(function(n){try{Object.defineProperty(window,n,{value:s,configurable:true})}catch(e){}});document.addEventListener("click",function(e){var a=e.target.closest&&e.target.closest("a[href]");if(!a)return;e.preventDefault();var h=a.getAttribute("href");var el=h.charAt(0)==="#"&&document.getElementById(h.slice(1));if(el)el.scrollIntoView({behavior:"smooth"})})})();<\/script>`;
    const head = html.match(/<head[^>]*>/i);
    html = head ? html.slice(0, head.index + head[0].length) + shim + html.slice(head.index + head[0].length) : shim + html;
    const title = new DOMParser().parseFromString(html, 'text/html').title;
    if (title) document.title = title.slice(0, 80);
    addToHome(title ? title.slice(0, 40) : 'nona app', icon, key);
    const frame = document.createElement('iframe');
    frame.setAttribute('sandbox', 'allow-scripts allow-forms allow-modals');
    window.addEventListener('message', (e) => {
      const data = e.source === frame.contentWindow && e.data && e.data.nonaData;
      if (!data || typeof data !== 'object' || JSON.stringify(data).length > 300000) return;
      try { localStorage.setItem(key, JSON.stringify(data)); } catch { /* storage full */ }
    });
    frame.title = document.title;
    frame.srcdoc = html;
    document.body.append(frame);
  } catch {
    fail();
  }
  // A different link pasted into the same tab only changes the fragment.
  window.addEventListener('hashchange', () => location.reload(), { once: true });
})();
