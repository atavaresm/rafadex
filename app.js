"use strict";
const elApp = document.getElementById("app");
// Public address of the app. The QR in assets/qr-share.svg encodes this exact
// string; regenerate it with tools/gen_share_qr.py if it ever changes.
const SHARE_URL = "https://amaix-dev.com/pokedex/";
const byId = Object.fromEntries(window.DEX.map(m => [m.id, m]));
let contextIds = [];                  // ordered ids of the active browsing context

const Favs = {
  key: "rafadex.favorites",
  list() { try { return JSON.parse(localStorage.getItem(this.key)) || []; } catch { return []; } },
  has(id) { return this.list().includes(id); },
  toggle(id) {
    const list = this.list();
    const next = list.includes(id) ? list.filter(x => x !== id) : [...list, id];
    localStorage.setItem(this.key, JSON.stringify(next));
  },
};

function el(tag, cls, html) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (html !== undefined) node.innerHTML = html;
  return node;
}
function sprite(id, kind) { return `assets/sprites/${kind}/${id}.webp`; }
function go(hash) { location.hash = hash; }

function hexToHsl(hex) {
  const num = parseInt(hex.slice(1), 16);
  const r = ((num >> 16) & 255) / 255, g = ((num >> 8) & 255) / 255, b = (num & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h, s;
  const l = (max + min) / 2;
  if (max === min) { h = s = 0; }
  else {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h /= 6;
  }
  return [h, s, l];
}

function hslToHex(h, s, l) {
  const hue2rgb = (p, q, t) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  let r, g, b;
  if (s === 0) { r = g = b = l; }
  else {
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = hue2rgb(p, q, h + 1 / 3);
    g = hue2rgb(p, q, h);
    b = hue2rgb(p, q, h - 1 / 3);
  }
  const toHex = c => Math.round(Math.min(1, Math.max(0, c)) * 255).toString(16).padStart(2, "0");
  return "#" + toHex(r) + toHex(g) + toHex(b);
}

const VIVID_OVERRIDES = {
  grass: "#4bc45e", bug: "#bac464", steel: "#9aa5c9", fairy: "#e87d95",
};
// The global formula overshoots on a few hues: yellow-green (grass, bug) reads
// as neon at the same saturation boost that looks right on orange/blue, and
// fairy's naturally light/pastel base gets crushed into a hot pink by the
// lightness clamp. Found during the full-18-type live comparison pass;
// steel and grass match the exact colors approved in the brainstorming
// mockups, bug/fairy are hand-picked in the same spirit (softer than the
// formula's output, still vivid).

function vividColor(hex, typeKey) {
  if (typeKey && VIVID_OVERRIDES[typeKey]) return VIVID_OVERRIDES[typeKey];
  const [h, s, l] = hexToHsl(hex);
  const vs = Math.min(1, s * 1.2 + 0.1);
  const vl = Math.min(0.60, Math.max(0.44, 0.5 + (l - 0.5) * 0.5));
  return hslToHex(h, vs, vl);
}

function typeIconSvg(typeKey, sizePx, color) {
  const icon = window.TYPE_ICON_SVGS[typeKey];
  return `<svg class="type-icon" width="${sizePx}" height="${sizePx}" viewBox="0 0 100 100">` +
    `<g transform="scale(${icon.scale}) translate(${icon.tx},${icon.ty})">` +
    `<path d="${icon.d}" fill="${color}"/></g></svg>`;
}

function typeBadgeHtml(typeKey, sizePx) {
  const info = window.TYPES[typeKey];
  const iconSize = Math.round(sizePx * 0.62);
  return `<span class="type-badge" style="width:${sizePx}px;height:${sizePx}px;` +
    `background:${vividColor(info.color, typeKey)}">${typeIconSvg(typeKey, iconSize, "#fff")}</span>`;
}

function pill(text) { return el("span", "pill", text); }

function currentList() { return contextIds; }

function topbar(title, backHash, tint, rightContent, tintKey) {
  const header = document.querySelector(".app-header");
  header.innerHTML = "";
  header.classList.toggle("split", !!rightContent);
  header.classList.remove("hidden");
  const back = el("button", "back-btn bounce", "");
  back.onclick = () => go(backHash);
  header.append(back);
  if (rightContent) {
    header.append(rightContent);
  } else {
    header.append(el("span", "title", title));
  }
  if (tint) document.body.style.background = vividColor(tint, tintKey);
}
function resetHeaderToBrand() {
  const header = document.querySelector(".app-header");
  header.classList.remove("split");
  header.classList.remove("hidden");
  header.innerHTML = '<span class="ball"></span><span class="name">Pokédex</span>';
}
let lastHeaderScrollY = 0;
window.addEventListener("scroll", () => {
  const header = document.querySelector(".app-header");
  const y = window.scrollY;
  if (y > lastHeaderScrollY && y > 80) header.classList.add("hidden");
  else header.classList.remove("hidden");
  lastHeaderScrollY = y;
});

// Capture + battle are hidden from the home for now; their routes (#capture,
// #collection, #battle) and saved captures stay intact. Flip to bring them back.
const CAPTURE_ENABLED = false;

function renderHome() {
  elApp.innerHTML = "";
  resetHeaderToBrand();
  document.body.style.background = "var(--brand)";
  const gameBtn = el("button", "game-btn bounce", "❓ Quem é esse Pokémon?");
  gameBtn.onclick = () => go("#game");
  elApp.append(gameBtn);
  if (CAPTURE_ENABLED) {
    const captureBtn = el("button", "game-btn bounce", "🎯 Capturar Pokémon");
    captureBtn.onclick = () => go("#capture");
    elApp.append(captureBtn);
  }
  if (CAPTURE_ENABLED && GameCaught.list().length) {
    const battleBtn = el("button", "game-btn bounce", "⚔️ Batalhar");
    battleBtn.onclick = () => go("#battle");
    elApp.append(battleBtn);
  }
  const grid = el("div", "type-grid");
  for (const [key, info] of Object.entries(window.TYPES)) {
    const iconHtml = typeIconSvg(key, 56, vividColor(info.color, key));
    const btn = el("button", "type-btn bounce", `${iconHtml}<span class="label">${info.name}</span>`);
    btn.onclick = () => go(`#type/${key}`);
    grid.append(btn);
  }
  elApp.append(grid);
  addHomeMenu();
}

// The home header's ☰ opens the grown-up tools (favorites, search, offline
// downloads, about) that used to sit as faded icons below the type grid.
const HOME_MENU = [
  { icon: "⭐", label: "Favoritos", hash: "#favorites" },
  { icon: "🔍", label: "Buscar", hash: "#search" },
  { icon: "⚙️", label: "Baixar para usar sem internet", hash: "#downloads" },
  { icon: "🖨️", label: "Para imprimir", hash: "#printables" },
  { icon: "📤", label: "Compartilhar", hash: "#share" },
  { icon: "ℹ️", label: "Sobre", hash: "#info" },
];

// PDFs generated by ~/project/alfabetizacao (tools/makePublic.py, makeMazes.py). They live outside
// assets/ on purpose: the service worker keeps every assets/ response on the device.
const PRINTABLES = [
  { icon: "📘", title: "Caderno de Atividades Pokémon", pages: 32, size: "19 MB",
    about: "Alfabeto de A a Z, nomes, contagem e labirinto", file: "caderno-de-atividades-pokemon.pdf", isNew: true },
  { icon: "🖍️", title: "Iniciais para pintar", pages: 9, size: "4 MB",
    about: "Os Pokémon iniciais, da 1ª à 9ª geração", file: "iniciais-para-pintar.pdf", isNew: true },
  { icon: "🌀", title: "Labirintos Pokémon", pages: 10, size: "3 MB",
    about: "Dez labirintos, do mais fácil ao grande desafio", file: "labirintos-pokemon.pdf", isNew: true },
];

// "Novo" tags, remembered on this device. Opening the page clears the menu's tag and
// downloading a file clears its own, so adding another isNew file announces it again.
const News = {
  key: "rafadex.seenNews",
  seen() { try { return JSON.parse(localStorage.getItem(this.key)) || []; } catch { return []; } },
  markSeen(ids) {
    try { localStorage.setItem(this.key, JSON.stringify([...new Set([...this.seen(), ...ids])])); }
    catch { /* Storage blocked (private mode): the tag just stays. */ }
  },
  inMenu() {
    const seen = this.seen();
    return PRINTABLES.some(item => item.isNew && !seen.includes(`menu:${item.file}`));
  },
  onFile(item) { return Boolean(item.isNew) && !this.seen().includes(`file:${item.file}`); },
};
const NEW_TAG = '<span class="new-tag">Novo</span>';

function addHomeMenu() {
  const header = document.querySelector(".app-header");
  header.classList.add("split");
  header.innerHTML = '<span class="brand"><span class="ball"></span><span class="name">Pokédex</span></span>';
  const menuBtn = el("button", "menu-btn bounce", "<span></span><span></span><span></span>");
  const hasNews = News.inMenu();
  menuBtn.classList.toggle("has-news", hasNews);
  menuBtn.setAttribute("aria-label", hasNews ? "Menu, tem novidade" : "Menu");
  menuBtn.setAttribute("aria-expanded", "false");
  header.append(menuBtn);

  // Lives inside #app (position: fixed), so the next route render clears it.
  const menu = el("nav", "home-menu");
  menu.hidden = true;
  for (const item of HOME_MENU) {
    const count = item.hash === "#favorites" ? Favs.list().length : 0;
    const row = el("button", "home-menu-item bounce",
      `<span class="icon">${item.icon}</span><span>${item.label}</span>` +
      (count ? `<span class="count">${count}</span>` : "") +
      (item.hash === "#printables" && hasNews ? NEW_TAG : ""));
    row.onclick = () => go(item.hash);
    menu.append(row);
  }
  elApp.append(menu);

  const setOpen = open => {
    menu.hidden = !open;
    menuBtn.setAttribute("aria-expanded", String(open));
  };
  menuBtn.onclick = () => setOpen(menu.hidden);
  // A tap outside only closes the menu: captured and swallowed so it doesn't
  // also open the type button under the finger.
  const closeOnOutside = event => {
    if (!menu.isConnected) { document.removeEventListener("click", closeOnOutside, true); return; }
    if (menu.hidden || menu.contains(event.target) || menuBtn.contains(event.target)) return;
    event.preventDefault();
    event.stopPropagation();
    setOpen(false);
  };
  document.addEventListener("click", closeOnOutside, true);
  window.addEventListener("scroll", () => setOpen(false), { once: true });
}

function monCard(id) {
  const mon = byId[id];
  const numStr = String(id).padStart(3, "0");
  const typeBadges = mon.types.map(t => typeBadgeHtml(t, 20)).join("");
  const card = el("button", "mon-card bounce shine",
    `<div class="mon-meta"><span class="pill">#${numStr} · G${mon.gen}</span>` +
    `<span class="mon-typepower">${typeBadges}<span class="pill">${mon.power}</span></span></div>` +
    `<img loading="lazy" src="${sprite(id, "thumb")}" alt=""><span class="name">${mon.name}</span>`);
  card.style.borderColor = vividColor(window.TYPES[mon.types[0]].color, mon.types[0]);
  card.querySelector("img").onerror = e => { e.target.src = ""; e.target.style.background = "#ddd"; };
  card.onclick = () => go(`#dex/${id}`);
  return card;
}

// A page of its own: the old home shelf grew unwieldy with many favorites.
function renderFavorites() {
  contextIds = Favs.list();
  elApp.innerHTML = "";
  topbar("⭐ Favoritos", "#home");
  if (!contextIds.length) {
    elApp.append(el("div", "empty-favs",
      '<span class="pokeball caught"></span>' +
      "<p>Toque na Pokébola de um Pokémon para guardar ele aqui.</p>"));
    return;
  }
  const grid = el("div", "mon-grid");
  for (const id of contextIds) grid.append(monCard(id));
  elApp.append(grid);
}

function renderSearch() {
  elApp.innerHTML = "";
  topbar("🔍 Buscar", "#home");
  const panel = renderSearchPanel();
  elApp.append(panel);
  panel.querySelector("input").focus();
}

function renderDownloads() {
  elApp.innerHTML = "";
  topbar("⚙️ Baixar", "#home");
  elApp.append(renderParentPanel());
}

function renderPrintables() {
  elApp.innerHTML = "";
  topbar("🖨️ Para imprimir", "#home");
  News.markSeen(PRINTABLES.map(item => `menu:${item.file}`));
  elApp.append(el("p", "printables-hint", "Toque para baixar o PDF. Folhas A4, deitadas."));
  for (const item of PRINTABLES) {
    const link = el("a", "printable bounce",
      `<span class="icon">${item.icon}</span>` +
      `<span class="text"><span class="title">${item.title}${News.onFile(item) ? ` ${NEW_TAG}` : ""}</span>` +
      `<span class="about">${item.about}</span>` +
      `<span class="meta">${item.pages} páginas · PDF · ${item.size}</span></span>` +
      '<span class="arrow" aria-hidden="true">⬇</span>');
    link.href = `printables/${item.file}`;
    link.download = item.file;
    link.addEventListener("click", () => {
      News.markSeen([`file:${item.file}`]);
      link.querySelector(".new-tag")?.remove();
    });
    elApp.append(link);
  }
}

function renderType(key) {
  const info = window.TYPES[key];
  contextIds = window.DEX.filter(m => m.types.includes(key)).map(m => m.id);
  elApp.innerHTML = "";
  const titleIcon = typeIconSvg(key, 22, vividColor(info.color, key));
  topbar(`${titleIcon} ${info.name}`, "#home", info.color, undefined, key);
  const grid = el("div", "mon-grid");
  for (const id of contextIds) grid.append(monCard(id));
  elApp.append(grid);
}

function renderDetail(id) {
  const mon = byId[id];
  if (!mon) return go("#home");
  if (!contextIds.length) contextIds = window.DEX.map(m => m.id);
  const tint = window.TYPES[mon.types[0]].color;
  elApp.innerHTML = "";
  const numStr = String(id).padStart(3, "0");
  const backHash = ["#favorites", "#search"].includes(lastListHash) ? lastListHash : `#type/${mon.types[0]}`;
  topbar("", backHash, tint, pill(`#${numStr} · G${mon.gen}`), mon.types[0]);
  const typeBadges = mon.types.map(t => typeBadgeHtml(t, 26)).join("");
  elApp.append(el("div", "type-power-row", `${typeBadges}<span class="pill">${mon.power}</span>`));
  const box = el("div", "detail");
  box.append(el("img", "hero", undefined));
  const hero = box.querySelector("img");
  hero.src = sprite(id, "full");
  const blankPixel = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBTAA7";
  hero.onerror = () => { hero.src = blankPixel; hero.classList.add("hero-missing"); };
  box.append(el("div", "mon-name", mon.name));
  box.append(el("div", "sound-row", ""), el("div", "", ""));
  box.children[2].id = "soundBtns";
  box.children[3].id = "favBtn";
  box.append(el("div", "", "")); box.lastChild.id = "evoStrip";
  const sounds = box.querySelector("#soundBtns") || box.children[2];
  let speaking = null;
  function setSpeaking(which) {
    speaking = which;
    nameBtn.classList.toggle("speaking", which === "name");
    readBtn.classList.toggle("speaking", which === "read");
  }
  const nameBtn = el("button", "bounce", "🔊");
  nameBtn.onclick = () => {
    if (speaking === "name") { Sound.stopSpeech(); setSpeaking(null); return; }
    setSpeaking("name");
    Sound.speak(mon.speak || mon.name, () => setSpeaking(null));
  };
  const readBtn = el("button", "bounce", "📖");
  readBtn.onclick = () => {
    if (speaking === "read") { Sound.stopSpeech(); setSpeaking(null); return; }
    setSpeaking("read");
    Sound.speak(`${mon.speak || mon.name}. ${mon.cat}. ${mon.flavor}`, () => setSpeaking(null));
  };
  if (!window.speechSynthesis) { nameBtn.hidden = true; readBtn.hidden = true; }
  sounds.append(nameBtn, readBtn);
  const favMount = box.querySelector("#favBtn") || box.children[3];
  const ball = el("button", "pokeball bounce" + (Favs.has(id) ? " caught" : ""));
  ball.onclick = () => {
    Favs.toggle(id);
    const caught = Favs.has(id);
    ball.classList.toggle("caught", caught);
    if (caught) Sound.speak(`Você capturou ${mon.speak || mon.name}!`);
  };
  favMount.append(ball);

  const evoMount = box.querySelector("#evoStrip") || box.lastChild;
  const chain = mon.evo.flat().filter(evoId => byId[evoId]);
  if (chain.length > 1) {
    const strip = el("div", "evo-strip");
    chain.forEach((evoId, i) => {
      if (i > 0) strip.append(el("span", "evo-arrow", "➡️"));
      const img = el("img", "bounce" + (evoId === id ? " current" : ""));
      img.src = sprite(evoId, "thumb");
      img.onclick = () => {
        if (evoId === id) { Sound.speak(byId[evoId].speak || byId[evoId].name); return; }
        const fromName = byId[id].speak || byId[id].name, toName = byId[evoId].speak || byId[evoId].name;
        go(`#dex/${evoId}`);
        const stageOfCurrent = mon.evo.findIndex(s => s.includes(id));
        const stageOfTarget = mon.evo.findIndex(s => s.includes(evoId));
        const phrase = stageOfTarget > stageOfCurrent ? `${fromName} evolui para ${toName}!` : toName;
        setTimeout(() => Sound.speak(phrase), 50);
      };
      strip.append(img);
    });
    evoMount.append(strip);
  }

  elApp.append(box);
  const idx = contextIds.indexOf(id);
  const goToIndex = delta => go(`#dex/${contextIds[(idx + delta + contextIds.length) % contextIds.length]}`);
  const arrows = el("div", "nav-arrows");
  const prev = el("button", "bounce", "‹"), next = el("button", "bounce", "›");
  prev.onclick = () => goToIndex(-1);
  next.onclick = () => goToIndex(1);
  arrows.append(prev, next);
  elApp.append(arrows);

  let touchStartX = 0, touchStartY = 0, touchOnEvoStrip = false;
  box.addEventListener("touchstart", e => {
    touchOnEvoStrip = !!e.target.closest(".evo-strip");
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
  }, { passive: true });
  box.addEventListener("touchend", e => {
    if (touchOnEvoStrip) return;
    const dx = e.changedTouches[0].clientX - touchStartX;
    const dy = e.changedTouches[0].clientY - touchStartY;
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy)) return;
    goToIndex(dx < 0 ? 1 : -1);
  }, { passive: true });
}

async function gameCandidates() {
  const gen1 = window.DEX.filter(m => m.gen === 1).map(m => m.id);
  const cached = await cachedFullIds();
  return [...new Set([...gen1, ...cached])];
}

function renderGame() {
  elApp.innerHTML = "";
  topbar("❓", "#home", "#ffcb05");
  const stage = el("div", "game-stage");
  elApp.append(stage);
  let revealed = false;
  let current = null;

  async function nextRound() {
    const pool = await gameCandidates();
    current = pool[Math.floor(Math.random() * pool.length)];
    revealed = false;
    stage.innerHTML = "";
    const img = el("img", "silhouette");
    img.src = sprite(current, "full");
    stage.append(img, el("div", "game-hint", "Quem é esse Pokémon?"));
    img.onclick = reveal;
    stage.onclick = reveal;
  }

  function reveal() {
    if (revealed || current === null) return;
    revealed = true;
    stage.querySelector("img").classList.remove("silhouette");
    stage.querySelector(".game-hint").textContent = byId[current].name;
    Sound.fanfare();
    setTimeout(() => Sound.speak(`É o ${byId[current].speak || byId[current].name}!`), 500);
    confettiBurst(stage);
    const next = el("button", "game-btn bounce", "➡️ Próximo");
    next.onclick = e => { e.stopPropagation(); nextRound(); };
    stage.append(next);
  }

  nextRound();
}

function renderInfo() {
  elApp.innerHTML = "";
  topbar("ℹ️ Sobre", "#home");
  const page = el("div", "info-page", `
    <h2>Por que esse app existe</h2>
    <p>Esse Pokédex nasceu de uma vontade simples: um pai encontrar mais um jeito de
    passar tempo de qualidade com o filho. O Rafael é uma criança muito esperta e
    curiosa, e vive apaixonado por Pokémon — folhear cada um deles, ouvir os sons,
    brincar de adivinhar quem é por trás da silhueta virou um dos nossos momentos
    favoritos juntos.</p>
    <p>Esse projeto é gratuito para qualquer pai, mãe ou responsável que queira fazer
    o mesmo com seus filhos. O código é todo aberto no GitHub: dá pra ver como foi
    construído, reportar um problema ou sugerir uma ideia nova.</p>
    <a class="github-link" href="https://github.com/atavaresm/rafadex"
       target="_blank" rel="noopener">Ver no GitHub →</a>
  `);
  elApp.append(page);
}

function renderShare() {
  elApp.innerHTML = "";
  topbar("📤 Compartilhar", "#home");
  elApp.append(shareBlock());
}

function shareBlock() {
  const block = el("div", "info-page share-block", `
    <h2>Compartilhar</h2>
    <p>Aponte a câmera de outro celular para o código e o Pokédex abre lá.</p>
    <img class="share-qr" src="assets/qr-share.svg" width="220" height="220"
         alt="Código QR que abre ${SHARE_URL}">
    <p class="share-url">amaix-dev.com/pokedex</p>
  `);
  const button = el("button", "share-btn bounce", "Compartilhar link");
  button.onclick = () => shareLink(button);
  block.append(button);
  return block;
}

async function shareLink(button) {
  const label = button.textContent;
  const flash = text => {
    button.textContent = text;
    setTimeout(() => { button.textContent = label; }, 2000);
  };
  try {
    if (navigator.share) {
      await navigator.share({ title: "Pokédex", url: SHARE_URL });
      return;
    }
    await navigator.clipboard.writeText(SHARE_URL);
    flash("Link copiado!");
  } catch (err) {
    // Dismissing the iOS share sheet rejects with AbortError — not a failure.
    if (err && err.name === "AbortError") return;
    flash("Use o código acima");
  }
}

function confettiBurst(parent) {
  for (let i = 0; i < 24; i++) {
    const bit = el("span", "confetti");
    bit.style.left = 50 + (Math.random() * 60 - 30) + "%";
    bit.style.background = ["#e3350d", "#ffcb05", "#6890f0", "#78c850"][i % 4];
    bit.style.animationDelay = Math.random() * .3 + "s";
    parent.append(bit);
    setTimeout(() => bit.remove(), 1800);
  }
}

const scrollPositions = {};
let previousHash = null;
let lastListHash = "#home";            // last non-detail page, for the detail back button

function renderRoute() {
  if (previousHash !== null) scrollPositions[previousHash] = window.scrollY;
  document.body.style.background = "";
  Sound.stopSpeech();
  const [route, arg] = location.hash.replace(/^#/, "").split("/");
  if (route !== "dex") lastListHash = location.hash || "#home";
  if (route === "type") renderType(arg);
  else if (route === "dex") renderDetail(Number(arg));
  else if (route === "game") renderGame();
  else if (route === "capture") renderCapture();
  else if (route === "collection") renderCollection();
  else if (route === "battle") renderBattleSelect();
  else if (route === "info") renderInfo();
  else if (route === "share") renderShare();
  else if (route === "favorites") renderFavorites();
  else if (route === "search") renderSearch();
  else if (route === "downloads") renderDownloads();
  else if (route === "printables") renderPrintables();
  else renderHome();
  window.scrollTo(0, scrollPositions[location.hash] || 0);
  lastHeaderScrollY = window.scrollY;
  previousHash = location.hash;
}
document.getElementById("footerText").textContent =
  `amaix.com · ${window.APP_VERSION} · ${window.APP_BUILD_DATE}`;

window.addEventListener("hashchange", renderRoute);
renderRoute();

document.addEventListener("pointerdown", e => {
  if (e.target.closest("button")) Sound.pop();
});

if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  navigator.serviceWorker.register("sw.js");
  navigator.storage?.persist?.();
}

async function cachedFullIds() {
  if (!("caches" in window)) return new Set();
  const runtime = await caches.open("rafadex-runtime");
  const keys = await runtime.keys();
  const ids = new Set();
  for (const req of keys) {
    const match = req.url.match(/sprites\/full\/(\d+)\.webp$/);
    if (match) ids.add(Number(match[1]));
  }
  return ids;
}

function genAssets(gen) {
  return window.DEX.filter(m => m.gen === gen).flatMap(m =>
    [sprite(m.id, "thumb"), sprite(m.id, "full")]);
}

async function cacheGen(gen, onProgress) {
  const urls = genAssets(gen);
  let done = 0, failed = 0;
  for (const url of urls) {
    try {
      const response = await fetch(url);
      if (!response.ok) failed++;
    } catch (err) { failed++; }
    onProgress(++done, urls.length);
  }
  return failed;
}

function normalizeSearch(text) {
  return text.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

let lastSearchQuery = "";              // kept so "back" from a result restores the list

function renderSearchPanel() {
  const panel = el("div", "search-panel");
  const input = el("input", "search-input");
  input.type = "text";
  input.placeholder = "Buscar por nome...";
  input.value = lastSearchQuery;
  panel.append(input);
  const results = el("div", "search-results");
  panel.append(results);

  input.oninput = () => {
    lastSearchQuery = input.value;
    const query = normalizeSearch(input.value.trim());
    results.innerHTML = "";
    if (!query) return;
    const matches = window.DEX.filter(m => normalizeSearch(m.name).includes(query)).slice(0, 20);
    for (const mon of matches) {
      const row = el("button", "search-result bounce",
        `<img src="${sprite(mon.id, "thumb")}" alt=""><span>${mon.name}</span>`);
      row.onclick = () => { contextIds = window.DEX.map(m => m.id); go(`#dex/${mon.id}`); };
      results.append(row);
    }
  };
  input.oninput();
  return panel;
}

function renderParentPanel() {
  const panel = el("div", "parent-panel");
  panel.append(el("div", "title", "Baixar para usar sem internet"));
  const gens = [...new Set(window.DEX.map(m => m.gen))];
  for (const gen of gens) {
    const row = el("button", "gen-row bounce", `Geração ${gen}`);
    row.onclick = async () => {
      row.disabled = true;
      const failed = await cacheGen(gen, (done, total) => { row.textContent = `Geração ${gen} — ${done}/${total}`; });
      if (failed === 0) {
        row.textContent = `Geração ${gen} ✓`;
      } else {
        row.textContent = `Geração ${gen} — ⚠ ${failed} falharam`;
        row.disabled = false;
      }
    };
    panel.append(row);
  }
  return panel;
}
