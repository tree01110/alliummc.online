(() => {
  const grid = document.getElementById('rosterGrid');
  const count = document.getElementById('rosterCount');
  const empty = document.getElementById('rosterEmpty');
  const rosterUrl = 'https://raw.githubusercontent.com/tree01110/alliummc.online/main/players.json?v=' + Math.floor(Date.now() / 300000);

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  }
  function formatDate(value) {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return new Intl.DateTimeFormat(undefined, {year:'numeric',month:'short',day:'numeric'}).format(date);
  }
  function showEmpty(message) {
    count.textContent = '';
    grid.replaceChildren();
    empty.hidden = false;
    empty.textContent = message;
  }

  fetch(rosterUrl, {cache:'no-store'})
    .then(response => {
      if (!response.ok) throw new Error('Roster request failed');
      return response.json();
    })
    .then(data => {
      const players = Array.isArray(data.players) ? data.players.filter(p => p && p.name) : [];
      players.sort((a,b) => a.name.localeCompare(b.name, undefined, {sensitivity:'base'}));
      if (!players.length) {
        showEmpty('No players have been recorded yet. The roster will fill in as the tracker sees people online.');
        return;
      }
      count.textContent = players.length.toLocaleString() + (players.length === 1 ? ' PLAYER TRACKED' : ' PLAYERS TRACKED');
      empty.hidden = true;
      grid.innerHTML = players.map(player => {
        const name = String(player.name);
        const identity = player.uuid || name;
        const head = 'https://api.mcskin.me/head/' + encodeURIComponent(identity) + '?size=64';
        const firstSeen = formatDate(player.firstSeen);
        const aliases = Array.isArray(player.previousNames) ? player.previousNames.filter(Boolean) : [];
        return '<span class="roster-player" tabindex="0" aria-label="' + escapeHtml(name) + '">' +
          '<img src="' + escapeHtml(head) + '" alt="" loading="lazy" onerror="this.src=\'/assets/allium-flower.png\'">' +
          '<span class="roster-player-tooltip" role="tooltip"><b>' + escapeHtml(name) + '</b>' +
          (firstSeen ? '<small>First tracked: ' + escapeHtml(firstSeen) + '</small>' : '') +
          (player.uuid ? '<small>UUID: ' + escapeHtml(player.uuid) + '</small>' : '') +
          (aliases.length ? '<small>Also known as: ' + escapeHtml(aliases.join(', ')) + '</small>' : '') +
          '</span></span>';
      }).join('');
    })
    .catch(() => showEmpty('The player roster could not be loaded right now. Please try again later.'));
})();

(async () => {
  const section = document.getElementById('townDirectory');
  const list = document.getElementById('townList');
  if (!section || !list) return;
  try {
    const response = await fetch('/shops/stock.json', { cache: 'no-store' });
    if (!response.ok) return;
    const data = await response.json();
    if (!Array.isArray(data.towns)) return;
    for (const town of data.towns) {
      const entry = document.createElement('li');
      const name = document.createElement('strong');
      name.textContent = town.name;
      const colors = Array.isArray(town.colors) ? town.colors : [];
      if (colors.length === 1 && /^#[0-9a-f]{6}$/i.test(colors[0])) name.style.color = colors[0];
      if (colors.length === 2 && colors.every(color => /^#[0-9a-f]{6}$/i.test(color))) {
        name.style.backgroundImage = 'linear-gradient(90deg, ' + colors.join(', ') + ')';
        name.style.backgroundClip = 'text';
        name.style.color = 'transparent';
      }
      const members = document.createElement('p');
      members.textContent = town.members.map(member => member.name).join(', ');
      entry.append(name, members);
      list.append(entry);
    }
    if (list.childElementCount === 0) list.textContent = 'No towns have been created yet.';
    section.hidden = false;
  } catch {
    // Keep the existing player roster available if town data is unavailable.
  }
})();
