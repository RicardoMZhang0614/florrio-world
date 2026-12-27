import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { root } from './verify.mjs';
import { installCdnFallback } from './cdn-fallback.mjs';

export const SERVER_GUIDE_TITLE = '服务器指引';
export const SERVER_GUIDE_AUTO_CLOSE_SECONDS = 20;
export const SERVER_GUIDE_DEFAULT_ORIGIN = 'http://localhost:8490';
export const SERVER_GUIDE_ROUTES = [
  { label: '游戏主页', path: '/' },
  { label: '注册或登录', path: '/register' },
  { label: '管理页面', path: '/admin' },
  { label: '反馈 Bug', path: '/report-bug' },
  { label: 'Unique 冷却', path: '/unique' },
  { label: 'Super+ 怪物位置', path: '/mobs' },
  { label: '本游戏为 florr.io 复刻，完全开源于 https://github.com/xcx0902/florrio-world' },
];
export const SERVER_GUIDE_ITEMS = SERVER_GUIDE_ROUTES.map((item) =>
  item.path ? { label: item.label, href: `${SERVER_GUIDE_DEFAULT_ORIGIN}${item.path}` } : item,
);

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);

function renderServerGuideModal(origin = SERVER_GUIDE_DEFAULT_ORIGIN) {
  const base = String(origin || SERVER_GUIDE_DEFAULT_ORIGIN).replace(/\/$/, '');
  const entries = SERVER_GUIDE_ROUTES.map(({ label, path: routePath }) => {
    const href = routePath ? `${base}${routePath}` : undefined;
    return `<li class="server-guide-item"><span>${escapeHtml(label)}</span>${href
      ? `<a href="${escapeHtml(href)}" data-guide-path="${escapeHtml(routePath)}">${escapeHtml(href)}</a>`
      : ''}</li>`;
  }).join('\n');
  return `
    <style data-server-guide>
      #server-guide-overlay { position:fixed; inset:0; z-index:2147483647; display:flex; align-items:center; justify-content:center; padding:clamp(12px,3vw,24px); background:radial-gradient(circle at 50% 8%,rgba(91,186,255,.16),transparent 38%),rgba(1,9,26,.72); backdrop-filter:blur(7px) saturate(125%); -webkit-backdrop-filter:blur(7px) saturate(125%); box-sizing:border-box; font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif; }
      #server-guide-dialog { position:relative; isolation:isolate; width:min(560px,calc(100vw - 32px)); max-height:calc(100dvh - 32px); overflow:hidden; box-sizing:border-box; border:1px solid rgba(165,223,255,.64); border-radius:20px; background:linear-gradient(145deg,rgba(20,117,190,.98) 0%,rgba(11,72,139,.98) 46%,rgba(6,43,91,.99) 100%); color:#fff; box-shadow:0 24px 80px rgba(0,9,27,.64),inset 0 1px 0 rgba(255,255,255,.18); }
      #server-guide-dialog::before { content:""; position:absolute; inset:-30% -20% auto; height:60%; background:radial-gradient(circle,rgba(164,232,255,.34),transparent 68%); filter:blur(10px); opacity:.45; pointer-events:none; z-index:-1; }
      #server-guide-dialog::after { content:""; position:absolute; inset:0; border-radius:inherit; background:linear-gradient(115deg,rgba(255,255,255,.09),transparent 28%,transparent 72%,rgba(0,18,52,.16)); pointer-events:none; z-index:-1; }
      #server-guide-header { display:flex; align-items:center; justify-content:space-between; gap:12px; padding:22px 22px 10px; }
      #server-guide-title { margin:0; color:#fff; font-size:clamp(20px,5vw,26px); font-weight:750; letter-spacing:.02em; line-height:1.25; text-shadow:0 2px 16px rgba(0,17,45,.3); }
      #server-guide-title::before { content:""; display:inline-block; width:8px; height:8px; margin:0 10px 3px 0; border-radius:50%; background:#9be7ff; box-shadow:0 0 0 4px rgba(155,231,255,.16),0 0 16px rgba(155,231,255,.85); vertical-align:middle; }
      #server-guide-close { flex:none; width:40px; height:40px; padding:0; border:1px solid rgba(255,255,255,.68); border-radius:50%; background:linear-gradient(145deg,#f2555d,#cf2635); color:white; font-size:25px; font-weight:700; line-height:1; cursor:pointer; box-shadow:0 8px 18px rgba(68,0,12,.28),inset 0 1px 0 rgba(255,255,255,.25); transition:transform .18s ease,filter .18s ease,box-shadow .18s ease; }
      #server-guide-close:hover { background:linear-gradient(145deg,#ff6970,#d92a3a); transform:translateY(-1px); filter:brightness(1.04); box-shadow:0 10px 22px rgba(68,0,12,.34),inset 0 1px 0 rgba(255,255,255,.28); }
      #server-guide-close:active { transform:scale(.96); }
      #server-guide-close:focus-visible, #server-guide-items a:focus-visible { outline:3px solid #ffe27a; outline-offset:2px; }
      #server-guide-countdown { display:inline-flex; align-items:center; gap:7px; margin:0 22px 15px; padding:6px 10px; border:1px solid rgba(190,232,255,.28); border-radius:999px; background:rgba(2,30,69,.34); color:#dff3ff; font-size:12px; letter-spacing:.02em; box-shadow:inset 0 1px 0 rgba(255,255,255,.08); }
      #server-guide-countdown::before { content:""; width:6px; height:6px; flex:none; border-radius:50%; background:#9be7ff; box-shadow:0 0 10px rgba(155,231,255,.95); }
      #server-guide-items { display:grid; gap:10px; max-height:min(58vh,520px); overflow-y:auto; margin:0; padding:0 18px 20px; list-style:none; overscroll-behavior:contain; scrollbar-color:rgba(165,223,255,.65) rgba(3,25,58,.28); scrollbar-width:thin; }
      #server-guide-items::-webkit-scrollbar { width:8px; }
      #server-guide-items::-webkit-scrollbar-track { border-radius:999px; background:rgba(3,25,58,.28); }
      #server-guide-items::-webkit-scrollbar-thumb { border:2px solid transparent; border-radius:999px; background:rgba(165,223,255,.65); background-clip:padding-box; }
      .server-guide-item { position:relative; display:grid; gap:5px; min-width:0; padding:12px 14px 12px 16px; border:1px solid rgba(213,239,255,.22); border-radius:12px; background:linear-gradient(135deg,rgba(4,45,91,.46),rgba(2,28,66,.28)); color:#fff; font-size:14px; line-height:1.45; overflow-wrap:anywhere; box-shadow:0 5px 16px rgba(0,9,30,.14),inset 0 1px 0 rgba(255,255,255,.07); transition:transform .18s ease,border-color .18s ease,background .18s ease,box-shadow .18s ease; }
      .server-guide-item::before { content:""; position:absolute; top:12px; bottom:12px; left:0; width:3px; border-radius:3px; background:linear-gradient(180deg,#9be7ff,#69b8ff); box-shadow:0 0 10px rgba(125,207,255,.38); opacity:.9; }
      .server-guide-item:hover { transform:translateY(-1px); border-color:rgba(190,232,255,.48); background:linear-gradient(135deg,rgba(9,67,126,.58),rgba(3,38,82,.42)); box-shadow:0 8px 20px rgba(0,9,30,.22),inset 0 1px 0 rgba(255,255,255,.1); }
      .server-guide-item span { color:rgba(255,255,255,.98); font-weight:650; }
      #server-guide-items a { color:#c9f0ff; text-decoration:underline; text-decoration-thickness:1px; text-underline-offset:3px; transition:color .18s ease; }
      #server-guide-items a:hover { color:#fff; }
      @media (max-width:480px) { #server-guide-overlay { padding:10px; } #server-guide-dialog { width:calc(100vw - 20px); max-height:calc(100dvh - 20px); border-radius:16px; } #server-guide-header { padding:16px 13px 9px; } #server-guide-title::before { width:7px; height:7px; margin-right:8px; } #server-guide-close { width:38px; height:38px; } #server-guide-countdown { margin:0 13px 12px; } #server-guide-items { max-height:60vh; padding:0 10px 14px; } .server-guide-item { padding:10px 12px 10px 14px; font-size:13px; } }
      @media (prefers-reduced-motion:reduce) { #server-guide-close, .server-guide-item, #server-guide-items a { transition:none; } }
    </style>
    <div id="server-guide-overlay">
      <section id="server-guide-dialog" role="dialog" aria-modal="true" aria-labelledby="server-guide-title">
        <header id="server-guide-header">
          <h1 id="server-guide-title">${escapeHtml(SERVER_GUIDE_TITLE)}</h1>
          <button id="server-guide-close" type="button" aria-label="关闭服务器指引">×</button>
        </header>
        <span id="server-guide-countdown" role="status">${SERVER_GUIDE_AUTO_CLOSE_SECONDS} 秒后自动关闭</span>
        <ul id="server-guide-items">${entries}</ul>
      </section>
    </div>
    <script data-server-guide>
      (() => {
        const overlay = document.getElementById('server-guide-overlay');
        const closeButton = document.getElementById('server-guide-close');
        const countdown = document.getElementById('server-guide-countdown');
        if (!overlay || !closeButton || !countdown) return;
        if (typeof window !== 'undefined' && window.location && window.location.origin &&
            window.location.origin !== 'null' && typeof overlay.querySelectorAll === 'function') {
          const rawOrigin = window.location.origin;
          const currentOrigin = rawOrigin.endsWith('/') ? rawOrigin.slice(0, -1) : rawOrigin;
          for (const link of overlay.querySelectorAll('a[data-guide-path]')) {
            const target = currentOrigin + link.getAttribute('data-guide-path');
            link.href = target;
            link.textContent = target;
          }
        }
        let remaining = ${SERVER_GUIDE_AUTO_CLOSE_SECONDS};
        let timer = setInterval(() => {
          remaining -= 1;
          countdown.textContent = remaining + ' 秒后自动关闭';
          if (remaining <= 0) close();
        }, 1000);
        function close() {
          if (timer !== null) { clearInterval(timer); timer = null; }
          overlay.remove();
        }
        closeButton.addEventListener('click', close);
      })();
    </script>`;
}

function renderRoleToggleBar() {
  return `
    <style data-role-bar>
      #local-role-bar { position:fixed; top:10px; right:12px; z-index:2147483640; display:inline-flex; align-items:center; gap:6px; padding:5px 8px; border:1px solid rgba(255,255,255,.28); border-radius:999px; background:rgba(8,22,42,.78); backdrop-filter:blur(6px); -webkit-backdrop-filter:blur(6px); color:#fff; font:600 12px/1 system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif; box-shadow:0 4px 16px rgba(0,0,0,.35); user-select:none; }
      #local-role-bar.collapsed .role-expanded { display:none; }
      #local-role-dot { width:8px; height:8px; border-radius:50%; background:#ffd25a; box-shadow:0 0 8px rgba(255,210,90,.85); flex:none; }
      #local-role-bar[data-role="player"] #local-role-dot { background:#8ec5ff; box-shadow:0 0 8px rgba(142,197,255,.75); }
      #local-role-label { white-space:nowrap; color:#fff; }
      #local-role-toggle, #local-role-collapse { appearance:none; border:1px solid rgba(255,255,255,.32); border-radius:999px; background:rgba(255,255,255,.14); color:#fff; padding:4px 9px; font:600 12px/1 inherit; cursor:pointer; transition:background .15s ease; }
      #local-role-toggle:hover, #local-role-collapse:hover { background:rgba(255,255,255,.26); }
      #local-role-toggle:disabled { opacity:.55; cursor:default; }
      #local-role-admin-link { color:#ffe082; text-decoration:none; padding:4px 8px; border-radius:999px; border:1px solid rgba(255,224,130,.4); background:rgba(255,210,90,.14); white-space:nowrap; }
      #local-role-admin-link:hover { background:rgba(255,210,90,.28); color:#fff; }
      #local-role-bar[data-role="player"] #local-role-admin-link { display:none; }
      #local-role-collapse { padding:4px 7px; }
    </style>
    <div id="local-role-bar" data-role="admin">
      <span id="local-role-dot"></span>
      <span id="local-role-label">管理员</span>
      <button id="local-role-toggle" class="role-expanded" type="button">切换为玩家</button>
      <a id="local-role-admin-link" class="role-expanded" href="/admin" target="_blank" rel="noopener">管理后台</a>
      <button id="local-role-collapse" type="button" title="折叠/展开权限栏">−</button>
    </div>
    <script data-role-bar>
      (() => {
        if (typeof window === 'undefined' || typeof document === 'undefined') return;
        const bar = document.getElementById('local-role-bar');
        const label = document.getElementById('local-role-label');
        const toggle = document.getElementById('local-role-toggle');
        const collapse = document.getElementById('local-role-collapse');
        if (!bar || !label || !toggle || !collapse) return;
        let isAdmin = true;
        let syncedToken = '';
        let busy = false;
        const getToken = () => {
          try { return localStorage.getItem('cp6_player_id') || ''; } catch { return ''; }
        };
        const render = (hasToken) => {
          bar.setAttribute('data-role', isAdmin ? 'admin' : 'player');
          label.textContent = hasToken ? (isAdmin ? '管理员' : '玩家') : '默认管理员';
          toggle.textContent = isAdmin ? '切换为玩家' : '切换为管理员';
          toggle.disabled = busy || !hasToken;
          toggle.title = hasToken ? '一键切换管理员/普通玩家权限' : '点击开始游戏生成账号后即可切换';
        };
        const sync = async () => {
          const token = getToken();
          if (!token) { render(false); return; }
          if (token === syncedToken) return;
          try {
            const resp = await fetch('/world/accounts/role', {
              headers: { Authorization: 'Bearer ' + token },
              cache: 'no-store',
            });
            if (resp.ok) {
              const data = await resp.json();
              isAdmin = Boolean(data.isAdmin);
              syncedToken = token;
              render(true);
            } else {
              render(false);
            }
          } catch {
            render(false);
          }
        };
        toggle.addEventListener('click', async () => {
          const token = getToken();
          if (!token || busy) return;
          busy = true;
          render(true);
          try {
            const resp = await fetch('/world/accounts/role', {
              method: 'POST',
              headers: {
                Authorization: 'Bearer ' + token,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({ isAdmin: !isAdmin }),
            });
            if (resp.ok) {
              const data = await resp.json();
              isAdmin = Boolean(data.isAdmin);
              syncedToken = token;
            }
          } finally {
            busy = false;
            render(Boolean(getToken()));
          }
        });
        collapse.addEventListener('click', () => {
          const collapsed = bar.classList.toggle('collapsed');
          collapse.textContent = collapsed ? '+' : '−';
        });
        render(Boolean(getToken()));
        void sync();
        setInterval(() => {
          if (getToken() !== syncedToken) void sync();
        }, 1500);
      })();
    </script>`;
}

// Keep the host and CDN export on the same public resource allowlist.
export async function createResources(manifest) {
  const resources = new Map(
    manifest.files.filter((file) => file.serveAt).map((file) => [file.serveAt, file]),
  );
  const home = { path: 'web/index.html', contentType: 'text/html; charset=utf-8' };
  resources.set('/', home);
  resources.set('/index.html', home);
  for (const file of ['register', 'admin', 'mobs', 'unique', 'report-bug', 'rift-redeem']) {
    const resource = { path: `web/${file}.html`, contentType: 'text/html; charset=utf-8' };
    for (const route of [`/${file}`, `/${file}/`, `/${file}.html`]) resources.set(route, resource);
  }
  for (const file of [
    'catalog.js',
    'local.js',
    'bootstrap.js',
    'register.js',
    'register.css',
    'rift-redeem.js',
    'rift-redeem.css',
    'admin.js',
    'admin.css',
    'admin-map.js',
    'world-map.js',
    'mobs.js',
    'mobs.css',
    'game-icons.js',
    'game-icons.css',
    'unique.js',
    'unique.css',
    'report-bug.js',
    'report-bug.css',
  ]) {
    resources.set('/' + file, {
      path: 'web/' + file,
      contentType: file.endsWith('.js')
        ? 'text/javascript; charset=utf-8'
        : 'text/css; charset=utf-8',
    });
  }
  for (const file of manifest.files) {
    const match = file.path.match(/\/embedded\/(maps\/\w+\.tmj|tiles\/(?:tileset\.tsj|\w+\.svg))$/);
    if (match) resources.set('/static/' + match[1], { ...file });
  }
  const icons = JSON.parse(
    await readFile(path.join(root, 'web/assets/catalog/manifest.json'), 'utf8'),
  );
  resources.set('/assets/catalog/manifest.json', {
    path: 'web/assets/catalog/manifest.json',
    contentType: 'application/json',
  });
  for (const file of icons.files) {
    resources.set('/assets/catalog/' + file.path, {
      path: 'web/assets/catalog/' + file.path,
      contentType: 'image/svg+xml',
      sha256: file.sha256,
    });
  }
  return resources;
}

export function isCdnResource(resource) {
  return !resource.contentType.startsWith('text/html');
}

export async function resourceBody(route, resource, adapted) {
  if (route === '/client.js' && adapted) return Buffer.from(adapted.source);
  if (resource.preview) return resource.preview;
  let body = await readFile(path.join(root, resource.path));
  if (route.startsWith('/static/maps/')) {
    const { layers, tilesets } = JSON.parse(body);
    const visible = layers.filter((layer) => layer.type === 'tilelayer' && layer.visible);
    body = Buffer.from(JSON.stringify({ layers: visible, tilesets }));
    resource.preview = body;
  }
  if (route.startsWith('/static/tiles/') && route.endsWith('.svg')) {
    // Embedded tiles are SVG fragments. Standalone images need the XML namespace.
    body = Buffer.from(
      body.toString().replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '),
    );
    resource.preview = body;
  }
  return body;
}

export function normalizeCdnPrefix(value) {
  if (value === undefined) return undefined;
  const invalid = () =>
    new Error('--cdn must be an absolute HTTP(S) URL without credentials, query or fragment');
  if (typeof value !== 'string' || !/^https?:\/\//i.test(value) || /[\s\\'"<>`?&#]/.test(value))
    throw invalid();
  let url;
  try {
    url = new URL(value);
  } catch {
    throw invalid();
  }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw invalid();
  return url.href.endsWith('/') ? url.href : url.href + '/';
}

export function renderPage(body, { route, adapted, cdn, resources, origin }) {
  let html = body.toString();
  const homeRoute = route === '/' || route === '/index.html';
  if (homeRoute && adapted) {
    html = html.replace(
      '<script src="/bootstrap.js">',
      '<script src="/catalog.js"></script>\n  <script src="/local.js"></script>\n  <script src="/bootstrap.js">',
    );
  }
  if (homeRoute) {
    html = html.replace('</body>', `${renderRoleToggleBar()}\n${renderServerGuideModal(origin)}\n</body>`);
  }
  if (cdn) {
    // Rewrite only public assets, leaving navigation and /world/ APIs on the page origin.
    html = html.replace(/(["'])(\/[^"'\s]*)\1/g, (match, quote, asset) => {
      const resource = resources.get(asset);
      return resource && isCdnResource(resource)
        ? quote + new URL(asset.slice(1), cdn).href + quote
        : match;
    });
    const config = JSON.stringify(cdn).replace(/</g, '\\u003c');
    html = html.replace(
      '<head>',
      `<head>\n    <script>window.__worldCdn = ${config};\n(${installCdnFallback.toString()})(window.__worldCdn);</script>`,
    );
  }
  return Buffer.from(html);
}

export function contentSecurityPolicy(cdn) {
  const source = cdn ? ' ' + new URL(cdn).origin : '';
  return (
    `default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${source}; ` +
    `style-src 'self' 'unsafe-inline'${source}; img-src 'self' data: blob:${source}; ` +
    `font-src 'self'${source}; connect-src 'self'${source}; manifest-src 'self'${source}; ` +
    "frame-src 'none'; object-src 'none'; base-uri 'self'"
  );
}
