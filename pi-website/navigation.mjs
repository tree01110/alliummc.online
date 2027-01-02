const pages=[['/','HOME'],['/plugins/','PLUGINS'],['/map/','MAP'],['/players/','PLAYERS'],['/levels/','LEVELS'],['/shops/','SHOPS'],['/history/','HISTORY']];
const css=`<style id="allium-unified-nav-style">
.allium-unified-nav .nav-inner{gap:14px;flex-wrap:wrap;justify-content:space-between}
.allium-unified-nav .nav-links{display:flex;gap:clamp(8px,1.2vw,18px);flex-wrap:wrap;justify-content:center}
.allium-unified-nav .nav-links a{display:block;font-size:14px;white-space:nowrap}
.allium-unified-nav .nav-social-label{position:absolute;clip:rect(0,0,0,0);width:1px;height:1px;overflow:hidden;white-space:nowrap}
.allium-unified-nav .nav-socials{display:flex;align-items:center;gap:6px;margin-left:0}
.allium-unified-nav .nav-socials .nav-donate{display:inline-flex;width:auto;min-width:0;height:34px;gap:6px;padding:0 10px;font:700 12px/1 system-ui,sans-serif;letter-spacing:.05em;color:#f6eaff;border:1px solid #9967dd;background:#352052;border-radius:7px;text-decoration:none;white-space:nowrap}
.allium-unified-nav .nav-donate:hover{background:#553382;border-color:#d1a6ff}.allium-unified-nav .nav-donate span{font-size:16px;color:#e5b9ff}
.allium-unified-nav .allium-mobile-menu{display:none}
.allium-unified-nav .allium-mobile-panel{display:none}
.allium-unified-nav .allium-hamburger{display:grid;place-items:center;width:42px;height:42px;border:1px solid #4a3678;border-radius:7px;background:#17112f;color:#e8d9ff;cursor:pointer;list-style:none;font:700 23px/1 system-ui,sans-serif}
.allium-unified-nav .allium-hamburger::-webkit-details-marker{display:none}
.allium-unified-nav .allium-hamburger .menu-close{display:none}
.allium-unified-nav .allium-mobile-menu[open] .menu-open{display:none}
.allium-unified-nav .allium-mobile-menu[open] .menu-close{display:inline}
.allium-unified-nav .allium-mobile-panel a{display:block;padding:11px 14px;border-radius:6px;color:#ded6f1;text-decoration:none;font:600 14px/20px system-ui,sans-serif}
.allium-unified-nav .allium-mobile-panel a:hover,.allium-unified-nav .allium-mobile-panel a.active{background:#251a43;color:#75dfff}
.allium-unified-nav .allium-mobile-socials{display:none}
@media(max-width:1199px){
.allium-unified-nav .nav-inner{min-height:66px;gap:8px;flex-wrap:nowrap;justify-content:flex-start}
.allium-unified-nav .nav-links{display:none!important}
.allium-unified-nav .nav-socials{margin-left:auto;flex-shrink:0}
.allium-unified-nav .allium-mobile-menu{display:block;flex-shrink:0}
.allium-unified-nav .allium-mobile-menu[open] .allium-mobile-panel{display:grid;position:absolute;top:100%;right:12px;left:12px;margin:6px auto 0;max-width:430px;max-height:calc(100dvh - 82px);overflow:auto;padding:8px;gap:3px;background:#0b081b;border:1px solid #49376f;border-radius:9px;box-shadow:0 12px 28px #0008;z-index:200}
}
@media(max-width:600px){
.allium-unified-nav .nav-inner{min-height:60px;gap:6px}
.allium-unified-nav .brand{gap:6px;flex-shrink:0}
.allium-unified-nav .brand img{width:34px;height:34px}
.allium-unified-nav .brand-allium{display:inline!important}
.allium-unified-nav .brand-season{display:none!important}
.allium-unified-nav .nav-socials{padding-left:0;border:0;gap:0}
.allium-unified-nav .nav-socials>a:not(.nav-donate){display:none}
.allium-unified-nav .nav-socials .nav-donate{padding:0 8px;height:34px;font-size:11px}
.allium-unified-nav .allium-hamburger{width:38px;height:36px;font-size:21px}
.allium-unified-nav .allium-mobile-socials{display:flex;gap:6px;border-top:1px solid #30254f;padding-top:5px;margin-top:3px}
.allium-unified-nav .allium-mobile-socials a{display:flex;align-items:center;gap:7px;padding:9px 12px;font-size:12px;flex:1}
.allium-unified-nav .allium-mobile-socials img{width:20px;height:20px;object-fit:contain}
}
</style>`;
// Only the current Season 14 tabs receive this presentation layer. Historic
// archive routes, standalone embeds, and the original preview stay unchanged.
const themedPaths = new Set([...pages.map(([href]) => href.replace(/\/$/,'') || '/'), '/claims']);
const themeLink = '<link id="allium-minecraft-theme" rel="stylesheet" href="/assets/minecraft-theme.css?v=20270102.7">';
function injectMinecraftTheme(html, path) {
 if (!themedPaths.has(path)) return html;
 html = html.replace(/<body\b[^>]*>/i, tag => {
  const match = tag.match(/\bclass=(["'])([^"']*)\1/i);
  if (!match) return tag.replace(/>$/, ' class="minecraft-theme">');
  if (match[2].split(/\s+/).includes('minecraft-theme')) return tag;
  return tag.replace(match[0], 'class=' + match[1] + match[2] + ' minecraft-theme' + match[1]);
 });
 if (!html.includes('id="allium-minecraft-theme"')) html = html.replace(/<\/head>/i,themeLink+'</head>');
 return html;
}
export function injectNavigation(html,pathname='/'){
 const path=pathname.replace(/index\.html$/i,'').replace(/\/$/,'')||'/';
 const themed=themedPaths.has(path);
 const links=pages.map(([href,label])=>`<a href="${href}"${(href.replace(/\/$/,'')||'/')===path?' aria-current="page" class="active"':''}>${themed?`<img class="nav-pixel-icon" alt="" width="32" height="32" src="/assets/nav-icons/${label.toLowerCase()}.png?v=001fcd2">`:''}<span>${label}</span></a>`).join('');
 const nav=`<nav class="site-nav allium-unified-nav" aria-label="Main navigation"><div class="wrap nav-inner"><a class="brand" href="/"><img alt="" src="/assets/allium-flower.png"><span class="brand-allium">ALLIUM</span><b class="brand-season">SEASON 14</b></a><div class="nav-links">${links}</div><div class="nav-socials"><a href="https://discord.gg/eySfvMJ" target="_blank" rel="noopener" title="Discord"><img alt="" src="/assets/discord-icon.png"><span class="nav-social-label">Discord</span></a><a href="https://www.instagram.com/allium.server/" target="_blank" rel="noopener" title="Instagram"><img alt="" src="/assets/instagram-icon.png"><span class="nav-social-label">Instagram</span></a><a class="nav-donate" href="https://alliummc.buycraft.net/" target="_blank" rel="noopener" title="Donate">${themed?`<img class="donate-pixel-icon" alt="" src="/assets/nav-icons/donate.png" width="24" height="24">`:`<span aria-hidden="true">♥</span>`} DONATE</a></div><details class="allium-mobile-menu"><summary class="allium-hamburger" aria-label="Toggle navigation"><span class="menu-open" aria-hidden="true">☰</span><span class="menu-close" aria-hidden="true">×</span></summary><div class="allium-mobile-panel">${links}<div class="allium-mobile-socials"><a href="https://discord.gg/eySfvMJ" target="_blank" rel="noopener"><img alt="" src="/assets/discord-icon.png">Discord</a><a href="https://www.instagram.com/allium.server/" target="_blank" rel="noopener"><img alt="" src="/assets/instagram-icon.png">Instagram</a>${themed?`<a class="mobile-donate" href="https://alliummc.buycraft.net/" target="_blank" rel="noopener"><img alt="" src="/assets/nav-icons/donate.png">Donate</a>`:""}</div></div></details></div></nav>`;
 const old=/<nav\b[^>]*class=["'][^"']*\bsite-nav\b[^"']*["'][^>]*>[\s\S]*?<\/nav>/i;
 const claims=/<header\b[^>]*class=["'][^"']*\bclaims-header\b[^"']*["'][^>]*>[\s\S]*?<\/header>/i;
 if(old.test(html))html=html.replace(old,nav);else if(claims.test(html))html=html.replace(claims,nav);else html=html.replace(/<body\b[^>]*>/i,m=>m+nav);
 html = html.includes('id="allium-unified-nav-style"')?html:html.replace(/<\/head>/i,css+'</head>');
 return injectMinecraftTheme(html,path);
}
