// ===== Apple Music Lite: "vibe" theme script =====
// Album-colour gradients, blurred artwork background, stars, liquid glass.
// Built for smoothness: every animation runs on the GPU compositor (transform/opacity only),
// so it plays at your monitor's full refresh rate. Nothing redraws per frame on the main thread.
// Edit CONFIG, then press F5 in the app to reload.
const CONFIG = {
  background: 'art',      // 'art' = blurred album art (ref 1), 'gradient' = album colours only (ref 3), 'black'
  blur: 70,               // how soft the background art is
  dim: 0.45,              // 0 = bright background, 1 = black
  stars: true,            // twinkling stars + shooting stars
  starCount: 110,
  shootingEvery: [3, 7],  // seconds between shooting stars (min, max)
  liquidGlass: true,      // glass look on the player, buttons and selected items
  refraction: 'player',   // where the glass actually bends what's behind it: 'player', 'all' (heavier), 'off'
  refractionStrength: 38, // 0-80
};

(() => {
  if (window.__vibe) return; window.__vibe = true;
  // looked up lazily: this script runs before the page has created <html>
  const root = {
    get style() { return document.documentElement.style; },
    get dataset() { return document.documentElement.dataset; },
  };

  // ---------- layers ----------
  function buildLayers() {
    if (document.getElementById('vibe-bg')) return;
    const bg = document.createElement('div');
    bg.id = 'vibe-bg';
    bg.innerHTML = '<div id="vibe-art"></div><div id="vibe-art2"></div><div id="vibe-tint"></div>' +
                   '<div id="vibe-stars"><canvas class="sa"></canvas><canvas class="sb"></canvas></div>';
    document.body.prepend(bg);
    root.style.setProperty('--vibe-dim', CONFIG.dim);
    root.dataset.vibeBg = CONFIG.background;
    if (CONFIG.stars) startStars(bg.querySelector('#vibe-stars'));
    if (CONFIG.liquidGlass) addLiquidGlass();
  }

  // ---------- liquid glass ----------
  // An SVG displacement filter used inside backdrop-filter bends what's behind the glass like a lens.
  // It is the one costly effect, so by default it's only on the player bar.
  function addLiquidGlass() {
    root.dataset.liquid = '1';
    root.dataset.refract = CONFIG.refraction;
    const k = CONFIG.refractionStrength;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', '0'); svg.setAttribute('height', '0');
    svg.style.position = 'absolute';
    svg.innerHTML = `
      <filter id="lg-refract" x="0%" y="0%" width="100%" height="100%" color-interpolation-filters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency="0.006 0.011" numOctaves="2" seed="4" result="noise"/>
        <feGaussianBlur in="noise" stdDeviation="3" result="soft"/>
        <feDisplacementMap in="SourceGraphic" in2="soft" scale="${k}" xChannelSelector="R" yChannelSelector="G"/>
      </filter>`;
    document.body.appendChild(svg);
  }

  // ---------- colour extraction ----------
  const toHsl = (r, g, b) => {
    r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
    if (mx === mn) return [0, 0, l];
    const d = mx - mn, s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn);
    let h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [h * 60, s, l];
  };
  const hsl = (h, s, l) => `hsl(${h.toFixed(0)} ${(s * 100).toFixed(0)}% ${(l * 100).toFixed(0)}%)`;

  function palette(img) {
    const N = 40, cnv = document.createElement('canvas'); cnv.width = cnv.height = N;
    const x = cnv.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, N, N);
    const d = x.getImageData(0, 0, N, N).data, buckets = new Map();
    for (let i = 0; i < d.length; i += 4) {
      const [h, s, l] = toHsl(d[i], d[i + 1], d[i + 2]);
      if (l < .06 || l > .96) continue;
      const key = s < .12 ? 'g' + Math.round(l * 4) : Math.round(h / 24) + ':' + Math.round(l * 3);
      const b = buckets.get(key) || { n: 0, s: 0, l: 0, hx: 0, hy: 0 };
      b.n++; b.s += s; b.l += l; b.hx += Math.cos(h * Math.PI / 180); b.hy += Math.sin(h * Math.PI / 180);
      buckets.set(key, b);
    }
    const cols = [...buckets.values()].map(b => ({
      n: b.n, s: b.s / b.n, l: b.l / b.n,
      h: (Math.atan2(b.hy, b.hx) * 180 / Math.PI + 360) % 360,
    })).map(c => ({ ...c, score: c.n * (0.25 + c.s) })).sort((a, b) => b.score - a.score);
    const picked = [];
    for (const c of cols) {
      if (picked.every(p => Math.min(Math.abs(p.h - c.h), 360 - Math.abs(p.h - c.h)) > 28 || Math.abs(p.l - c.l) > .25)) picked.push(c);
      if (picked.length === 3) break;
    }
    while (picked.length < 3) picked.push(picked[0] || { h: 260, s: .5, l: .4 });
    const [a, b, c] = picked;
    return [
      hsl(a.h, Math.min(1, Math.max(a.s, .35) * 1.15), Math.min(.62, Math.max(.42, a.l))),
      hsl(b.h, Math.min(1, Math.max(b.s, .3) * 1.1), Math.min(.45, Math.max(.28, b.l * .85))),
      hsl(c.h, Math.max(c.s, .25), Math.min(.18, Math.max(.08, c.l * .4))),
    ];
  }

  // Blur the artwork ONCE into a small image. Scaled up, it stays soft for free,
  // so there's no live full-screen blur filter costing GPU time every frame.
  function preBlur(img) {
    const W = 240, H = Math.round(W * innerHeight / Math.max(1, innerWidth)) || 135;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d');
    const r = CONFIG.blur / 70 * 9;
    x.filter = `blur(${r}px) saturate(1.5)`;
    const s = Math.max(W, H) * 1.35;              // overscan so blurred edges don't go dark
    x.drawImage(img, (W - s) / 2, (H - s) / 2, s, s);
    return c.toDataURL('image/jpeg', 0.92);
  }

  // ---------- follow the artwork ----------
  const artSelectors = [
    '.container-detail-header .artwork__main source',
    '.container-detail-header .artwork__main img',
    '.artist-header picture source',
    '.player-lcd picture source',
    '.player-lcd img',
  ];
  const bestUrl = el => {
    const set = el.srcset || el.currentSrc || el.src || '';
    const first = set.split(',')[0].trim().split(' ')[0];
    return first && first.includes('mzstatic') ? first : null;
  };
  let current = '';
  function findArt() {
    for (const s of artSelectors) {
      const el = document.querySelector(s); const u = el && bestUrl(el);
      if (u) return u;
    }
    return null;
  }
  const sized = (url, px) => url.replace(/\/\d+x\d+[a-z]*(-\d+)?\.(webp|jpg|png)$/, `/${px}x${px}bb.jpg`);
  async function applyArt(url) {
    const img = new Image(); img.crossOrigin = 'anonymous'; img.src = sized(url, 100);
    try { await img.decode(); } catch { return; }
    let p, blurred;
    try { p = palette(img); blurred = preBlur(img); } catch (e) { console.warn('vibe art', e); return; }
    root.style.setProperty('--v1', p[0]); root.style.setProperty('--v2', p[1]); root.style.setProperty('--v3', p[2]);
    const a = document.getElementById('vibe-art'), b = document.getElementById('vibe-art2');
    if (a && b) {   // crossfade = opacity only, runs on the compositor
      const [show, hide] = a.classList.contains('on') ? [b, a] : [a, b];
      show.style.backgroundImage = `url("${blurred}")`;
      show.classList.add('on'); hide.classList.remove('on');
    }
  }
  function tick() {
    const u = findArt();
    if (u && u !== current) { current = u; applyArt(u); }
  }

  // ---------- stars ----------
  // Two star layers drawn once; CSS fades them in and out (compositor) for the twinkle.
  // Shooting stars are small elements animated with transform/opacity (compositor).
  function startStars(box) {
    const [ca, cb] = box.querySelectorAll('canvas');
    const draw = () => {
      for (const cv of [ca, cb]) {
        cv.width = innerWidth; cv.height = innerHeight;
        const x = cv.getContext('2d'); x.fillStyle = '#fff';
        for (let i = 0; i < CONFIG.starCount / 2; i++) {
          x.globalAlpha = .35 + Math.random() * .65;
          x.beginPath(); x.arc(Math.random() * innerWidth, Math.random() * innerHeight, Math.random() * 1.3 + .2, 0, 6.28); x.fill();
        }
      }
    };
    draw();
    let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(draw, 300); });

    const rnd = (a, b) => a + Math.random() * (b - a);
    const shoot = () => {
      setTimeout(shoot, rnd(...CONFIG.shootingEvery) * 1000);
      if (document.hidden) return;
      const s = document.createElement('i'); s.className = 'vibe-shot';
      const x0 = rnd(innerWidth * .25, innerWidth * 1.05), y0 = rnd(-40, innerHeight * .35);
      const ang = rnd(150, 160), dist = rnd(500, 900);   // degrees: heading down-left
      const dx = Math.cos(ang * Math.PI / 180) * dist, dy = Math.sin(ang * Math.PI / 180) * dist;
      s.style.left = x0 + 'px'; s.style.top = y0 + 'px';
      box.appendChild(s);
      s.animate([
        { transform: `rotate(${ang}deg) translateX(0)`, opacity: 0 },
        { opacity: 1, offset: .15 },
        { transform: `rotate(${ang}deg) translateX(${Math.hypot(dx, dy)}px)`, opacity: 0 },
      ], { duration: rnd(800, 1200), easing: 'cubic-bezier(.3,.1,.6,1)' }).onfinish = () => s.remove();
    };
    setTimeout(shoot, 1500);
  }

  // ---------- Play / Shuffle buttons (bottom of the sidebar) ----------
  // On an album / playlist / station page they play THAT page; anywhere else they play your library.
  const ICON_PLAY = '<svg viewBox="0 0 24 24" width="16" height="16"><path fill="currentColor" d="M7 4.5v15a1 1 0 0 0 1.5.86l12-7.5a1 1 0 0 0 0-1.72l-12-7.5A1 1 0 0 0 7 4.5z"/></svg>';
  const ICON_SHUF = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg>';

  // what the current page is, if it's something playable: /album/name/id, /playlist/name/pl.x, /library/playlist/p.x
  function pageTarget() {
    let m = /\/library\/playlist\/([^/?#]+)/.exec(location.pathname);
    if (m) return { kind: 'playlist', id: m[1] };
    m = /\/(album|playlist|station)\/[^/]+\/([^/?#]+)/.exec(location.pathname);
    return m ? { kind: m[1], id: m[2] } : null;
  }

  async function playHere(shuffle, target) {
    const mk = MusicKit.getInstance();
    const t = target || pageTarget();
    if (t) {
      await mk.setQueue({ [t.kind]: t.id });
    } else {
      const res = await mk.api.music('/v1/me/library/songs', { limit: 100 });
      // library ids (i.xxxx): catalog ids can point at tracks removed from your storefront and fail the whole queue
      const ids = (res.data.data || []).map(s => s.id);
      if (!ids.length) throw new Error('no library songs found');
      await mk.setQueue({ songs: ids });
    }
    mk.shuffleMode = shuffle ? 1 : 0;
    if (shuffle && mk.queue.items.length > 1) {          // start on a random track, not always #1
      try { await mk.changeToMediaAtIndex(Math.floor(Math.random() * mk.queue.items.length)); } catch { await mk.play(); }
    } else await mk.play();
  }

  function buildTransport() {
    if (document.getElementById('vibe-transport')) return;
    const box = document.createElement('div'); box.id = 'vibe-transport';
    box.innerHTML = `<button class="vt-btn vt-play" type="button">${ICON_PLAY}<span>Play</span></button>` +
                    `<button class="vt-btn vt-shuffle" type="button">${ICON_SHUF}<span>Shuffle</span></button>`;
    document.body.appendChild(box);
    for (const [cls, shuffle] of [['.vt-play', false], ['.vt-shuffle', true]]) {
      box.querySelector(cls).addEventListener('click', async e => {
        const b = e.currentTarget; b.classList.add('busy');
        try { await playHere(shuffle); } catch (err) { console.warn('vibe play', err); b.classList.add('err'); setTimeout(() => b.classList.remove('err'), 900); }
        b.classList.remove('busy');
      });
    }
  }

  // ---------- per-playlist Play / Shuffle (appear when you hover a playlist in the sidebar) ----------
  function decoratePlaylists() {
    for (const li of document.querySelectorAll('.navigation-item__playlist:not([data-vp])')) {
      const a = li.querySelector('a[href*="/playlist/"]'); if (!a) continue;
      const id = a.getAttribute('href').split('/playlist/')[1].split(/[?#]/)[0];
      li.dataset.vp = '1';
      const box = document.createElement('span'); box.className = 'vp-actions';
      box.innerHTML = `<button type="button" class="vp-btn" data-s="0" title="Play" aria-label="Play playlist">${ICON_PLAY.replace(/16/g, '12')}</button>` +
                      `<button type="button" class="vp-btn" data-s="1" title="Shuffle" aria-label="Shuffle playlist">${ICON_SHUF.replace(/16/g, '12')}</button>`;
      box.addEventListener('click', async e => {
        const b = e.target.closest('button'); if (!b) return;
        e.preventDefault(); e.stopPropagation();          // don't also open the playlist page
        b.classList.add('busy');
        try { await playHere(b.dataset.s === '1', { kind: 'playlist', id }); }
        catch (err) { console.warn('vibe playlist play', err); b.classList.add('err'); setTimeout(() => b.classList.remove('err'), 900); }
        b.classList.remove('busy');
      }, true);
      li.appendChild(box);
    }
  }

  // ---------- playlist finder ----------
  // "Find playlist" box above the Play/Shuffle buttons: type to filter YOUR playlists (and search Apple's catalog).
  let myPlaylists = null;
  async function loadMyPlaylists() {
    if (myPlaylists) return myPlaylists;
    const mk = MusicKit.getInstance(); const out = []; let url = '/v1/me/library/playlists?limit=100';
    for (let i = 0; i < 8 && url; i++) {
      const r = await mk.api.music(url); const d = r.data;
      out.push(...(d.data || [])); url = d.next || null;
    }
    return (myPlaylists = out.map(p => ({ id: p.id, name: p.attributes.name || '(untitled)', desc: (p.attributes.description || {}).standard || '', mine: true })));
  }
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function openPlaylist(p) {
    const href = p.mine ? `/library/playlist/${p.id}` : `/${(location.pathname.split('/')[1] || 'gb')}/playlist/x/${p.id}`;
    const a = [...document.querySelectorAll('.navigation a')].find(x => (x.getAttribute('href') || '').endsWith(p.id));
    if (a) a.click(); else if (window.history && history.pushState) { location.assign(href); } else location.assign(href);
  }
  function buildFinder() {
    if (document.getElementById('vibe-finder')) return;
    const f = document.createElement('div'); f.id = 'vibe-finder';
    f.innerHTML = '<div class="vf-results" hidden></div><input class="vf-input" type="text" placeholder="Find a playlist…  (Ctrl+K)" spellcheck="false" autocomplete="off">';
    document.body.appendChild(f);
    const input = f.querySelector('input'), box = f.querySelector('.vf-results');
    let seq = 0, timer;
    const row = p => `<div class="vf-row" data-id="${esc(p.id)}" data-mine="${p.mine ? 1 : 0}"><span class="vf-name">${esc(p.name)}</span><span class="vf-act"><button data-a="play" title="Play">${ICON_PLAY.replace(/16/g, '12')}</button><button data-a="shuffle" title="Shuffle">${ICON_SHUF.replace(/16/g, '12')}</button></span></div>`;
    async function search() {
      const q = input.value.trim().toLowerCase(); const mine = ++seq;
      if (!q) { box.hidden = true; return; }
      let html = '';
      try {
        const all = await loadMyPlaylists();
        const hits = all.filter(p => p.name.toLowerCase().includes(q) || p.desc.toLowerCase().includes(q)).slice(0, 8);
        html += '<div class="vf-h">Your playlists</div>' + (hits.length ? hits.map(row).join('') : '<div class="vf-none">No match</div>');
        box._items = Object.fromEntries(hits.map(p => [p.id, p]));
      } catch (e) { html += '<div class="vf-none">Couldn\'t load your playlists</div>'; }
      box.hidden = false; box.innerHTML = html;
      if (q.length >= 2) {            // Apple's own playlists
        try {
          const mk = MusicKit.getInstance();
          const r = await mk.api.music(`/v1/catalog/${mk.storefrontId}/search`, { term: q, types: 'playlists', limit: 6 });
          if (mine !== seq) return;
          const ps = ((r.data.results.playlists || {}).data || []).map(p => ({ id: p.id, name: p.attributes.name, mine: false }));
          if (ps.length) { box.insertAdjacentHTML('beforeend', '<div class="vf-h">Apple Music</div>' + ps.map(row).join('')); ps.forEach(p => box._items[p.id] = p); }
        } catch { /* catalog search is a bonus */ }
      }
    }
    input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(search, 160); });
    input.addEventListener('focus', () => { if (input.value) search(); });
    input.addEventListener('keydown', e => { if (e.key === 'Escape') { input.value = ''; box.hidden = true; input.blur(); } });
    box.addEventListener('mousedown', e => e.preventDefault());   // keep input focus while clicking results
    box.addEventListener('click', async e => {
      const r = e.target.closest('.vf-row'); if (!r) return;
      const p = box._items[r.dataset.id]; if (!p) return;
      const b = e.target.closest('button');
      if (!b) { openPlaylist(p); box.hidden = true; input.value = ''; return; }
      b.classList.add('busy');
      try { await playHere(b.dataset.a === 'shuffle', { kind: 'playlist', id: p.id }); } catch (err) { console.warn('vibe finder play', err); b.classList.add('err'); }
      b.classList.remove('busy');
    });
    document.addEventListener('click', e => { if (!f.contains(e.target)) box.hidden = true; });
    addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); input.focus(); input.select(); } });
  }

  // ---------- queue box: drag songs in, expand it, play / queue them ----------
  const QB_KEY = 'vibe.queuebox';
  const qb = { items: JSON.parse(localStorage.getItem(QB_KEY) || '[]') };
  const qbSave = () => localStorage.setItem(QB_KEY, JSON.stringify(qb.items));
  function songFromRow(row) {
    const link = row.querySelector('a[href*="?i="], a[href*="/song/"]');
    let id = null;
    if (link) { const h = link.getAttribute('href'); id = (/[?&]i=(\d+)/.exec(h) || /\/song\/[^/]+\/(\d+)/.exec(h) || [])[1] || null; }
    if (!id) id = row.getAttribute('data-song-id') || row.dataset.id || null;
    const title = (row.querySelector('[data-testid="track-title"], .songs-list-row__song-name') || {}).textContent;
    const artist = (row.querySelector('[data-testid="track-title-by-line"] a, .songs-list-row__by-line') || {}).textContent;
    return id ? { id, title: (title || 'Song').trim(), artist: (artist || '').trim() } : null;
  }
  function renderQB() {
    const list = document.querySelector('#vibe-qbox .qb-list'); if (!list) return;
    document.querySelector('#vibe-qbox .qb-count').textContent = qb.items.length;
    list.innerHTML = qb.items.length ? qb.items.map((s, i) =>
      `<div class="qb-item" data-i="${i}"><span class="qb-t">${esc(s.title)}<small>${esc(s.artist)}</small></span><button class="qb-x" title="Remove">×</button></div>`).join('')
      : '<div class="qb-empty">Drag songs here</div>';
  }
  const idsOf = () => qb.items.map(s => s.id);
  function buildQueueBox() {
    if (document.getElementById('vibe-qbox')) return;
    const box = document.createElement('div'); box.id = 'vibe-qbox';
    box.innerHTML = `<button class="qb-tab" type="button"><b>Queue box</b><span class="qb-count">0</span></button>
      <div class="qb-panel"><div class="qb-list"></div>
        <div class="qb-foot"><button data-a="play">Play all</button><button data-a="next">Play next</button><button data-a="later">Add to queue</button><button data-a="clear">Clear</button></div></div>`;
    document.body.appendChild(box); renderQB();
    const open = v => box.classList.toggle('open', v);
    box.querySelector('.qb-tab').addEventListener('click', () => open());
    box.querySelector('.qb-list').addEventListener('click', e => {
      if (e.target.closest('.qb-x')) { qb.items.splice(+e.target.closest('.qb-item').dataset.i, 1); qbSave(); renderQB(); }
    });
    box.querySelector('.qb-foot').addEventListener('click', async e => {
      const a = e.target.dataset.a; if (!a) return; const mk = MusicKit.getInstance(); const ids = idsOf();
      try {
        if (a === 'clear') { qb.items = []; qbSave(); renderQB(); return; }
        if (!ids.length) return;
        if (a === 'play') { await mk.setQueue({ songs: ids }); mk.shuffleMode = 0; await mk.play(); }
        else if (a === 'next') await mk.playNext({ songs: ids });
        else if (a === 'later') await mk.playLater({ songs: ids });
        e.target.classList.add('ok'); setTimeout(() => e.target.classList.remove('ok'), 700);
      } catch (err) { console.warn('vibe queuebox', err); e.target.classList.add('err'); setTimeout(() => e.target.classList.remove('err'), 900); }
    });
    // dragging: make track rows draggable, open the box while dragging, accept the drop
    document.addEventListener('dragstart', e => {
      const row = e.target.closest && e.target.closest('.songs-list-row'); if (!row) return;
      const s = songFromRow(row); if (!s) return;
      e.dataTransfer.setData('application/x-vibe-song', JSON.stringify(s)); e.dataTransfer.effectAllowed = 'copyMove';
      box.classList.add('open', 'dragging');
    }, true);
    document.addEventListener('dragend', () => box.classList.remove('dragging'), true);
    box.addEventListener('dragover', e => { if (e.dataTransfer.types.includes('application/x-vibe-song')) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; box.classList.add('over'); } });
    box.addEventListener('dragleave', e => { if (!box.contains(e.relatedTarget)) box.classList.remove('over'); });
    box.addEventListener('drop', e => {
      const raw = e.dataTransfer.getData('application/x-vibe-song'); if (!raw) return;
      e.preventDefault(); box.classList.remove('over', 'dragging');
      const s = JSON.parse(raw); if (!qb.items.some(x => x.id === s.id)) { qb.items.push(s); qbSave(); renderQB(); }
    });
  }
  // rows must be draggable for the browser to start a drag
  const makeRowsDraggable = () => document.querySelectorAll('.songs-list-row:not([draggable="true"])').forEach(r => r.setAttribute('draggable', 'true'));

  // ---------- boot ----------
  const boot = () => {
    buildLayers(); buildTransport(); tick(); decoratePlaylists(); buildFinder(); buildQueueBox(); makeRowsDraggable();
    setInterval(makeRowsDraggable, 1500);
    setInterval(decoratePlaylists, 1200); // sidebar re-renders; cheap check adds buttons to new playlists
    // throttle (not debounce: Apple's page mutates constantly, so a debounce would never fire)
    let queued = false;
    new MutationObserver(() => { if (!queued) { queued = true; setTimeout(() => { queued = false; tick(); }, 250); } })
      .observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['srcset', 'src'] });
    setInterval(tick, 2000); // safety net
  };
  if (document.body) boot(); else document.addEventListener('DOMContentLoaded', boot);
})();
