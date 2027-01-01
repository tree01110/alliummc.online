const pages=[['/','HOME'],['/plugins/','PLUGINS'],['http://play.alliummc.online:8486/','MAP'],['/players/','PLAYERS'],['/levels/','LEVELS'],['/shops/','SHOPS'],['/claims/','CLAIMS'],['/history/','HISTORY']];
const css=`<style id="allium-unified-nav-style">
.allium-unified-nav .nav-inner{gap:14px;flex-wrap:wrap;justify-content:space-between}
.allium-unified-nav .nav-links{display:flex;gap:clamp(8px,1.2vw,18px);flex-wrap:wrap;justify-content:center}
.allium-unified-nav .nav-links a{display:block;font-size:14px;white-space:nowrap}
.allium-unified-nav .nav-socials{display:flex;align-items:center;gap:6px;margin-left:0}
.allium-unified-nav .nav-socials .nav-donate{display:inline-flex;width:auto;min-width:0;height:34px;gap:6px;padding:0 10px;font:700 12px/1 system-ui,sans-serif;letter-spacing:.05em;color:#f6eaff;border:1px solid #9967dd;background:#352052;border-radius:7px;text-decoration:none;white-space:nowrap}
.allium-unified-nav .nav-donate:hover{background:#553382;border-color:#d1a6ff}.allium-unified-nav .nav-donate span{font-size:16px;color:#e5b9ff}
@media(max-width:1100px){.allium-unified-nav .nav-links{order:3;flex-basis:100%;margin:0;justify-content:center;padding-bottom:10px}.allium-unified-nav .nav-inner{gap:6px;padding-top:8px}.allium-unified-nav .nav-socials{margin-left:auto}}
@media(max-width:500px){.allium-unified-nav .nav-links a{font-size:12px;line-height:20px}.allium-unified-nav .nav-inner{gap:5px}.allium-unified-nav .nav-socials{padding-left:5px;gap:3px}.allium-unified-nav .nav-socials .nav-donate{padding:0 7px;height:29px;font-size:11px}}
</style>`;
export function injectNavigation(html,pathname='/'){
 const path=pathname.replace(/index\.html$/i,'').replace(/\/$/,'')||'/';
 const links=pages.map(([href,label])=>`<a href="${href}"${(href.replace(/\/$/,'')||'/')===path?' aria-current="page" class="active"':''}>${label}</a>`).join('');
 const nav=`<nav class="site-nav allium-unified-nav" aria-label="Main navigation"><div class="wrap nav-inner"><a class="brand" href="/"><img alt="" src="/assets/allium-flower.png"><span class="brand-allium">ALLIUM</span><b class="brand-season">SEASON 14</b></a><div class="nav-links">${links}</div><div class="nav-socials"><a href="https://discord.gg/eySfvMJ" target="_blank" rel="noopener" title="Discord"><img alt="Discord" src="/assets/discord-icon.png"></a><a href="https://www.instagram.com/allium.server/" target="_blank" rel="noopener" title="Instagram"><img alt="Instagram" src="/assets/instagram-icon.png"></a><a class="nav-donate" href="https://alliummc.buycraft.net/" target="_blank" rel="noopener" title="Donate"><span aria-hidden="true">♥</span> DONATE</a></div></div></nav>`;
 const old=/<nav\b[^>]*class=["'][^"']*\bsite-nav\b[^"']*["'][^>]*>[\s\S]*?<\/nav>/i;
 const claims=/<header\b[^>]*class=["'][^"']*\bclaims-header\b[^"']*["'][^>]*>[\s\S]*?<\/header>/i;
 if(old.test(html))html=html.replace(old,nav);else if(claims.test(html))html=html.replace(claims,nav);else html=html.replace(/<body\b[^>]*>/i,m=>m+nav);
 return html.includes('id="allium-unified-nav-style"')?html:html.replace(/<\/head>/i,css+'</head>');
}
