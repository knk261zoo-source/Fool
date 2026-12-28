const content = document.querySelector('#content');
const menu = document.querySelector('#menu');
const suits = {
  spades: { sign: '♠', name: 'Піки' },
  hearts: { sign: '♥', name: 'Чирви' },
  clubs: { sign: '♣', name: 'Трефи' },
  diamonds: { sign: '♦', name: 'Бубни' }
};
const ranks = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'В', 'Д', 'К', 'Т'];
const pipPositions = {
  2: ['ct', 'cb'],
  3: ['ct', 'cm', 'cb'],
  4: ['lt', 'rt', 'lb', 'rb'],
  5: ['lt', 'rt', 'lb', 'rb', 'cm'],
  6: ['lt', 'rt', 'lm', 'rm', 'lb', 'rb'],
  7: ['lt', 'rt', 'lm', 'rm', 'lb', 'rb', 'cu'],
  8: ['lt', 'rt', 'lm', 'rm', 'lb', 'rb', 'cu', 'cd'],
  9: ['lt', 'rt', 'lu', 'ru', 'ld', 'rd', 'lb', 'rb', 'cm'],
  10: ['lt', 'rt', 'lu', 'ru', 'ld', 'rd', 'lb', 'rb', 'ct', 'cb']
};
const courtSymbols = { 'В': '♞', 'Д': '♛', 'К': '♚' };
const gameModes = { throwIn: 'Підкидний', transfer: 'Перевідний' };
const throwScopes = { everyone: 'Усі', neighbors: 'Сусіди' };
const finishModes = { classic: 'Класичний', draw: 'Нічия' };
const finishHints = {
  classic: 'Якщо в останньому раунді всі позбулися карт, програє захисник.',
  draw: 'Якщо в останньому раунді всі позбулися карт, зараховується нічия.'
};
const deckSizes = [24, 36, 52];
const botCounts = [1, 2, 3, 4];
const cardPlural = new Intl.PluralRules('uk');
const roundLimit = 6;
const turnSpeeds = { normal: 45, fast: 15 };
const botAvatarColors = ['#3e527e', '#3d6957', '#835535', '#704763'];
const botDetectionChance = 0.8;
const botCheatChance = 0.3;
const discardPoses = [
  { x: -13, y: -4, angle: -23 }, { x: 9, y: 2, angle: 32 },
  { x: -4, y: 9, angle: -11 }, { x: 13, y: -6, angle: 18 },
  { x: -15, y: 3, angle: -30 }, { x: 5, y: -9, angle: 39 },
  { x: 10, y: 6, angle: -18 }
];
const profileSymbols = [
  ...Object.values(suits).map(({ sign, name }) => [sign, name]),
  ['★', 'Зірка'], ['☾', 'Місяць'], ['♛', 'Корона'], ['⚡', 'Блискавка'],
  ['😎', 'Усмішка'], ['🦊', 'Лисиця'], ['🐈', 'Кіт'], ['🎲', 'Кубик'], ['🔥', 'Вогонь']
];
const handOrders = { right: 'Козирі справа', left: 'Козирі зліва', deal: 'Без сортування', suit: 'За мастю й рангом' };
const invalidNickCharacters = /[^\p{L}\p{M}\p{Nd} ]/gu;
const defaults = { theme: 'light', font: 16, handOrder: 'right' };
const savedKeys = ['profile', 'page', 'opponents', 'game', 'records', 'settings'];

function makeDeck(size = 36) {
  return Object.keys(suits).flatMap(suit => ranks.slice(-size / 4).map((rank, index) => {
    const value = 15 - size / 4 + index;
    return { id: `${suit}-${value}`, suit, rank, value };
  }));
}

function starterOpponents() {
  return [
    ['Лис', '🦊'], ['Крук', '♠'], ['Іскра', '⚡'], ['Марта', '♦'], ['Туз', '♛'],
    ['Вуглик', '🔥'], ['Кіт', '🐈'], ['Нічка', '☾'], ['Зірка', '★'], ['Фарт', '🎲']
  ].map(([name, avatar], i) => ({ id: `bot-${i + 1}`, name, avatar, active: true }));
}

let profile = loadData('profile', null);
if (profile && !Object.hasOwn(profile, 'nick')) {
  const { name, suit, ...savedProfile } = profile;
  profile = { ...savedProfile, nick: name, symbol: suits[suit]?.sign ?? profileSymbols[0][0] };
  saveData('profile', profile);
}
let page = loadData('page', 'profile');
if (page === 'catalog') page = 'opponents';
let opponents = loadData('opponents', null);
if (loadData('catalog', null) !== null) saveData('catalog', undefined);
let game = loadData('game', null);
if (game?.cheater && !game.players[1]?.opponentId && game.players[1]?.name === 'Шулер') game.players[1].name = 'Бот 1';
if (game && game.discardedCount == null) {
  const handCount = game.players.reduce((count, player) => count + player.hand.length, 0);
  const tableCount = game.table.reduce((count, pair) => count + (pair.cover ? 2 : 1), 0);
  game.discardedCount = Math.max(0, (game.deckSize ?? 36) - game.deck.length - handCount - tableCount);
}
const selectedIds = new Set();
let records = loadData('records', []);
let settings = { ...defaults, ...loadData('settings', defaults) };
let editingProfile = false;
let editingOpponent = null;
let botTimer = 0;
let turnTimer = 0;
let cardMotion = null;
let training = null;

if (opponents === null) {
  opponents = starterOpponents();
  saveData('opponents', opponents);
}

function escapeText(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

function avatarOptions() {
  return profileSymbols.map(([symbol, label]) => `<option value="${symbol}">${symbol} ${label}</option>`).join('');
}

function heading(title, description = '') {
  return `<div class="page-head"><div><h1>${title}</h1>${description ? `<p>${description}</p>` : ''}</div></div>`;
}

function applySettings() {
  document.documentElement.dataset.theme = settings.theme;
  document.documentElement.style.fontSize = `${settings.font}px`;
}

function openPage(nextPage) {
  clearTimeout(botTimer);
  clearTimeout(turnTimer);
  stopCardMotion();
  selectedIds.clear();
  if (training?.phase === 'playing') finishTraining();
  training = null;
  editingProfile = false;
  editingOpponent = null;
  page = profile && Object.hasOwn(pages, nextPage) ? nextPage : 'profile';
  saveData('page', page);
  renderPage();
}

function renderPage() {
  document.querySelector('#headerPlayer').textContent = profile?.nick ?? '';
  menu.querySelectorAll('[data-page]').forEach(button => {
    button.disabled = !profile && button.dataset.page !== 'profile';
    if (button.dataset.page === page) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
  pages[page]();
  if (!storageAvailable) {
    content.insertAdjacentHTML('beforeend', '<p class="error log">Не вдалося скористатися сховищем браузера. Відкрий гру за локальною HTTP-адресою.</p>');
  }
}

function showProfile() {
  content.innerHTML = heading('Профіль', profile ? '' : 'Створи гравця, щоб відкрити партії та рекорди.');
  if (!profile || editingProfile) {
    content.insertAdjacentHTML('beforeend', `
      <form id="profileForm" class="panel narrow stack" novalidate>
        <div class="two">
          <label>Нік <input name="nick" placeholder="alex27" aria-describedby="nickHint nickError" required>
            <small id="nickHint">Можна використовувати літери, цифри й пробіли.</small>
            <small class="error" id="nickError" aria-live="polite"></small></label>
          <label>Символ профілю <select name="symbol">${avatarOptions()}</select></label>
        </div>
        <label>Про себе <textarea name="bio" rows="3" maxlength="120" placeholder="Коротко про себе"></textarea>
          <small id="bioLength"></small><small class="error" id="bioError" aria-live="polite"></small></label>
        <label>Колір профілю <input type="color" name="color" value="${profile?.color ?? '#285d48'}"></label>
        <div class="row"><button class="btn primary">Зберегти профіль</button>
          ${profile ? '<button type="button" class="btn" data-action="cancelProfile">Скасувати</button>' : ''}</div>
      </form>`);
    const form = document.querySelector('#profileForm');
    form.elements.nick.value = profile?.nick ?? '';
    form.elements.symbol.value = profile?.symbol ?? profileSymbols[0][0];
    form.elements.bio.value = profile?.bio ?? '';
    updateBioCount(form.elements.bio);
    return;
  }

  const matches = records.filter(record => record.profileId === profile.id && record.kind === 'match');
  const points = records.filter(record => record.profileId === profile.id).reduce((sum, record) => sum + record.score, 0);
  content.insertAdjacentHTML('beforeend', `
    <section class="panel narrow stack profile-card">
      <div class="row profile-heading"><span class="avatar" aria-hidden="true">${escapeText(profile.symbol ?? profileSymbols[0][0])}</span>
        <h2 id="profileNick"></h2></div>
      <p id="profileBio"></p>
      <div class="profile-stats"><span class="pill">Партій: ${matches.length}</span>
        <span class="pill">Перемог: ${matches.filter(record => record.result === 'Перемога').length}</span>
        <span class="pill">Очок: ${points}</span></div>
      <div class="row"><button class="btn" data-action="editProfile">Редагувати</button>
        <button class="btn danger" data-action="deleteProfile">Видалити профіль</button></div>
    </section>`);
  document.querySelector('.profile-card').style.setProperty('--accent', profile.color);
  document.querySelector('#profileNick').textContent = profile.nick;
  document.querySelector('#profileBio').textContent = profile.bio || 'Опис ще не додано.';
}

function updateBioCount(field) {
  document.querySelector('#bioLength').textContent = `${field.value.length} / 120 символів`;
}

function submitProfile(form) {
  const nick = form.elements.nick.value.trim().replace(/ +/g, ' ');
  const symbol = form.elements.symbol.value;
  const bio = form.elements.bio.value.trim();
  let nickError = '';
  let bioError = '';
  if (!nick) nickError = 'Введи нік.';
  else if (nick !== nick.replace(invalidNickCharacters, '')) nickError = 'У ніку дозволені літери, цифри й пробіли.';
  if (bio.length > 120 || /[<>]/.test(bio)) bioError = 'До 120 символів. Знаки < і > заборонені.';
  document.querySelector('#nickError').textContent = nickError;
  document.querySelector('#bioError').textContent = bioError;
  if (nickError || bioError) return;

  profile = { id: profile?.id ?? Date.now(), nick, bio, symbol, color: form.elements.color.value };
  saveData('profile', profile);
  if (game?.profileId === profile.id) {
    game.players[0].name = nick;
    saveData('game', game);
  }
  openPage('profile');
}

function playingCard(card, options = {}) {
  const suit = suits[card.suit];
  const red = card.suit === 'hearts' || card.suit === 'diamonds' ? ' red' : '';
  const pips = pipPositions[card.value];
  const court = courtSymbols[card.rank];
  let art = `<span class="ace-suit">${suit.sign}</span>`;
  if (pips) art = `<span class="card-pips">${pips.map(position => `<i class="pip-${position}">${suit.sign}</i>`).join('')}</span>`;
  if (court) art = `<span class="court"><i>${court}</i><span>${suit.sign}</span><i>${court}</i></span>`;
  const corner = `<b>${card.rank}</b><small>${suit.sign}</small>`;
  const face = `<span aria-hidden="true" class="game-face"><span class="card-index top">${corner}</span>
    ${art}<span class="card-index bottom">${corner}</span></span>`;
  const label = `${card.rank} ${suit.name}`;
  const classes = `card playing-card${red}${options.style ?? ''}`;
  if (options.review) return `<button type="button" class="${classes} review-card" data-action="reportThrow"
    data-id="${card.id}" aria-label="Перевірити карту ${label}">${face}</button>`;
  if (options.coverTarget) return `<button type="button" class="${classes} cover-target" aria-label="Відбити карту ${label}">${face}</button>`;
  if (!options.hand) return `<span class="${classes}" role="img" aria-label="${label}">${face}</span>`;
  return `<button type="button" class="${classes}" data-action="selectCard" data-id="${card.id}"
    draggable="true" aria-label="${label}" aria-pressed="${options.selected}"
    style="--angle:${options.angle}deg; --dip:${options.dip}px">${face}</button>`;
}

function showOpponents() {
  content.innerHTML = heading('Суперники');
  content.insertAdjacentHTML('beforeend', `
    <section class="panel stack">
      <div class="row filterbar">
        <label>Пошук <input id="opponentSearch" type="search" placeholder="Ім’я суперника"></label>
        <label>Статус <select id="opponentFilter"><option value="">Усі</option>
          <option value="active">Доступні</option><option value="inactive">Недоступні</option></select></label>
        <label>Сортування <select id="opponentSort"><option value="asc">А–Я</option><option value="desc">Я–А</option></select></label>
        <button type="button" class="btn primary" data-action="addOpponent">Додати суперника</button>
      </div>
      <div id="opponentEditor" hidden></div>
    </section>
    <p id="opponentSummary" class="opponent-summary muted" role="status"></p>
    <div id="opponentList" class="opponent-grid"></div>`);
  renderOpponents();
}

function matchingOpponents(search, status, sort) {
  const query = search.trim().toLocaleLowerCase('uk');
  const direction = sort === 'desc' ? -1 : 1;
  return opponents.filter(bot => bot.name.toLocaleLowerCase('uk').includes(query)
    && (!status || bot.active === (status === 'active')))
    .sort((a, b) => direction * a.name.localeCompare(b.name, 'uk'));
}

function renderOpponents() {
  const list = document.querySelector('#opponentList');
  const visible = matchingOpponents(document.querySelector('#opponentSearch').value,
    document.querySelector('#opponentFilter').value, document.querySelector('#opponentSort').value);
  document.querySelector('#opponentSummary').textContent = `Доступно ${opponents.filter(bot => bot.active).length} із ${opponents.length} · Показано ${visible.length}`;
  list.innerHTML = visible.map(bot => `
    <article class="opponent-card">
      <div class="row opponent-heading"><span class="avatar" aria-hidden="true">${escapeText(bot.avatar)}</span>
        <strong>${escapeText(bot.name)}</strong></div>
      <label class="check"><input type="checkbox" data-opponent-active="${escapeText(bot.id)}"
        aria-label="Доступний для гри · ${escapeText(bot.name)}" ${bot.active ? 'checked' : ''}> Доступний для гри</label>
      <div class="row"><button type="button" class="btn" data-action="editOpponent" data-id="${escapeText(bot.id)}"
        aria-label="Редагувати ${escapeText(bot.name)}">Редагувати</button>
      <button type="button" class="btn danger" data-action="deleteOpponent" data-id="${escapeText(bot.id)}"
        aria-label="Видалити ${escapeText(bot.name)}">Видалити</button></div>
    </article>`).join('') || '<p class="muted">Суперників не знайдено.</p>';
}

function showOpponentEditor(id = null) {
  editingOpponent = opponents.find(bot => bot.id === id) ?? null;
  if (id !== null && !editingOpponent) return;
  const editor = document.querySelector('#opponentEditor');
  editor.hidden = false;
  editor.innerHTML = `
    <form id="opponentForm" class="stack opponent-editor">
      <h2>${editingOpponent ? 'Редагування суперника' : 'Новий суперник'}</h2>
      <div class="two">
        <label>Ім’я <input name="name" maxlength="32" required></label>
        <label>Аватар <select name="avatar">${avatarOptions()}</select></label>
      </div>
      <label class="check"><input type="checkbox" name="active" ${editingOpponent?.active === false ? '' : 'checked'}> Доступний для гри</label>
      <p class="error opponent-error" role="status"></p>
      <div class="row"><button class="btn primary">Зберегти</button>
        <button type="button" class="btn" data-action="cancelOpponent">Скасувати</button></div>
    </form>`;
  const form = document.querySelector('#opponentForm');
  form.elements.name.value = editingOpponent?.name ?? '';
  form.elements.avatar.value = editingOpponent?.avatar ?? profileSymbols[0][0];
  form.elements.name.focus();
}

function closeOpponentEditor() {
  const editor = document.querySelector('#opponentEditor');
  editor.innerHTML = '';
  editor.hidden = true;
  editingOpponent = null;
}

function submitOpponent(form) {
  const name = form.elements.name.value.trim();
  const avatar = form.elements.avatar.value;
  if (!name || name.length > 32 || !profileSymbols.some(([symbol]) => symbol === avatar)) {
    form.querySelector('.opponent-error').textContent = 'Введи ім’я до 32 символів і вибери аватар.';
    return;
  }
  const bot = {
    id: editingOpponent?.id ?? `bot-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    name, avatar, active: form.elements.active.checked
  };
  if (editingOpponent) opponents = opponents.map(item => item.id === bot.id ? bot : item);
  else opponents.push(bot);
  closeOpponentEditor();
  saveOpponents();
}

function saveOpponents() {
  saveData('opponents', opponents);
  renderOpponents();
}



function showGame() {
  const count = game ? game.players.length - 1 : 2;
  const deckSize = game?.deckSize ?? 36;
  const group = (name, title, options, selected) => `
    <fieldset class="setup-group"><legend>${title}</legend><div class="setup-choices">${options.map(([value, label]) => `
      <label class="setup-choice"><input type="radio" name="${name}" value="${value}" ${value === selected ? 'checked' : ''}>
        <span>${label}</span></label>`).join('')}</div></fieldset>`;
  content.innerHTML = `
    <div class="game-toolbar">
      <div class="row game-toolbar-main">
        <h1>Партія</h1>
        <button type="submit" id="startGame" class="btn primary" form="gameForm">${game ? 'Нова партія' : 'Почати гру'}</button>
      </div>
      <details class="setup">
        <summary>Налаштування партії</summary>
        <form id="gameForm">
          <div class="setup-board">
            <div class="setup-essentials">
              ${group('opponents', 'Гравці', botCounts.map(bots => [bots, bots + 1]), count)}
              ${group('deckSize', 'Карт у колоді', deckSizes.map(size => [size, size]), supportsDeck(count, deckSize) ? deckSize : 36)}
              ${group('speed', 'Час на хід', [['normal', '45 с'], ['fast', '15 с']], game?.speed ?? 'normal')}
            </div>
            <div class="setup-rules">
              ${group('mode', 'Тип гри', Object.entries(gameModes), game?.mode ?? 'throwIn')}
              ${group('throwScope', 'Хто підкидає', Object.entries(throwScopes), game?.throwScope ?? 'everyone')}
              ${group('cheater', 'Правила ходу', [['honest', 'Чесна гра'], ['cheater', 'З шулерами']], game?.cheater === true ? 'cheater' : 'honest')}
              ${group('finishMode', 'Завершення партії', Object.entries(finishModes), game?.finishMode ?? 'classic')}
            </div>
            <p class="finish-hint">${finishHints[game?.finishMode ?? 'classic']}</p>
            <p class="setup-error" role="status"></p>
            <p class="setup-availability error" role="status"></p>
          </div>
        </form>
      </details>
    </div>
    <div id="gameView"></div>`;
  const form = document.querySelector('#gameForm');
  form.dataset.opponents = form.elements.opponents.value;
  form.dataset.deckSize = form.elements.deckSize.value;
  showOpponentAvailability(form);
  if (game?.cheater !== true && game?.throwReview) {
    const review = game.throwReview;
    finishThrowReview(review.wrong ? (review.seat === 0 ? review.catcher ?? 1 : 0) : null, false);
  }
  offerPlayerTurn();
  renderGame();
  scheduleBot();
}

function supportsDeck(count, deckSize) {
  return botCounts.includes(count) && deckSizes.includes(deckSize) && !(count === 4 && deckSize === 24);
}

function showOpponentAvailability(form) {
  const missing = Number(form.elements.opponents.value) - opponents.filter(bot => bot.active).length;
  const plural = { one: 'бота', few: 'ботів', many: 'ботів' }[cardPlural.select(missing)];
  form.querySelector('.setup-availability').textContent = missing > 0
    ? `Увімкни ще ${missing} ${plural} у розділі «Суперники», щоб почати партію.` : '';
  return missing <= 0;
}

function shuffle(items) {
  for (let i = items.length - 1; i > 0; i--) {
    const random = Math.floor(Math.random() * (i + 1));
    [items[i], items[random]] = [items[random], items[i]];
  }
  return items;
}

function startGame(count, cheater, mode, deckSize, speed = 'normal', throwScope = 'everyone', finishMode = 'classic') {
  if (!supportsDeck(count, deckSize) || !Object.hasOwn(gameModes, mode) || !Object.hasOwn(turnSpeeds, speed)
    || !Object.hasOwn(throwScopes, throwScope) || !Object.hasOwn(finishModes, finishMode)) return;
  const available = opponents.filter(bot => bot.active);
  if (available.length < count) return;
  clearTimeout(botTimer);
  clearTimeout(turnTimer);
  stopCardMotion();
  const deck = shuffle(makeDeck(deckSize));
  const players = [
    { name: profile.nick, hand: [] },
    ...shuffle(available).slice(0, count).map(bot => ({ opponentId: bot.id, name: bot.name, avatar: bot.avatar, hand: [] }))
  ];
  const dealt = [];
  // У короткій колоді роздаємо порівну й залишаємо карту для визначення козиря.
  const handSize = Math.min(roundLimit, Math.floor((deck.length - 1) / players.length));
  for (let i = 0; i < handSize; i++) {
    players.forEach((player, seat) => {
      const card = deck.shift();
      player.hand.push(card);
      dealt.push({ seat, id: card.id });
    });
  }
  const trumpCard = deck.at(-1);
  const trump = trumpCard.suit;
  let first = 0;
  let lowest = 15;
  players.forEach((player, index) => {
    player.hand.forEach(card => {
      if (card.suit === trump && card.value < lowest) {
        lowest = card.value;
        first = index;
      }
    });
  });

  game = {
    id: Date.now(), profileId: profile.id, deck, players, trump, trumpCard,
    mode, deckSize, handSize, speed, throwScope, finishMode, cheater, caughtCheating: [], discardedCount: 0, defended: 0, log: [], round: 0
  };
  logMove(`${matchMode()}. Козир — ${suits[trump].name}.`);
  setupRound(first);
  updateGame(dealt);
}

function logMove(message) {
  game.log.unshift(message);
  if (game.log.length > 60) game.log.pop();
}

function nextPlayer(index) {
  for (let step = 1; step <= game.players.length; step++) {
    const next = (index + step) % game.players.length;
    if (game.players[next].hand.length) return next;
  }
  return index;
}

function setupRound(attacker) {
  game.attacker = attacker;
  game.roundStarter = attacker;
  game.defender = nextPlayer(attacker);
  game.limit = Math.min(roundLimit, game.players[game.defender].hand.length);
  game.turn = attacker;
  game.table = [];
  game.phase = 'attack';
  game.taking = false;
  game.passes = 0;
  game.passed = [];
  game.cheatNotice = null;
  game.round++;
  logMove(`Раунд ${game.round}. ${game.players[attacker].name} атакує. ${game.players[game.defender].name} захищається.`);
}

function beats(card, attack) {
  return (card.suit === attack.suit && card.value > attack.value) ||
    (card.suit === game.trump && attack.suit !== game.trump);
}

function matchingCovers(cards, openPairs, index = 0) {
  if (index === cards.length) return [];
  const card = cards[index];
  for (const pairIndex of openPairs) {
    if (!beats(card, game.table[pairIndex].attack)) continue;
    const rest = matchingCovers(cards, openPairs.filter(i => i !== pairIndex), index + 1);
    if (rest) return [{ card, pairIndex }, ...rest];
  }
  return null;
}

function planMove(cards, transferOnly = false, targetPair = null) {
  if (!cards.length || (game.throwReview && !game.throwReview.playerTurn)) return null;
  if (targetPair !== null && (game.phase !== 'defend' || transferOnly || cards.length !== 1)) return null;
  if (game.phase === 'defend') {
    if (!transferOnly) {
      const openPairs = game.table.flatMap((pair, i) => !pair.cover && (targetPair === null || i === targetPair) ? [i] : []);
      const covers = cards.length <= openPairs.length && matchingCovers(cards, openPairs);
      if (covers) return { kind: 'cover', covers };
      if (cards.length === 1 && openPairs.length && canCheat(game.turn)) {
        return { kind: 'cover', covers: [{ card: cards[0], pairIndex: openPairs[0] }], wrong: true };
      }
      return null;
    }
    if (game.mode !== 'transfer' || game.table.some(pair => pair.cover)) return null;
    const rank = game.table[0].attack.value;
    if (!game.table.every(pair => pair.attack.value === rank) || !cards.every(card => card.value === rank)) return null;
    const defender = nextPlayer(game.defender);
    const limit = Math.min(roundLimit, game.players[defender].hand.length);
    if (defender === game.defender || game.table.length + cards.length > limit) return null;
    return { kind: 'transfer', cards, defender, limit };
  }
  if (transferOnly || game.table.length + cards.length > game.limit) return null;
  if (game.phase === 'attack' && cards.every(card => card.value === cards[0].value)) return { kind: 'attack', cards };
  if (game.phase === 'throw') {
    if (cards.every(matchesThrowRank)) return { kind: 'throw', cards };
    if (cards.length === 1 && canCheat(game.turn)) return { kind: 'throw', cards, wrong: true };
  }
  return null;
}

function matchesThrowRank(card) {
  return game.table.some(pair => pair.attack.value === card.value || pair.cover?.value === card.value);
}

function canCheat(seat) {
  return game.cheater === true && !game.caughtCheating?.includes(seat);
}

function labelCard(card) {
  return `${card.rank}${suits[card.suit].sign}`;
}

function cardWord(count) {
  return { one: 'карта', few: 'карти', many: 'карт' }[cardPlural.select(count)];
}

function playCards(move) {
  const player = game.players[game.turn];
  const cards = move.cards ?? move.covers.map(({ card }) => card);
  player.hand = player.hand.filter(card => !cards.includes(card));
  const labels = cards.map(labelCard).join(', ');
  if (move.kind === 'cover') {
    move.covers.forEach(({ card, pairIndex }) => { game.table[pairIndex].cover = card; });
    if (cards.length === 1 && (move.wrong || (game.turn !== 0 && canCheat(game.turn)))) {
      startMoveReview(cards[0], move.wrong, move.covers[0].pairIndex);
      return;
    }
    if (game.turn === 0) game.defended += cards.length;
    logMove(`${player.name} відбиває. Карти ${labels}.`);
    if (game.table.every(pair => pair.cover)) beginThrow();
    return;
  }

  game.table.push(...cards.map(card => ({ attack: card, cover: null })));
  if (move.kind === 'transfer') {
    game.attacker = game.defender;
    game.defender = move.defender;
    game.limit = move.limit;
    logMove(`${player.name} переводить на ${game.players[game.defender].name} (${labels}).`);
  } else if (move.kind === 'throw') {
    // Для підкидань ботів діє однакове вікно перевірки, незалежно від рангу карти.
    if (cards.length === 1 && (move.wrong || (game.turn !== 0 && canCheat(game.turn)))) {
      startMoveReview(cards[0], move.wrong);
      return;
    }
    logMove(`${player.name} підкидає ${labels}.`);
  } else logMove(`${player.name} кладе ${labels}.`);
  continueAfterAttack();
}

function continueAfterAttack() {
  if (game.taking) beginThrow();
  else {
    game.turn = game.defender;
    game.phase = 'defend';
  }
}

function startMoveReview(card, wrong, coverIndex) {
  const observers = game.players.slice(1).flatMap((bot, i) => {
    const seat = i + 1;
    return seat !== game.turn && (bot.hand.length || game.deck.length || seat === game.defender || seat === game.attacker) ? [seat] : [];
  });
  const roll = wrong && observers.length ? Math.random() : 1;
  const catcher = roll < botDetectionChance ? observers[Math.floor(roll / botDetectionChance * observers.length)] : null;
  game.throwReview = { seat: game.turn, cardId: card.id, wrong: Boolean(wrong), catcher, coverIndex };
  offerPlayerTurn();
}

function offerPlayerTurn() {
  const review = game?.throwReview;
  if (!review || review.seat === 0 || review.catcher !== null || review.playerTurn) return;
  if (review.coverIndex === undefined) {
    if (game.taking || game.defender !== 0) return;
  } else {
    if (game.table.length >= game.limit || game.table.some(pair => !pair.cover)) return;
    const count = game.players.length;
    const first = Array.from({ length: count }, (_, offset) => (game.attacker + offset) % count).find(canThrowFrom);
    if (first !== 0) return;
  }
  // На своєму ході гравець ще може перевірити карту або прийняти її наступною дією.
  review.playerTurn = { phase: game.phase, passes: game.passes, passed: game.passed };
  if (review.coverIndex === undefined) continueAfterAttack();
  else beginThrow();
}

function logReviewedMove(review, card) {
  const player = game.players[review.seat].name;
  logMove(review.coverIndex === undefined ? `${player} підкидає ${labelCard(card)}.`
    : `${player} відбиває картою ${labelCard(card)}.`);
}

function acceptPlayerReview() {
  const review = game.throwReview;
  if (!review?.playerTurn) return;
  const card = game.table[review.coverIndex]?.cover ?? game.table.at(-1).attack;
  game.throwReview = null;
  logReviewedMove(review, card);
}

function finishThrowReview(observer, display = true) {
  const review = game?.throwReview;
  if (!review || cardMotion) return;
  clearTimeout(botTimer);
  if (review.playerTurn && observer === null) {
    acceptPlayerReview();
    saveData('game', game);
    if (display) renderGame();
    return;
  }
  const oldDeck = game.deck.slice();
  const previousDiscarded = game.discardedCount ?? 0;
  const player = game.players[review.seat];
  const pair = game.table[review.coverIndex];
  const card = pair ? pair.cover : game.table.at(-1).attack;
  game.throwReview = null;
  if (observer !== null) {
    if (review.playerTurn) {
      const { phase, passes, passed } = review.playerTurn;
      Object.assign(game, { turn: review.seat, phase, passes, passed });
    }
    if (pair) pair.cover = null;
    else game.table.pop();
    player.hand.push(card);
    (game.caughtCheating ??= []).push(review.seat);
    game.cheatNotice = `${game.players[observer].name} викриває махлювання (${labelCard(card)}). ${player.name} більше не може махлювати.`;
    logMove(game.cheatNotice);
  } else if (pair) {
    if (review.seat === 0) game.defended++;
    logReviewedMove(review, card);
    if (game.table.every(item => item.cover)) beginThrow();
  } else {
    logReviewedMove(review, card);
    continueAfterAttack();
  }
  if (display) updateGame(drawnCards(oldDeck), previousDiscarded);
  else saveGame();
}

function reportThrow(id) {
  const review = game?.throwReview;
  if (cardMotion || !review || review.seat === 0 || review.cardId !== id || Date.now() > (review.deadline ?? Infinity)) return;
  if (review.wrong) finishThrowReview(0);
  else document.querySelector('#gameView .status').textContent = 'Цю карту зіграли за правилами.';
}

function beginThrow() {
  if (game.table.length >= game.limit) {
    settleRound();
    return;
  }
  game.phase = 'throw';
  game.passes = 0;
  game.passed = [];
  game.turn = game.attacker;
  if (!canThrowFrom(game.turn)) passThrow();
}

function canThrowFrom(seat) {
  if (seat === game.defender || !game.players[seat].hand.length) return false;
  if (game.throwScope !== 'neighbors' || seat === nextPlayer(game.defender)) return true;
  const count = game.players.length;
  for (let step = 1; step < count; step++) {
    const previous = (game.defender - step + count) % count;
    if (game.players[previous].hand.length) return previous === seat;
  }
  return false;
}

function passThrow() {
  do {
    game.passes++;
    if (game.passes >= game.players.length) {
      settleRound();
      return;
    }
    game.turn = (game.turn + 1) % game.players.length;
  } while (!canThrowFrom(game.turn));
}

function takeOrPass() {
  if (game.phase === 'defend') {
    game.taking = true;
    logMove(`${game.players[game.defender].name} бере карти.`);
    beginThrow();
  } else if (game.phase === 'throw') {
    game.passed ??= [];
    game.passed.push(game.turn);
    passThrow();
  }
}

function settleRound() {
  const defender = game.players[game.defender];
  if (game.taking) {
    defender.hand.push(...game.table.flatMap(pair => [pair.attack, pair.cover].filter(Boolean)));
  } else {
    game.discardedCount = (game.discardedCount ?? 0) + game.table.reduce((count, pair) => count + (pair.cover ? 2 : 1), 0);
    logMove('Раунд відбито. Карти зі столу йдуть у відбій.');
  }
  game.table = [];

  // Спочатку добирає нападник, далі інші за годинниковою стрілкою. Захисник добирає останнім.
  const order = [];
  const roundStarter = game.roundStarter ?? game.attacker;
  const handSize = game.handSize ?? roundLimit;
  for (let step = 0; step < game.players.length; step++) {
    const index = (roundStarter + step) % game.players.length;
    if (index !== game.defender) order.push(index);
  }
  order.push(game.defender);
  order.forEach(index => {
    const hand = game.players[index].hand;
    while (hand.length < handSize && game.deck.length) hand.push(game.deck.shift());
  });

  const remaining = game.players.filter(player => player.hand.length);
  if (!game.deck.length && remaining.length <= 1) {
    const loser = remaining[0] ?? (game.finishMode === 'classic' ? defender : null);
    game.phase = 'finished';
    game.loserSeat = loser ? game.players.indexOf(loser) : null;
    game.outcome = loser ? `${loser.name} залишається дурнем.` : 'Нічия. Усі позбулися карт.';
    const result = !loser ? 'Нічия' : loser === game.players[0] ? 'Поразка' : 'Перемога';
    logMove(game.outcome);
    addRecord('match', game.defended + (result === 'Перемога' ? 10 : 0), result, matchMode());
    return;
  }
  const next = game.taking || !defender.hand.length ? nextPlayer(game.defender) : game.defender;
  setupRound(next);
}

function saveGame(keepClock = false) {
  clearTimeout(turnTimer);
  clearTimeout(botTimer);
  if (!keepClock) game.turnDeadline = null;
  selectedIds.clear();
  saveData('game', game);
}

function updateGame(dealt = [], previousDiscarded) {
  saveGame();
  showTurn(dealt, previousDiscarded);
}

function showTurn(dealt = [], previousDiscarded = game.discardedCount ?? 0) {
  if (game.discardedCount > previousDiscarded && animateDiscard(previousDiscarded, () => showTurn(dealt))) return;
  renderGame();
  if (!animateDeal(dealt)) finishTurnDisplay();
}

function finishTurnDisplay() {
  if (game.phase === 'finished') animateLoserHat();
  else scheduleBot();
}

function scheduleBot() {
  clearTimeout(botTimer);
  clearTimeout(turnTimer);
  if (page !== 'game' || !game || game.phase === 'finished' || cardMotion) return;
  const review = game.throwReview;
  if (review) {
    const reviewTime = review.seat === 0 ? 650 : review.playerTurn ? 3000 : 850;
    if (review.deadline === undefined) {
      review.deadline = Date.now() + reviewTime;
      saveData('game', game);
    }
    botTimer = setTimeout(() => finishThrowReview(review.catcher), Math.max(0, Math.min(reviewTime, review.deadline - Date.now())));
    if (!review.playerTurn) return;
  }
  if (!game.turnDeadline) {
    game.turnDeadline = Date.now() + turnSeconds() * 1000;
    saveData('game', game);
  }
  paintTurnClock();
  const deadline = game.turnDeadline;
  turnTimer = setTimeout(() => {
    if (page === 'game' && game?.turnDeadline === deadline && !cardMotion) expireTurn();
  }, Math.max(0, deadline - Date.now()));
  if (game.turn !== 0) {
    const move = chooseBotMove();
    const delay = move?.kind === 'throw' ? 500 + Math.floor(Math.random() * 1501) : 0;
    botTimer = setTimeout(() => botMove(move), delay);
  }
}

function turnSeconds() {
  return turnSpeeds[game.speed] ?? turnSpeeds.normal;
}

function paintTurnClock() {
  if (!game.turnDeadline || game.phase === 'finished' || (game.throwReview && !game.throwReview.playerTurn) || cardMotion) return;
  const avatar = document.querySelector(`#gameView [data-seat="${game.turn}"]`);
  if (!avatar) return;
  const remaining = Math.max(0, game.turnDeadline - Date.now());
  avatar.style.setProperty('--turn-start', `${Math.min(100, remaining / (turnSeconds() * 10))}%`);
  avatar.style.setProperty('--turn-left', `${remaining}ms`);
  avatar.classList.add('has-turn');
}

function expireTurn() {
  logMove(`Час ходу вичерпано. ${game.players[game.turn].name}.`);
  if (game.turn !== 0 || game.phase === 'attack') botMove();
  else passTurn();
}

function botMove(move) {
  if (cardMotion || game.throwReview) return;
  if (move === undefined) move = chooseBotMove();
  if (move) playOnTable(move);
  else passTurn();
}

function chooseBotMove() {
  const cost = card => card.value + (card.suit === game.trump ? 20 : 0);
  const cards = game.players[game.turn].hand.slice().sort((a, b) => cost(a) - cost(b));
  if (game.phase === 'attack' && !game.deck.length && game.players.filter(player => player.hand.length).length === 2 && cards.length) {
    // Удвох наприкінці варіюємо атаки, інакше бот може знову підкидати ту саму карту після кожного взяття.
    const card = cards[Math.floor(Math.random() * cards.length)];
    const sameRank = cards.filter(item => item.value === card.value).slice(0, game.limit);
    const move = planMove(sameRank);
    if (move) return move;
  }
  if (game.phase === 'throw' && canCheat(game.turn)) {
    const wrongCard = cards.find(card => !matchesThrowRank(card));
    if (wrongCard && Math.random() < botCheatChance) {
      const move = planMove([wrongCard]);
      if (move) return move;
    }
  }
  for (const card of cards) {
    const move = planMove([card], true);
    if (move) return move;
  }
  for (const card of cards) {
    const move = planMove([card]);
    if (move && !move.wrong) return move;
  }
  if (game.phase === 'defend' && canCheat(game.turn) && Math.random() < botCheatChance) {
    const move = cards.length && planMove([cards[0]]);
    if (move?.wrong) return move;
  }
  return null;
}

function motionEnabled() {
  return typeof Element.prototype.animate === 'function' && !matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function cardBox(element) {
  const bounds = element.getBoundingClientRect();
  return { x: bounds.left + scrollX + bounds.width / 2, y: bounds.top + scrollY + bounds.height / 2,
    width: element.offsetWidth, height: element.offsetHeight };
}

function stopCardMotion() {
  if (!cardMotion) return;
  const motion = cardMotion;
  cardMotion = null;
  motion.animations.forEach(animation => animation.cancel());
  motion.layer.remove();
  document.querySelector('#gameView')?.removeAttribute('aria-busy');
}

function animateFlights(flights, after) {
  if (!flights.length) return;
  const layer = document.createElement('div');
  layer.className = 'card-flight-layer';
  layer.setAttribute('aria-hidden', 'true');
  layer.inert = true;
  document.body.append(layer);
  const motion = { layer, animations: [] };
  cardMotion = motion;
  const view = document.querySelector('#gameView');
  view.setAttribute('aria-busy', 'true');
  view.querySelectorAll('.game-actions button').forEach(button => { button.disabled = true; });

  const arrivals = flights.map(flight => {
    const { from, to } = flight;
    const card = flight.face;
    card.classList.add('flight-card');
    card.style.width = `${to.width}px`;
    card.style.height = `${to.height}px`;
    layer.append(card);
    const pose = (x, y, angle, scale) =>
      `translate(${x - to.width / 2}px, ${y - to.height / 2}px) rotate(${angle}deg) scale(${scale})`;
    const startScale = Math.min(1.4, Math.max(.25, from.width / to.width));
    const landing = pose(to.x, to.y, flight.endAngle, 1);
    const animation = card.animate([
      { transform: pose(from.x, from.y, flight.startAngle, startScale), opacity: 1 },
      { transform: pose(from.x + (to.x - from.x) * .68, from.y + (to.y - from.y) * .68 - flight.lift,
        flight.endAngle + 7, 1.05), opacity: 1, offset: .58 },
      { transform: landing, opacity: 1, offset: .84 },
      { transform: landing, opacity: 1 }
    ], { duration: flight.duration, delay: flight.delay, easing: 'cubic-bezier(.21,.68,.35,1)', fill: 'forwards' });
    motion.animations.push(animation);
    return animation.finished.then(() => {
      if (cardMotion !== motion) return;
      card.remove();
      flight.land?.();
    }, () => {});
  });

  Promise.all(arrivals).then(() => {
    if (cardMotion !== motion) return;
    stopCardMotion();
    after();
  });
}

function drawnCards(oldDeck) {
  if (oldDeck.length === game.deck.length) return [];
  const arrivals = [];
  oldDeck.forEach(card => {
    const seat = game.players.findIndex(player => player.hand.some(item => item.id === card.id));
    if (seat >= 0) arrivals.push({ seat, id: card.id });
  });
  return arrivals;
}

function discardCards(count) {
  const visible = Math.min(count, discardPoses.length);
  return Array.from({ length: visible }, (_, i) => {
    const { x, y, angle } = discardPoses[(count - visible + i) % discardPoses.length];
    return `<i class="discard-card" style="--x:${x}%; --y:${y}%; --angle:${angle}deg"></i>`;
  }).join('');
}

function animateDiscard(previousDiscarded, after) {
  if (!motionEnabled()) return false;
  const view = document.querySelector('#gameView');
  const pile = view?.querySelector('.discard-pile');
  const cards = view?.querySelectorAll('.table-zone .playing-card');
  if (!pile || !cards.length) return false;

  const target = cardBox(pile);
  const flights = [...cards].map((card, index) => {
    const from = cardBox(card);
    const face = card.cloneNode(true);
    const { x, y, angle } = discardPoses[(previousDiscarded + index) % discardPoses.length];
    const to = { ...target, x: target.x + target.width * x / 100, y: target.y + target.height * y / 100 };
    card.classList.add('arrival-hidden');
    return { from, to, face, startAngle: card.classList.contains('cover') ? 9 : -6,
      endAngle: angle, lift: 23, duration: 360, delay: index * 36,
      land: () => { pile.innerHTML = discardCards(previousDiscarded + index + 1); } };
  });
  animateFlights(flights, after);
  return true;
}

function animateDeal(dealt) {
  if (!dealt.length || !motionEnabled()) return false;
  const view = document.querySelector('#gameView');
  const stock = view.querySelector('.stock-back') ?? view.querySelector('.stock-pile .playing-card') ?? view.querySelector('.stock-pile');
  if (!stock) return false;
  const from = cardBox(stock);
  const counters = [...view.querySelectorAll('.opponent')].map((opponent, index) => ({
    count: game.players[index + 1].hand.length - dealt.filter(item => item.seat === index + 1).length,
    label: opponent.querySelector('.seat-count b'),
    backs: [...opponent.querySelectorAll('.seat-backs i')]
  }));
  function showCount(counter) {
    counter.label.textContent = counter.count;
    counter.label.nextElementSibling.textContent = cardWord(counter.count);
    counter.backs.forEach((back, index) => back.classList.toggle('arrival-hidden', index >= counter.count));
  }
  counters.forEach(counter => {
    counter.next = counter.count;
    showCount(counter);
  });

  const flights = dealt.map((item, index) => {
    const flight = { from, startAngle: stock.matches('.playing-card') ? 90 : 0,
      endAngle: 0, lift: 18, duration: 290, delay: index * 32 };
    if (item.seat === 0) {
      const target = view.querySelector(`.hand [data-id="${item.id}"]`);
      flight.to = cardBox(target);
      flight.endAngle = parseFloat(target.style.getPropertyValue('--angle'));
      flight.face = target.cloneNode(true);
      target.classList.add('arrival-hidden');
      flight.land = () => target.classList.remove('arrival-hidden');
    } else {
      const counter = counters[item.seat - 1];
      const target = counter.backs[counter.next++];
      flight.face = document.createElement('span');
      flight.face.className = 'flying-back';
      flight.to = cardBox(target);
      flight.endAngle = parseFloat(target.style.getPropertyValue('--angle'));
      flight.land = () => { counter.count++; showCount(counter); };
    }
    return flight;
  });
  animateFlights(flights, () => {
    renderGame();
    finishTurnDisplay();
  });
  return true;
}

function playOnTable(move) {
  acceptPlayerReview();
  const view = document.querySelector('#gameView');
  const human = game.turn === 0;
  const covering = move.kind === 'cover';
  const placements = move.covers ?? move.cards.map((card, i) => ({ card, pairIndex: game.table.length + i }));
  const botSource = human ? null : view.querySelectorAll('.seat-token')[game.turn - 1]?.querySelector('.seat-fan:last-child i:last-child');
  const flights = motionEnabled() ? placements.map(({ card, pairIndex }) => {
    const source = human ? view.querySelector(`.hand [data-id="${card.id}"]`) : botSource;
    return { card, pairIndex, source, from: source && cardBox(source) };
  }) : [];
  const oldDeck = game.deck.slice();
  const previousDiscarded = game.discardedCount ?? 0;
  playCards(move);
  saveGame(!human && move.kind === 'cover' && game.phase === 'defend' && !game.throwReview);
  const after = () => showTurn(drawnCards(oldDeck), previousDiscarded);
  if (!flights.length || flights.some(flight => !flight.from)) {
    after();
    return;
  }

  // Показуємо місце приземлення на поточному столі, навіть якщо ця карта вже завершила раунд.
  const zone = view.querySelector('.table-zone');
  zone.querySelector('.empty-field')?.remove();
  zone.querySelector('.transfer-target')?.remove();
  zone.classList.remove('ready');
  flights.forEach(({ card, pairIndex, source }) => {
    if (covering) zone.children[pairIndex].insertAdjacentHTML('beforeend', playingCard(card, { style: ' cover' }));
    else zone.insertAdjacentHTML('beforeend', `<div class="pair">${playingCard(card)}</div>`);
    const target = zone.children[pairIndex].lastElementChild;
    target.classList.add('arrival-hidden');
    source.classList.add('arrival-hidden');
  });
  animateFlights(flights.map(({ from, pairIndex }, index) => {
    const target = zone.children[pairIndex].lastElementChild;
    const face = target.cloneNode(true);
    face.classList.remove('arrival-hidden');
    return { from, to: cardBox(target), face, startAngle: human ? 0 : -16, endAngle: covering ? 9 : -6,
      lift: 30, duration: 410, delay: index * 55, land: () => target.classList.remove('arrival-hidden') };
  }), after);
}

function passTurn() {
  acceptPlayerReview();
  const oldDeck = game.deck.slice();
  const previousDiscarded = game.discardedCount ?? 0;
  takeOrPass();
  updateGame(drawnCards(oldDeck), previousDiscarded);
}

function gameStatus() {
  if (game.phase === 'finished') return escapeText(game.outcome);
  if (game.throwReview && !game.throwReview.playerTurn) return game.throwReview.seat === 0 ? 'Боти перевіряють зіграну карту.'
    : 'Якщо карту зіграли з порушенням правил, натисни на неї.';
  const instructions = {
    attack: 'Обери карти одного рангу й натисни на стіл.',
    defend: 'Вибери карту й натисни на карту атаки або перетягни свою карту на неї.',
    throw: 'Обери карти того ж рангу, що й карти на столі, або пропусти.'
  };
  return game.turn === 0 ? instructions[game.phase] : `Хід учасника: ${escapeText(game.players[game.turn].name)}.`;
}

function matchMode() {
  const size = game.deckSize ?? 36;
  const rules = [
    game.throwScope === 'neighbors' && throwScopes.neighbors,
    game.finishMode === 'draw' && finishModes.draw,
    game.cheater === true ? 'З шулерами' : 'Чесна гра'
  ].filter(Boolean);
  return [`${gameModes[game.mode ?? 'throwIn']}, ${size} ${cardWord(size)}`, `1×${game.players.length - 1}`, `${turnSeconds()} с`, ...rules].join(' · ');
}

function changeDeckOrPlayers(field) {
  const form = field.form;
  const notice = form.querySelector('.setup-error');
  const count = Number(form.elements.opponents.value);
  const size = Number(form.elements.deckSize.value);
  if (supportsDeck(count, size)) {
    form.dataset[field.name] = field.value;
    form.querySelectorAll('.is-rejected').forEach(choice => choice.classList.remove('is-rejected'));
    notice.textContent = '';
    showOpponentAvailability(form);
    return;
  }
  const choice = field.closest('.setup-choice');
  form.elements[field.name].value = form.dataset[field.name];
  choice.classList.remove('is-rejected');
  void choice.offsetWidth;
  choice.classList.add('is-rejected');
  notice.textContent = 'Для гри вп’ятьох обери колоду на 36 або 52 карти.';
}

function seatAvatar(index) {
  const symbol = index === 0 ? profile.symbol ?? profileSymbols[0][0]
    : game.players[index].avatar ?? Object.values(suits)[index - 1].sign;
  const color = index === 0 ? profile.color : botAvatarColors[index - 1];
  const loser = game.phase === 'finished' && (game.loserSeat ?? game.players.findIndex(player => player.hand.length)) === index;
  return `<span class="seat-avatar" data-seat="${index}" aria-hidden="true">
    <span class="avatar" style="--accent:${escapeText(color)}">${escapeText(symbol)}</span>
    ${loser ? '<span class="fool-hat"><i></i><i></i><i></i><b></b></span>' : ''}
  </span>`;
}

function animateLoserHat() {
  const hat = document.querySelector('#gameView .fool-hat');
  if (!hat || !motionEnabled()) return;
  const table = document.querySelector('#gameView .table-zone').getBoundingClientRect();
  const target = hat.getBoundingClientRect();
  const x = table.left + (table.width - target.width) / 2 - target.left;
  const y = table.top + (table.height - target.height) / 2 - target.top;
  const pose = (dx, dy, angle, scale) => `translateX(-50%) translate(${dx}px, ${dy}px) rotate(${angle}deg) scale(${scale})`;
  hat.animate([
    { transform: pose(x, y, -40, .25), opacity: 0 },
    { transform: pose(x * .42, Math.min(y, 0) - 56, 25, 1.2), opacity: 1, offset: .55 },
    { transform: pose(0, 4, -6, .95), opacity: 1, offset: .87 },
    { transform: pose(0, 0, 0, 1), opacity: 1 }
  ], { duration: 820, easing: 'ease-out' });
}

function orderedHand(cards, trump, order) {
  if (order === 'deal') return cards;
  const direction = { right: 1, left: -1 }[order] ?? 0;
  return cards.slice().sort((a, b) => direction * (Number(a.suit === trump) - Number(b.suit === trump))
    || a.suit.localeCompare(b.suit) || a.value - b.value);
}

function opponentCards(count) {
  if (!count) return '';
  const gaps = count - 1;
  const tilt = Math.min(12, 72 / count);
  const cards = Array.from({ length: count }, (_, i) => {
    const angle = gaps ? (2 * i / gaps - 1) * tilt : 0;
    return `<i style="--angle:${angle}deg"></i>`;
  }).join('');
  return `<span class="seat-fan" style="--gaps:${gaps}">${cards}</span>`;
}

function opponentSeat(player, index) {
  const active = game.turn === index && game.phase !== 'finished';
  let state = '';
  if (game.phase !== 'finished') {
    if (game.taking && game.defender === index) state = 'Бере';
    else if (active) state = { attack: 'Атакує', defend: 'Відбиває', throw: 'Підкидає' }[game.phase];
    else if (game.passed?.includes(index)) state = 'Пас';
  }
  if (!state && !game.deck.length && !player.hand.length) state = 'Вийшов';
  return `<div class="opponent${active ? ' active' : ''}">
    <div class="seat-state">${state ? `<span>${state}</span>` : ''}</div>
    <div class="seat-token" aria-hidden="true"><span class="seat-backs">${opponentCards(player.hand.length)}</span></div>
    ${seatAvatar(index)}
    <div class="seat-name"><strong>${escapeText(player.name)}</strong><span class="seat-count"><b>${player.hand.length}</b> <span>${cardWord(player.hand.length)}</span></span></div>
  </div>`;
}

function renderGame() {
  const view = document.querySelector('#gameView');
  if (!view) return;
  const logOpen = view.querySelector('.log')?.open;
  const scrollLeft = view.querySelector('.hand-viewport')?.scrollLeft ?? 0;
  if (!game) {
    view.innerHTML = `<section class="felt empty-table">
      <div class="opening-cards" aria-hidden="true">${['spades', 'hearts', 'clubs'].map(suit => playingCard({ suit, rank: 'Т', value: 14 })).join('')}</div>
      <h2>Дурень</h2><p>Обери режим, колоду й кількість ботів.</p></section>`;
    return;
  }

  const humanTurn = game.turn === 0 && game.phase !== 'finished' && (!game.throwReview || game.throwReview.playerTurn);
  const defending = humanTurn && game.phase === 'defend';
  const selected = [...selectedIds].map(id => game.players[0].hand.find(card => card.id === id));
  const move = humanTurn && planMove(selected);
  const hand = orderedHand(game.players[0].hand, game.trump, settings.handOrder);
  const transfer = defending && game.mode === 'transfer';
  const showTransfer = transfer && hand.some(card => planMove([card], true));
  const selectedTransfer = showTransfer && planMove(selected, true);
  const status = defending && move && selected.length === 1 && selectedTransfer ? 'Натисни на карту атаки, щоб відбити, або на пунктирну карту, щоб перевести.'
    : selectedTransfer ? 'Натисни на пунктирну карту, щоб перевести хід.'
    : defending && move && selected.length === 1 ? 'Натисни на карту атаки, яку хочеш відбити.'
    : move ? 'Натисни на стіл, щоб зіграти вибрані карти.'
    : humanTurn && selected.length ? 'Ці карти не можна зіграти разом. Зміни вибір.'
    : gameStatus();
  const trump = suits[game.trump];
  const discardedCount = game.discardedCount ?? 0;
  const reviewCardId = game.throwReview?.seat > 0 ? game.throwReview.cardId : null;
  const pairs = game.table.map((pair, i) => {
    const coverTarget = defending && !pair.cover;
    const ready = coverTarget && planMove(selected, false, i);
    const target = defending ? ` data-zone="${coverTarget ? 'cover' : 'covered'}" data-pair="${i}"` : '';
    const attack = playingCard(pair.attack, { review: pair.attack.id === reviewCardId, coverTarget });
    const cover = pair.cover ? playingCard(pair.cover, { style: ' cover', review: pair.cover.id === reviewCardId }) : '';
    return `<div class="pair${ready ? ' cover-ready' : ''}"${target}>${attack}${cover}</div>`;
  }).join('');
  view.innerHTML = `
    <section class="felt game-table" aria-label="Картковий стіл">
      <div class="felt-meta"><span>Раунд ${game.round}</span><span>${matchMode()}</span></div>
      <div class="opponents">${game.players.slice(1).map((player, i) => opponentSeat(player, i + 1)).join('')}</div>
      <div class="table-layout">
        <div class="stock" aria-label="Козир ${trump.name}. У колоді ${game.deck.length} ${cardWord(game.deck.length)}">
          <div class="stock-pile ${game.deck.length ? '' : 'stock-empty'}" aria-hidden="true">
            ${game.deck.length ? `${playingCard(game.trumpCard)}${game.deck.length > 1 ? '<span class="stock-back"></span>' : ''}` : `<span class="stock-suit">${trump.sign}</span>`}
          </div>
          <span class="stock-label">Козир ${trump.sign}</span><small>Колода ${game.deck.length}</small>
        </div>
        <div class="table-zone${move ? ' ready' : ''}" data-zone="table" aria-label="Карти на столі">${pairs || `<p class="empty-field"><span aria-hidden="true">${trump.sign}</span>${game.phase === 'finished' ? 'Партію завершено' : 'Місце для ходу'}</p>`}
          ${showTransfer ? `<button type="button" class="transfer-target${selectedTransfer ? ' ready' : ''}" data-action="transfer" data-zone="transfer">
            <span aria-hidden="true">↪</span>Перевести</button>` : ''}</div>
        <div class="discard" aria-label="У відбої ${discardedCount} ${cardWord(discardedCount)}">
          <div class="discard-pile" aria-hidden="true">${discardCards(discardedCount)}</div>
          <span class="discard-label">Відбій</span><small>${discardedCount} ${cardWord(discardedCount)}</small>
        </div>
      </div>
      <p class="status${humanTurn ? ' your-turn' : ''}" role="status">${status}</p>
      ${game.cheatNotice ? `<p class="cheat-notice" role="status">${escapeText(game.cheatNotice)}</p>` : ''}
      <section class="game-controls">
        <div class="hand-caption"><h2>Твоя рука <span>${hand.length}</span></h2><span class="pill hand-count">Обрано ${selected.length}</span><span class="pill">Відбито ${game.defended}</span>
          ${game.caughtCheating?.includes(0) ? '<span class="pill">Махлювання заблоковано</span>' : ''}</div>
        <div class="hand-viewport"><div class="hand${hand.length > 6 ? ' wide-hand' : ''}">${hand.map((card, i) => {
          const active = selectedIds.has(card.id);
          const cardMove = humanTurn && planMove([card]);
          const availability = (cardMove && !cardMove.wrong) || (showTransfer && planMove([card], true)) ? ' valid' : '';
          const style = `${availability}${active ? ' selected' : ''}`;
          const spread = hand.length > 1 ? 2 * i / (hand.length - 1) - 1 : 0;
          return playingCard(card, { hand: true, selected: active, style, angle: spread * 9, dip: spread ** 2 * 12 });
        }).join('') || '<small>У тебе немає карт.</small>'}</div></div>
        <div class="player-seat">${seatAvatar(0)}<strong>${escapeText(game.players[0].name)}</strong></div>
      </section>
    </section>
    <div class="game-actions row"><button class="btn primary" data-action="play" ${move ? '' : 'disabled'}>Зіграти <kbd>F</kbd></button>
      <button class="btn" data-action="pass" ${humanTurn && game.phase !== 'attack' ? '' : 'disabled'}>${game.phase === 'defend' ? 'Забрати' : 'Пропустити'} <kbd>G</kbd></button></div>
    <details class="panel log" ${logOpen ? 'open' : ''}><summary>Журнал партії</summary>
      <ol>${game.log.map(line => `<li>${escapeText(line)}</li>`).join('')}</ol></details>`;
  view.querySelector('.hand-viewport').scrollLeft = scrollLeft;
  paintTurnClock();
}

function playerAction(action, id, targetPair = null) {
  if (!game || game.turn !== 0 || game.phase === 'finished' || cardMotion || (game.throwReview && !game.throwReview.playerTurn)) return;
  if (game.turnDeadline && game.turnDeadline <= Date.now()) return expireTurn();
  const hand = game.players[0].hand;
  const clicked = id && hand.find(card => card.id === id);
  if (action === 'selectCard') {
    if (selectedIds.has(id)) selectedIds.delete(id);
    else if (clicked && (planMove([clicked]) || planMove([clicked], true))) selectedIds.add(id);
    else return;
    renderGame();
    document.querySelector(`.hand [data-id="${id}"]`)?.focus({ preventScroll: true });
    return;
  }
  if (action === 'play' || action === 'transfer') {
    const cards = id === undefined ? [...selectedIds].map(selected => hand.find(card => card.id === selected))
      : clicked ? [clicked] : [];
    const move = planMove(cards, action === 'transfer', targetPair);
    if (move) playOnTable(move);
    else if (targetPair !== null && cards.length) {
      document.querySelector('#gameView .status').textContent = cards.length > 1
        ? 'Вибери одну карту в руці, щоб відбити конкретну карту атаки.'
        : 'Цією картою не можна відбити вибрану карту атаки.';
    }
  } else if (action === 'pass' && game.phase !== 'attack') passTurn();
}

function addRecord(kind, score, result, mode) {
  const id = kind === 'match' ? `match-${game.id}` : `training-${Date.now()}`;
  if (records.some(record => record.id === id)) return;
  records.push({ id, profileId: profile.id, name: profile.nick, kind, score, result, mode, date: new Date().toISOString() });
  saveData('records', records);
}

function showTraining() {
  content.innerHTML = heading('Спіймай козир', 'Вибирай карту вказаної масті. За правильну відповідь +1, за помилку −1.');
  content.insertAdjacentHTML('beforeend', `
    <section class="panel narrow">
      <div class="row"><button class="btn primary" data-action="startTraining">Почати тренування</button>
        <p id="trainingStatus" class="muted" role="status">15 секунд. Можна натискати карти або клавіші 1, 2, 3.</p></div>
      <canvas id="canvas" width="620" height="300" aria-label="Мінігра на пошук козирної карти"></canvas>
    </section>`);
  const canvas = document.querySelector('#canvas');
  drawTraining(canvas.getContext('2d'));
}

function nextTrainingCards() {
  const choices = Object.keys(suits);
  const randomSuit = () => choices.splice(Math.floor(Math.random() * choices.length), 1)[0];
  training.cards = [randomSuit(), randomSuit(), randomSuit()];
  training.target = training.cards[Math.floor(Math.random() * training.cards.length)];
}

function drawTraining(ctx) {
  const field = ctx.createLinearGradient(0, 0, 620, 300);
  field.addColorStop(0, '#28634d');
  field.addColorStop(1, '#153a2d');
  ctx.fillStyle = field;
  ctx.fillRect(0, 0, 620, 300);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff8e7';
  ctx.font = 'bold 23px system-ui';
  if (!training || training.phase === 'finished') {
    ctx.font = '56px Georgia';
    ctx.fillStyle = '#f1d598';
    ctx.fillText('♠  ♥  ♣  ♦', 310, 117);
    ctx.fillStyle = '#fff8e7';
    ctx.font = 'bold 23px system-ui';
    ctx.fillText(training ? `Результат: ${training.score}` : 'Знайди потрібну масть', 310, 181);
    return;
  }

  ctx.fillText(`Козир — ${suits[training.target].name} ${suits[training.target].sign}`, 310, 41);
  training.cards.forEach((suit, i) => {
    ctx.save();
    ctx.translate(116 + i * 153, 80);
    ctx.fillStyle = '#fffdf1';
    ctx.fillRect(0, 0, 82, 120);
    ctx.fillStyle = suit === 'hearts' || suit === 'diamonds' ? '#aa2941' : '#20362c';
    ctx.font = '50px Georgia';
    ctx.fillText(suits[suit].sign, 41, 61);
    ctx.fillStyle = '#f1d598';
    ctx.font = '16px system-ui';
    ctx.fillText(String(i + 1), 41, 144);
    ctx.restore();
  });
  ctx.font = '17px system-ui';
  ctx.fillText(`Час: ${training.seconds} с     Очки: ${training.score}`, 310, 266);
  training.particles.forEach(particle => {
    ctx.globalAlpha = particle.life / .6;
    ctx.fillStyle = particle.color;
    ctx.beginPath();
    ctx.arc(particle.x, particle.y, 3.5, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.globalAlpha = 1;
}

function startTraining() {
  if (training?.phase === 'playing') return;
  const canvas = document.querySelector('#canvas');
  const now = performance.now();
  training = { phase: 'playing', canvas, ctx: canvas.getContext('2d'), score: 0,
    particles: [], seconds: 15, deadline: now + 15000, previous: now };
  nextTrainingCards();
  canvas.addEventListener('pointerdown', onTrainingPointer);
  document.addEventListener('keydown', onTrainingKey);
  content.querySelector('[data-action="startTraining"]').disabled = true;
  content.querySelector('#trainingStatus').textContent = 'Обирай карти на полі або клавішами 1, 2, 3.';
  training.interval = setInterval(trainingTick, 100);
  training.frame = requestAnimationFrame(trainingFrame);
}

function trainingTick() {
  const left = training.deadline - performance.now();
  training.seconds = Math.max(0, Math.ceil(left / 1000));
  if (left <= 0) finishTraining();
}

function trainingFrame(time) {
  const dt = Math.max(0, Math.min(.05, (time - training.previous) / 1000));
  training.previous = time;
  training.particles.forEach(particle => {
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vy += 180 * dt;
    particle.life -= dt;
  });
  training.particles = training.particles.filter(particle => particle.life > 0);
  drawTraining(training.ctx);
  training.frame = requestAnimationFrame(trainingFrame);
}

function chooseTrainingCard(i) {
  if (training.phase !== 'playing' || !training.cards[i]) return;
  if (performance.now() >= training.deadline) {
    finishTraining();
    return;
  }
  const hit = training.cards[i] === training.target;
  training.score = Math.max(0, training.score + (hit ? 1 : -1));
  for (let j = 0; j < 11; j++) {
    training.particles.push({ x: 157 + i * 153, y: 140, vx: (Math.random() - .5) * 220,
      vy: -40 - Math.random() * 145, life: .6, color: hit ? '#f3cf7e' : '#f6a0a5' });
  }
  nextTrainingCards();
}

function onTrainingPointer(event) {
  const bounds = event.currentTarget.getBoundingClientRect();
  const x = (event.clientX - bounds.left) * 620 / bounds.width;
  const y = (event.clientY - bounds.top) * 300 / bounds.height;
  const index = Math.floor((x - 116) / 153);
  if (y >= 80 && y <= 200 && x - (116 + index * 153) <= 82) chooseTrainingCard(index);
}

function onTrainingKey(event) {
  if (event.repeat || !['Digit1', 'Digit2', 'Digit3'].includes(event.code)) return;
  event.preventDefault();
  chooseTrainingCard(Number(event.code.slice(-1)) - 1);
}

function finishTraining() {
  training.phase = 'finished';
  clearInterval(training.interval);
  cancelAnimationFrame(training.frame);
  training.canvas.removeEventListener('pointerdown', onTrainingPointer);
  document.removeEventListener('keydown', onTrainingKey);
  addRecord('training', training.score, 'Завершено', 'Спіймай козир');
  drawTraining(training.ctx);
  content.querySelector('[data-action="startTraining"]').disabled = false;
  content.querySelector('#trainingStatus').textContent = `Збережено в рекордах. Очки: ${training.score}.`;
}

function showResults() {
  content.innerHTML = heading('Рекорди', 'Десять найкращих результатів для кожного виду гри.');
  content.insertAdjacentHTML('beforeend', `
    <section class="panel stack">
      <div class="row"><label>Вид гри <select id="recordKind"><option value="match">Партії</option><option value="training">Тренування</option></select></label></div>
      <div class="table-scroll"><table class="score-table">
        <thead><tr><th>Гравець</th><th>Режим</th><th>Результат</th><th>Дата</th><th>Очки</th></tr></thead>
        <tbody id="recordRows"></tbody></table></div>
      <small>Очки в партії: 1 за кожну відбиту карту і 10 за перемогу.</small>
    </section>`);
  renderRecords();
}

function renderRecords() {
  const kind = document.querySelector('#recordKind').value;
  const rows = document.querySelector('#recordRows');
  const top = records.filter(record => record.kind === kind).sort((a, b) => b.score - a.score || b.date.localeCompare(a.date)).slice(0, 10);
  rows.innerHTML = top.length ? '' : '<tr><td colspan="5" style="text-align:left">Результатів поки немає.</td></tr>';
  top.forEach(record => {
    const row = document.createElement('tr');
    const date = new Date(record.date).toLocaleDateString('uk-UA');
    [record.name, record.mode, record.result, date, record.score].forEach(value => {
      const cell = document.createElement('td');
      cell.textContent = value;
      row.append(cell);
    });
    rows.append(row);
  });
}

function showSettings() {
  content.innerHTML = heading('Налаштування');
  content.insertAdjacentHTML('beforeend', `
    <section class="panel narrow stack">
      <label>Тема <select id="theme"><option value="light">Світла</option><option value="dark">Темна</option></select></label>
      <label>Порядок карт у руці <select id="handOrder">${Object.entries(handOrders).map(([order, label]) =>
        `<option value="${order}">${label}</option>`).join('')}</select></label>
      <label>Розмір шрифту <input type="range" id="fontSize" min="14" max="20" value="${settings.font}">
        <output id="fontValue" for="fontSize">${settings.font} px</output></label>
    </section>
    <section class="panel narrow stack">
      <h2>Дані гри</h2><p class="muted">Скидання видалить профіль, партію й рекорди та відновить початковий список суперників.</p>
      <div><button class="btn danger" data-action="reset">Скинути прогрес</button></div>
    </section>`);
  document.querySelector('#theme').value = settings.theme;
  document.querySelector('#handOrder').value = settings.handOrder;
}

function changeSettings(key, value) {
  settings[key] = value;
  applySettings();
  saveData('settings', settings);
}

function resetProgress() {
  if (!confirm('Скинути весь прогрес гри?')) return;
  clearTimeout(botTimer);
  savedKeys.forEach(key => saveData(key, undefined));
  profile = null;
  game = null;
  records = [];
  settings = { ...defaults };
  opponents = starterOpponents();
  saveData('opponents', opponents);
  applySettings();
  openPage('profile');
}

const pages = { profile: showProfile, game: showGame, opponents: showOpponents, training: showTraining, results: showResults, settings: showSettings };

menu.addEventListener('click', event => {
  const button = event.target.closest('[data-page]');
  if (button) openPage(button.dataset.page);
});

content.addEventListener('click', event => {
  const button = event.target.closest('[data-action]');
  if (event.target.closest('.table-zone')) {
    const target = event.target.closest('[data-pair]');
    if (button?.dataset.action === 'reportThrow') {
      if (target?.dataset.zone === 'cover' && target.classList.contains('cover-ready') && !game.throwReview.wrong) {
        playerAction('play', undefined, Number(target.dataset.pair));
      } else reportThrow(button.dataset.id);
    }
    else if (button?.dataset.action === 'transfer') playerAction('transfer');
    else if (target?.dataset.zone === 'cover') playerAction('play', undefined, Number(target.dataset.pair));
    else if (!target) playerAction('play');
    return;
  }
  if (!button || !event.currentTarget.contains(button)) return;
  const { action, id } = button.dataset;
  switch (action) {
    case 'editProfile': editingProfile = true; showProfile(); break;
    case 'cancelProfile': editingProfile = false; showProfile(); break;
    case 'deleteProfile':
      if (confirm('Видалити профіль і поточну партію? Рекорди залишаться.')) {
        profile = null;
        game = null;
        saveData('profile', undefined);
        saveData('game', undefined);
        openPage('profile');
      }
      break;
    case 'addOpponent': showOpponentEditor(); break;
    case 'editOpponent': showOpponentEditor(id); break;
    case 'cancelOpponent': closeOpponentEditor(); break;
    case 'deleteOpponent': {
      const bot = opponents.find(item => item.id === id);
      if (bot && confirm(`Видалити суперника «${bot.name}»?`)) {
        opponents = opponents.filter(item => item.id !== id);
        if (editingOpponent?.id === id) closeOpponentEditor();
        saveOpponents();
      }
      break;
    }
    case 'selectCard': case 'play': case 'pass': playerAction(action, id); break;
    case 'startTraining': startTraining(); break;
    case 'reset': resetProgress(); break;
  }
});

content.addEventListener('submit', event => {
  event.preventDefault();
  const form = event.target;
  if (form.id === 'profileForm') submitProfile(form);
  if (form.id === 'opponentForm') submitOpponent(form);
  if (form.id === 'gameForm') {
    const { opponents, deckSize, cheater, mode, speed, throwScope, finishMode } = form.elements;
    const count = Number(opponents.value);
    const size = Number(deckSize.value);
    if (!supportsDeck(count, size)) return;
    const setup = form.closest('details');
    if (!showOpponentAvailability(form)) {
      setup.open = true;
      return;
    }
    if (game && game.phase !== 'finished' && !confirm('Почати нову партію замість поточної?')) return;
    startGame(count, cheater.value === 'cheater', mode.value, size, speed.value, throwScope.value, finishMode.value);
    setup.open = false;
    document.querySelector('#startGame').textContent = 'Нова партія';
  }
});

content.addEventListener('input', event => {
  const field = event.target;
  if (field.name === 'nick' && !event.isComposing) {
    const filtered = field.value.replace(invalidNickCharacters, '');
    if (field.value !== filtered) {
      const caret = field.value.slice(0, field.selectionStart).replace(invalidNickCharacters, '').length;
      field.value = filtered;
      field.setSelectionRange(caret, caret);
    }
    document.querySelector('#nickError').textContent = '';
  }
  if (field.name === 'bio') updateBioCount(field);
  if (field.id === 'opponentSearch') renderOpponents();
  if (field.id === 'fontSize') {
    changeSettings('font', Number(field.value));
    document.querySelector('#fontValue').textContent = `${field.value} px`;
  }
});

content.addEventListener('change', event => {
  const field = event.target;
  if (field.form?.id === 'gameForm' && (field.name === 'opponents' || field.name === 'deckSize')) changeDeckOrPlayers(field);
  if (field.form?.id === 'gameForm' && field.name === 'finishMode') field.form.querySelector('.finish-hint').textContent = finishHints[field.value];
  if (field.id === 'opponentFilter' || field.id === 'opponentSort') renderOpponents();
  if (field.dataset.opponentActive) {
    const bot = opponents.find(item => item.id === field.dataset.opponentActive);
    if (bot) {
      bot.active = field.checked;
      if (editingOpponent?.id === bot.id) document.querySelector('#opponentForm').elements.active.checked = bot.active;
      saveOpponents();
      document.querySelector(`[data-opponent-active="${CSS.escape(bot.id)}"]`)?.focus();
    }
  }
  if (field.id === 'recordKind') renderRecords();
  if (field.id === 'theme') changeSettings('theme', field.value);
  if (field.id === 'handOrder') changeSettings('handOrder', field.value);
});

content.addEventListener('dragstart', event => {
  const card = event.target.closest('[draggable][data-id]');
  if (!card) return;
  event.dataTransfer.setData('text/plain', card.dataset.id);
  event.dataTransfer.effectAllowed = 'move';
});

content.addEventListener('dragover', event => {
  const zone = event.target.closest('[data-zone]');
  if (!zone || zone.dataset.zone === 'covered') return;
  event.preventDefault();
  zone.classList.add('drop-mark');
});

content.addEventListener('dragleave', event => {
  const zone = event.target.closest('[data-zone]');
  if (zone && !zone.contains(event.relatedTarget)) zone.classList.remove('drop-mark');
});

content.addEventListener('drop', event => {
  const zone = event.target.closest('[data-zone]');
  if (!zone) return;
  event.preventDefault();
  zone.classList.remove('drop-mark');
  const id = event.dataTransfer.getData('text/plain');
  if (zone.dataset.zone === 'table') playerAction('play', id);
  else if (zone.dataset.zone === 'cover') playerAction('play', id, Number(zone.dataset.pair));
  else if (zone.dataset.zone === 'transfer') playerAction('transfer', id);
});

document.addEventListener('keydown', event => {
  if (page !== 'game' || event.repeat || event.ctrlKey || event.altKey || event.metaKey || event.target.closest('input, select, textarea')) return;
  const handCard = event.target.closest('.hand .card');
  if (handCard && (event.code === 'ArrowLeft' || event.code === 'ArrowRight')) {
    const cards = Array.from(handCard.parentElement.children);
    const step = event.code === 'ArrowLeft' ? -1 : 1;
    event.preventDefault();
    cards[(cards.indexOf(handCard) + step + cards.length) % cards.length].focus();
    return;
  }
  const action = { KeyF: 'play', KeyG: 'pass' }[event.code];
  if (!action) return;
  event.preventDefault();
  if (event.shiftKey && event.code === 'KeyG' && selectedIds.size && !cardMotion) {
    selectedIds.clear();
    renderGame();
    return;
  }
  if (event.shiftKey) return;
  playerAction(action);
  content.querySelector(`[data-action="${action}"]`)?.classList.add('hot');
});

document.addEventListener('keyup', event => {
  if (event.code === 'KeyF' || event.code === 'KeyG') content.querySelectorAll('.hot').forEach(button => button.classList.remove('hot'));
});

applySettings();
openPage(page);
