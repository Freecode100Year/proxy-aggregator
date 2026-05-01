/**
 * proxy-aggregator Worker
 *  - scheduled(): 每天北京时间 02:00 自动抓取节点写入 KV
 *  - fetch():     从 KV 读取节点并渲染 HTML 页面
 */

/* -------------------- 数据源配置（可自行增删） -------------------- */
const SOURCE_URLS = [
  // --- 纯文本 / Base64 格式 ---
  "https://raw.githubusercontent.com/freefq/free/master/v2",
  // --- Clash YAML 格式（自动识别解析）---
  // 高频更新（30 分钟 ~ 每小时）
  "https://raw.githubusercontent.com/PuddinCat/BestClash/refs/heads/main/proxies.yaml",
  "https://raw.githubusercontent.com/Au1rxx/free-vpn-subscriptions/main/output/clash.yaml",
  "https://raw.githubusercontent.com/dongchengjie/airport/refs/heads/main/subs/merged/tested_within.yaml",
  "https://raw.githubusercontent.com/anaer/Sub/main/clash.yaml",
  // 每日更新
  "https://raw.githubusercontent.com/peasoft/NoMoreWalls/master/list.yml",
  "https://raw.githubusercontent.com/chengaopan/AutoMergePublicNodes/master/list.yml",
  "https://raw.githubusercontent.com/mahdibland/ShadowsocksAggregator/master/Eternity.yml",
  // 稳定源
  "https://raw.githubusercontent.com/SnapdragonLee/SystemProxy/master/dist/clash_config.yaml",
  "https://raw.githubusercontent.com/SnapdragonLee/SystemProxy/master/dist/clash_config_extra.yaml",
  "https://raw.githubusercontent.com/Ruk1ng001/freeSub/main/clash.yaml",
  "https://raw.githubusercontent.com/mfuu/v2ray/master/clash.yaml",
  "https://raw.githubusercontent.com/ermaozi/get_subscribe/main/subscribe/clash.yml",
];

/* -------------------- 工具函数 -------------------- */

/** HTML 转义，防止 XSS */
function escapeHtml(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** 从纯文本中提取协议链接（每次新建 RegExp 避免 lastIndex 污染） */
function extractLinks(text) {
  const links = new Set();
  const makeRe = () => /(?:vmess|vless|ss|ssr|trojan):\/\/[^\s'"<>]+/gi;

  // 直接匹配明文链接
  const re1 = makeRe();
  let m;
  while ((m = re1.exec(text)) !== null) links.add(m[0]);

  // 尝试对看似 Base64 的整行解码后再匹配
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim();
    if (!t || !/^[A-Za-z0-9+/]+={0,2}$/.test(t) || t.length % 4 !== 0) continue;
    try {
      const decoded = atob(t);
      const re2 = makeRe();
      let m2;
      while ((m2 = re2.exec(decoded)) !== null) links.add(m2[0]);
    } catch (_) {}
  }

  return Array.from(links);
}

/**
 * 把单个代理条目（block 或 inline props 字符串）转换为协议 URI
 */
function proxyToUri(raw) {
  // 统一提取字段：兼容 block 格式（key: val）和 flow 格式（key: val,）
  const get = (key) => {
    const m = raw.match(new RegExp(
      `(?:^|[\\n,{])\\s*${key}:\\s*['"]?([^,'"{}\n]+?)['"]?(?=\\s*[,}\\n]|$)`, 'i'
    ));
    return m ? m[1].trim().replace(/^['"]|['"]$/g, '') : '';
  };

  const type   = get('type');
  const name   = get('name') || 'node';
  const server = get('server');
  const port   = get('port');
  if (!type || !server || !port) return null;

  try {
    if (type === 'vmess') {
      const wsPath = raw.match(/\bpath:\s*['"]?([^\s,'"{}]+)/)?.[1] || '/';
      const wsHost = raw.match(/\bHost:\s*['"]?([^\s,'"{}]+)/)?.[1]
                  || get('servername') || server;
      const cfg = {
        v: "2", ps: name, add: server, port: String(port),
        id: get('uuid'), aid: get('alterId') || '0',
        net: get('network') || 'tcp', type: 'none',
        host: wsHost, path: wsPath,
        tls: /\btls:\s*true\b/i.test(raw) ? 'tls' : '',
      };
      return 'vmess://' + btoa(unescape(encodeURIComponent(JSON.stringify(cfg))));
    }
    if (type === 'ss') {
      const cred = btoa(unescape(encodeURIComponent(`${get('cipher')}:${get('password')}`)));
      return `ss://${cred}@${server}:${port}#${encodeURIComponent(name)}`;
    }
    if (type === 'trojan') {
      return `trojan://${get('password')}@${server}:${port}#${encodeURIComponent(name)}`;
    }
    if (type === 'vless') {
      const net = get('network') || 'tcp';
      const sec = /\btls:\s*true\b/i.test(raw) ? 'tls' : 'none';
      return `vless://${get('uuid')}@${server}:${port}?type=${net}&security=${sec}#${encodeURIComponent(name)}`;
    }
  } catch (_) {}
  return null;
}

/**
 * 解析 Clash YAML，支持：
 *  - proxies: 有无顶级 key 均可
 *  - block 格式（多行 key: value）
 *  - flow/inline 格式（单行 {key: value, ...}）
 */
function parseClashYaml(text) {
  const links = [];

  // 提取 proxies 区块：截取到下一个顶级 key（列 0 的 word: 行）
  let body = text;
  const parts = text.split(/^(?=[a-zA-Z][\w-]*:\s*(?:\n|$))/m);
  for (const part of parts) {
    if (/^proxies:\s*\n/.test(part)) {
      body = part.replace(/^proxies:\s*\n/, '');
      break;
    }
  }

  // ── Flow/inline 格式：- {name: xxx, type: xxx, ...} ──
  const flowRe = /^\s*-\s*\{([^}]+)\}/gm;
  let fm;
  while ((fm = flowRe.exec(body)) !== null) {
    const uri = proxyToUri(fm[1]);
    if (uri) links.push(uri);
  }

  // ── Block 格式：- name: xxx（多行）──
  // 找所有入口位置，然后逐段提取
  const entryPositions = [];
  const entryRe = /^[ \t]*-[ \t]+name:/gm;
  let em;
  while ((em = entryRe.exec(body)) !== null) entryPositions.push(em.index);

  for (let i = 0; i < entryPositions.length; i++) {
    const block = body.slice(entryPositions[i], entryPositions[i + 1] ?? body.length);
    const uri = proxyToUri(block);
    if (uri) links.push(uri);
  }

  return links;
}

/** 从所有数据源抓取并按协议分类，同时返回每个源的详细日志 */
async function fetchAndParseSources() {
  const allLinks = new Set();
  const logs = [];   // 每个源的结果记录

  for (const url of SOURCE_URLS) {
    const shortUrl = url.replace('https://raw.githubusercontent.com/', '');
    try {
      const resp = await fetch(url, { cf: { cacheTtl: 0 } });
      if (!resp.ok) {
        logs.push(`❌ HTTP ${resp.status}  ${shortUrl}`);
        continue;
      }
      const text = await resp.text();
      const isYaml = /\.ya?ml$/i.test(url) || /^proxies:/m.test(text);
      const links = isYaml ? parseClashYaml(text) : extractLinks(text);
      links.forEach(l => allLinks.add(l));
      const fmt = isYaml ? 'YAML' : 'URI';
      logs.push(`✅ [${fmt}] ${links.length} 条  ${shortUrl}`);
    } catch (err) {
      logs.push(`💥 错误: ${err.message}  ${shortUrl}`);
    }
  }

  const categorized = { vmess: [], vless: [], ss: [], ssr: [], trojan: [] };
  for (const link of allLinks) {
    const proto = link.split("://")[0];
    if (proto in categorized) categorized[proto].push(link);
  }
  Object.keys(categorized).forEach(k => categorized[k].sort());

  return { lastUpdated: new Date().toISOString(), data: categorized, logs };
}

/* -------------------- 定时任务（每天自动运行） -------------------- */
async function scheduled(event, env, ctx) {
  try {
    const payload = await fetchAndParseSources();
    await env.PROXY_KV.put("lastUpdated", payload.lastUpdated);
    await env.PROXY_KV.put("data", JSON.stringify(payload.data));
    console.log("[CRON] 节点已更新并写入 KV。");
  } catch (e) {
    console.error("[CRON] 更新失败:", e);
  }
}

/* -------------------- HTTP 请求（渲染网页） -------------------- */
async function handleFetch(request, env, ctx) {
  if (request.method !== "GET") {
    return new Response("Method Not Allowed", { status: 405 });
  }

  // 手动触发刷新：访问 /refresh 立即抓取并写入 KV
  const url = new URL(request.url);
  if (url.pathname === "/refresh") {
    try {
      const payload = await fetchAndParseSources();
      await env.PROXY_KV.put("lastUpdated", payload.lastUpdated);
      await env.PROXY_KV.put("data", JSON.stringify(payload.data));
      const total = Object.values(payload.data).reduce((s, l) => s + l.length, 0);
      const report = payload.logs.join('\n') + `\n\n共抓取 ${total} 个节点（去重后）`;
      return new Response(report, { status: 200, headers: { "Content-Type": "text/plain;charset=UTF-8" } });
    } catch (e) {
      return new Response(`❌ 更新失败：${e.message}`, { status: 500 });
    }
  }

  const lastUpdated = await env.PROXY_KV.get("lastUpdated");
  const dataJson    = await env.PROXY_KV.get("data");

  // KV 为空时（还未运行过定时任务）的提示页
  if (!lastUpdated || !dataJson) {
    return new Response(`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <title>节点聚合 – 首次更新中…</title>
  <script src="https://cdn.tailwindcss.com"></script>
</head>
<body class="bg-gray-50 flex min-h-screen items-center justify-center">
  <div class="text-center p-8 bg-white rounded-xl shadow">
    <h2 class="text-xl font-semibold mb-3">节点列表正在首次更新，请稍后刷新页面</h2>
    <p class="text-sm text-gray-500">定时任务每天北京时间 02:00 自动运行。</p>
    <p class="text-sm text-gray-400 mt-2">如需立即获取数据，请前往 Cloudflare Dashboard 手动触发一次定时任务。</p>
  </div>
</body>
</html>`, { status: 200, headers: { "Content-Type": "text/html;charset=UTF-8" } });
  }

  let data;
  try { data = JSON.parse(dataJson); }
  catch (_) { data = {}; }

  // 北京时间（UTC+8）
  const beijingTime = new Date(new Date(lastUpdated).getTime() + 8 * 3600 * 1000);
  const formattedTime = beijingTime.toLocaleString("zh-CN", {
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
  });

  const totalCount = Object.values(data).reduce((s, l) => s + l.length, 0);
  // 只渲染有节点的分类
  const categories = Object.entries(data).filter(([, list]) => list.length > 0);

  const html = `<!doctype html>
<html lang="zh-CN" class="scroll-smooth">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>免费节点聚合</title>
  <script src="https://cdn.tailwindcss.com"></script>
</head>
<body class="bg-gray-50 min-h-screen flex flex-col">

  <!-- V2rayN 下载提示栏 -->
  <div class="bg-blue-600 text-white text-sm py-2 px-4 text-center">
    📥 客户端推荐：
    <a href="https://github.com/2dust/v2rayN" target="_blank" rel="noopener"
       class="underline font-semibold hover:text-blue-200 transition">
      V2rayN 官方下载（Windows）→ github.com/2dust/v2rayN
    </a>
  </div>

  <header class="bg-white shadow sticky top-0 z-10">
    <div class="max-w-5xl mx-auto px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
      <div>
        <h1 class="text-xl font-bold text-gray-800">免费节点聚合</h1>
        <p class="text-sm text-gray-500">
          共 <span class="font-semibold text-blue-600">${totalCount}</span> 个节点
        </p>
      </div>
      <p class="text-xs text-gray-400">最后更新：${formattedTime}（北京时间）</p>
    </div>
  </header>

  <main class="flex-1 max-w-5xl mx-auto px-4 py-6 w-full">
    <div class="space-y-8">
      ${categories.map(([proto, list]) => `
      <section>
        <div class="flex items-center justify-between mb-3">
          <h2 class="text-base font-semibold text-gray-700 flex items-center gap-2">
            ${escapeHtml(proto.toUpperCase())}
            <span class="text-xs bg-gray-200 text-gray-600 px-2 py-0.5 rounded-full">${list.length}</span>
          </h2>
          <button class="copy-all-btn text-xs px-3 py-1 bg-gray-700 text-white rounded hover:bg-gray-800 transition"
                  data-proto="${escapeHtml(proto)}">
            复制全部
          </button>
        </div>
        <div class="space-y-2">
          ${list.map(link => `
          <div class="bg-white border border-gray-200 rounded-lg p-3 flex flex-col sm:flex-row sm:items-center gap-2">
            <div class="flex-1 min-w-0 break-all text-xs font-mono text-gray-700">${escapeHtml(link)}</div>
            <button class="copy-btn shrink-0 text-xs px-3 py-1 bg-blue-500 text-white rounded hover:bg-blue-600 transition"
                    data-link="${escapeHtml(link)}">
              复制
            </button>
          </div>`).join("")}
        </div>
      </section>`).join("")}
    </div>
  </main>

  <footer class="mt-8 bg-white border-t px-4 py-3 text-center text-xs text-gray-400">
    数据来源于公开 GitHub 仓库 · 仅供学习研究，请遵守当地法律法规
  </footer>

  <script>
    // 单条复制
    document.querySelectorAll('.copy-btn').forEach(btn => {
      btn.addEventListener('click', async e => {
        const el = e.currentTarget;          // await 后 currentTarget 会变 null，提前保存
        const link = el.dataset.link;
        try {
          await navigator.clipboard.writeText(link);
          el.textContent = '已复制 ✓';
          setTimeout(() => { el.textContent = '复制'; }, 1500);
        } catch (_) {
          el.textContent = '失败';
          setTimeout(() => { el.textContent = '复制'; }, 1500);
        }
      });
    });

    // 整类复制
    const allLinks = ${JSON.stringify(Object.fromEntries(categories))};
    document.querySelectorAll('.copy-all-btn').forEach(btn => {
      btn.addEventListener('click', async e => {
        const el = e.currentTarget;          // 同上，提前保存
        const proto = el.dataset.proto;
        try {
          await navigator.clipboard.writeText((allLinks[proto] || []).join('\\n'));
          el.textContent = '已复制全部 ✓';
          setTimeout(() => { el.textContent = '复制全部'; }, 1500);
        } catch (_) {
          el.textContent = '失败';
          setTimeout(() => { el.textContent = '复制全部'; }, 1500);
        }
      });
    });
  </script>

</body>
</html>`;

  return new Response(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html;charset=UTF-8",
      "Content-Security-Policy":
        "default-src 'self'; script-src 'self' 'unsafe-inline' https://cdn.tailwindcss.com; style-src 'self' 'unsafe-inline';",
    },
  });
}

/* -------------------- 默认导出（Cloudflare Workers ES Module 格式） -------------------- */
export default {
  fetch: handleFetch,
  scheduled,
};
