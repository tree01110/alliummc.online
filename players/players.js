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