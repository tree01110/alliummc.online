const stockUrl = '/shops/stock.json';
const previewUrl = '/shops/preview.json';
const icons = 'https://raw.githubusercontent.com/Owen1212055/mc-assets/main/item-assets/';
const fallbackIcon = '/assets/allium-flower.png';
const search = document.querySelector('#shop-search');
const sort = document.querySelector('#shop-sort');
const stockOnly = document.querySelector('#stock-only');
const status = document.querySelector('#shop-status');
const body = document.querySelector('#shop-rows');
const number = new Intl.NumberFormat('en-US');
let listings = [];
let direction = 1;
const sortHeaders = document.querySelectorAll('[data-sort]');
let preview = false;
let available = false;

async function getListings(url) {
  const response = await fetch(url, { cache: 'no-store' });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('Stock feed unavailable');
  const data = await response.json();
  if (!Array.isArray(data.listings) || !data.listings.every(validListing)) {
    throw new Error('Invalid stock feed');
  }
  return data.listings;
}

function validListing(row) {
  return row && typeof row.itemId === 'string' && /^(minecraft:)?[a-z0-9_]+$/.test(row.itemId)
    && typeof row.item === 'string' && typeof row.shop === 'string'
    && Number.isSafeInteger(row.saleQuantity) && row.saleQuantity > 0
    && Number.isSafeInteger(row.diamonds) && row.diamonds > 0
    && (row.stock === null || (Number.isSafeInteger(row.stock) && row.stock >= 0));
}

function append(parent, tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  parent.append(node);
  return node;
}

function httpsUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

function stockAge(checkedAt) {
  const timestamp = Date.parse(checkedAt);
  if (!Number.isFinite(timestamp)) return 'Check time unavailable';
  const minutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60000));
  if (minutes < 1) return 'Checked just now';
  return minutes < 60 ? `Checked ${minutes}m ago` : `Checked ${Math.floor(minutes / 60)}h ago`;
}

function addPriceIcon(parent, itemId, label) {
  const image = append(parent, 'img', undefined, 'shop-price-icon');
  image.alt = label;
  image.title = label;
  image.loading = 'lazy';
  image.addEventListener('error', () => {
    const fallback = document.createElement('span');
    fallback.textContent = label;
    image.replaceWith(fallback);
  }, { once: true });
  image.src = icons + itemId.replace(/^minecraft:/, '').toUpperCase() + '.png';
}

function addRow(row) {
  const tr = append(body, 'tr');
  const heading = append(tr, 'th');
  heading.scope = 'row';
  const item = append(heading, 'div', undefined, 'shop-item');
  const image = append(item, 'img', undefined, 'shop-icon');
  image.alt = '';
  image.loading = 'lazy';
  image.addEventListener('error', () => { image.src = fallbackIcon; }, { once: true });
  image.src = icons + row.itemId.replace(/^minecraft:/, '').toUpperCase() + '.png';
  append(item, 'span', row.item);

  const shop = append(tr, 'td', row.shop);
  const map = httpsUrl(row.mapUrl);
  if (map) {
    const link = append(shop, 'a', 'View on map', 'shop-meta shop-map');
    link.href = map;
  }
  const owner = append(tr, 'td');
  append(owner, 'span', row.owner || '—', 'shop-owner');
  const price = append(append(tr, 'td'), 'span', undefined, 'shop-price');
  append(price, 'strong', number.format(row.diamonds));
  addPriceIcon(price, 'diamond', 'diamonds');
  append(price, 'span', '/', 'shop-price-divider');
  append(price, 'strong', number.format(row.saleQuantity));
  addPriceIcon(price, row.itemId, row.item);

  const stock = append(tr, 'td');
  append(stock, 'strong', row.stock === null ? 'Unknown' : number.format(row.stock));
  const bundles = row.stock === null ? null : Math.floor(row.stock / row.saleQuantity);
  if (bundles === 0) append(stock, 'small', row.stock === 0 ? 'Sold out' : 'Below sale qty', 'shop-meta shop-empty');
  append(stock, 'small', preview ? 'Example stock' : stockAge(row.checkedAt), 'shop-meta');
}

function render() {
  body.replaceChildren();
  const query = search.value.trim().toLocaleLowerCase();
  const visible = listings.filter(row => {
    const matches = `${row.item} ${row.shop} ${row.owner ?? ''}`.toLocaleLowerCase().includes(query);
    return matches && (!stockOnly.checked || (row.stock !== null && row.stock >= row.saleQuantity));
  });
  const key = sort.value;
  visible.sort((a, b) => {
    let difference;
    if (key === 'price') difference = a.diamonds / a.saleQuantity - b.diamonds / b.saleQuantity;
    else if (key === 'stock') {
      if ((a.stock === null) !== (b.stock === null)) return a.stock === null ? 1 : -1;
      difference = (a.stock ?? 0) - (b.stock ?? 0);
    } else {
      difference = String(a[key] ?? '').localeCompare(String(b[key] ?? ''), undefined, { numeric: true, sensitivity: 'base' });
    }
    return direction * difference || a.item.localeCompare(b.item) || a.shop.localeCompare(b.shop);
  });
  for (const button of sortHeaders) {
    const active = button.dataset.sort === key;
    const column = button.closest('th');
    if (active) column.setAttribute('aria-sort', direction === 1 ? 'ascending' : 'descending');
    else column.removeAttribute('aria-sort');
    button.querySelector('.sort-arrow').textContent = active ? (direction === 1 ? ' ↑' : ' ↓') : '';
  }
  status.dataset.preview = String(preview);
  status.textContent = available
    ? `${preview ? 'Preview · Sample listings · ' : ''}${visible.length} of ${listings.length} listings`
    : 'Shop stock is temporarily unavailable.';
  if (visible.length) {
    visible.forEach(addRow);
  } else {
    const message = append(append(body, 'tr'), 'td',
      !available ? 'Could not load shop listings.' : listings.length ? 'No listings match your filters.' : 'No shops have listed items yet.',
      'shop-message');
    message.colSpan = 5;
  }
}

async function loadStock() {
  try {
    const live = await getListings(stockUrl);
    preview = live === null;
    listings = live ?? await getListings(previewUrl) ?? [];
    available = true;
  } catch {
    preview = false;
    listings = [];
    available = false;
  }
  render();
}

search.addEventListener('input', render);
sort.addEventListener('change', () => {
  direction = sort.value === 'stock' ? -1 : 1;
  render();
});
for (const button of sortHeaders) {
  button.addEventListener('click', () => {
    const key = button.dataset.sort;
    direction = sort.value === key ? -direction : key === 'stock' ? -1 : 1;
    sort.value = key;
    render();
  });
}
stockOnly.addEventListener('change', render);
loadStock();
setInterval(loadStock, 300000);
