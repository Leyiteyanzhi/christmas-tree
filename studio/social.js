/**
 * Social 3D Tree, Viral Co-Decorating Loop, 5-Wave Spread Tracking,
 * Social Ornament Unlocks, Anti-Loss Owner Recovery, and Restrained 3D Gift Bridge.
 */

const LS_CLIENT = 'ct-client-id-v1';
const LS_TREES = 'ct-my-trees-v1';
const LS_PROG = 'ct-social-prog-v1';
const LS_SENT = 'ct-sent-notes-v1';
const LS_REF = 'ct-ref-channel-v1';

const INAPP = /Instagram|FBAN|FBAV|FB_IAB|TikTok|musical_ly|BytedanceWebview|Snapchat|MicroMessenger|Weibo|Line\//i.test(
  navigator.userAgent || ''
);
const IS_MOBILE = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent || '');

export const SHARE_UNLOCK_KEYS = [
  'emerald',
  'silver',
  'rose',
  'angel',
  'ice-star',
  'icicle',
  'horse',
  'drum',
  'cardinal',
  'wreath',
  'pinecone',
  'nutcracker',
  'gingerbread-house',
  'gift-tartan',
];

const SHARE_UNLOCK_RULE = {
  metric: 'shares',
  target: 1,
  en: `Share once to unlock all ${SHARE_UNLOCK_KEYS.length} bonus ornaments`,
};

export const SOCIAL_UNLOCKS = Object.fromEntries(
  SHARE_UNLOCK_KEYS.map(key => [key, SHARE_UNLOCK_RULE])
);

const QUICK_NOTES = [
  'Still laughing about our best moments this year. Merry Christmas!',
  'Thanks for always having my back. Wishing you the brightest 2027!',
  'Hot chocolate is on me after the holidays. Merry Christmas!',
  'Hope the new year brings everything you have been wishing for!',
];

function lsGet(k, fallback) {
  try {
    const v = JSON.parse(localStorage.getItem(k));
    return v == null ? fallback : v;
  } catch {
    return fallback;
  }
}

function lsSet(k, val) {
  try { localStorage.setItem(k, JSON.stringify(val)); } catch {}
}

export function getClientId() {
  try {
    let id = localStorage.getItem(LS_CLIENT);
    if (!id) {
      id = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      localStorage.setItem(LS_CLIENT, id);
    }
    return id;
  } catch {
    return `anon-${Math.random().toString(36).slice(2, 10)}`;
  }
}

export function getMyTrees() {
  const list = lsGet(LS_TREES, []);
  return Array.isArray(list) ? list : [];
}

export function saveMyTree(entry) {
  const list = getMyTrees().filter(t => t.id !== entry.id);
  list.unshift({ ...entry, updatedAt: Date.now() });
  lsSet(LS_TREES, list.slice(0, 12));
}

export function getOwnerTokenFor(treeId) {
  return getMyTrees().find(t => t.id === treeId)?.ownerToken || '';
}

export function getAllOwnerTokens() {
  return getMyTrees().map(t => t.ownerToken).filter(Boolean);
}

export function getSocialProgress() {
  const p = lsGet(LS_PROG, {});
  const sharedTreeBefore = getMyTrees().some(t => t?.shared);
  return {
    shares: Math.max(Number(p.shares || 0), sharedTreeBefore ? 1 : 0),
    receivedNotes: Number(p.receivedNotes || 0),
    grownTrees: Number(p.grownTrees || 0),
    hungOnFriends: Number(p.hungOnFriends || 0),
  };
}

function bumpProgress(patch) {
  const cur = getSocialProgress();
  const next = {
    shares: patch.addShare ? cur.shares + 1 : Math.max(cur.shares, Number(patch.shares || 0)),
    receivedNotes: Math.max(cur.receivedNotes, Number(patch.receivedNotes || 0)),
    grownTrees: Math.max(cur.grownTrees, Number(patch.grownTrees || 0)),
    hungOnFriends: patch.addHung ? cur.hungOnFriends + 1 : Math.max(cur.hungOnFriends, Number(patch.hungOnFriends || 0)),
  };
  lsSet(LS_PROG, next);
  return next;
}

export function isOrnamentLocked(key) {
  const rule = SOCIAL_UNLOCKS[key];
  if (!rule) return false;
  const prog = getSocialProgress();
  return (prog[rule.metric] || 0) < rule.target;
}

function getSentNotes() {
  const list = lsGet(LS_SENT, []);
  return Array.isArray(list) ? list : [];
}

function recordSentNote(note) {
  const list = getSentNotes();
  list.unshift(note);
  lsSet(LS_SENT, list.slice(0, 30));
}

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[c]);
}

function buildGiftUrl(params = {}) {
  const u = new URL('../gift/', import.meta.url);
  for (const [k, v] of Object.entries(params)) {
    if (v) u.searchParams.set(k, v);
  }
  return u.href;
}

function buildPricingUrl() {
  return new URL('../pricing/', import.meta.url).href;
}

export function createSocialController(ctx) {
  const {
    audio,
    getStudioState,   // () => { activeTree, draft, sites, itemName }
    applyRemoteTree,  // (treeData, notes) => Promise<void>
    enterSoloMode,    // () => void
    openStoryPoster,  // (storyMeta) => void
    onUnlockChange,   // () => void
    onPickOrnament,   // (key, unlockedNow) => void
    getShareUrl,      // () => string
    say,
    copyFallbackHash, // () => Promise<void>
  } = ctx;

  function recordShare({ silentHint = false } = {}) {
    const unlockedNow = getSocialProgress().shares < 1;
    bumpProgress({ addShare: true });
    onUnlockChange();
    if (unlockedNow) {
      audio.playLights();
      if (!silentHint) {
        say(`🎉 Shared! All ${SHARE_UNLOCK_KEYS.length} bonus ornaments are now unlocked!`);
      }
    }
    return unlockedNow;
  }

  const clientId = getClientId();
  const apiBase = new URLSearchParams(location.search).get('api') || '';
  const api = p => `${apiBase}${p}`;

  let state = {
    mode: 'solo', // 'solo' | 'social'
    tree: null,
    notes: [],
    isOwner: false,
    unlocked: false,
    daysLeft: 23,
    myNotesCount: 0,
    maxNotesPerFriend: 3,
    goalNotes: 10,
    points: null,
    welcomeFrom: null, // { id, name, notesCount } right after 1-tap auto-create!
    shareAllApps: false,
    pendingHangSite: null,
    pendingHangKey: 'red',
  };

  // Remember inbound referral channel for channel-adaptive Focus Share CTA
  {
    const qs = new URLSearchParams(location.search);
    const ch = qs.get('s');
    const tid = qs.get('t') || qs.get('tree');
    if (ch && tid) lsSet(LS_REF, { t: tid, s: ch });
  }

  function buildShareUrl(treeId, channel = '') {
    const u = new URL(location.href);
    u.hash = '';
    u.search = '';
    u.searchParams.set('t', treeId);
    if (channel) u.searchParams.set('s', channel);
    return u.toString();
  }

  function buildOwnerRecoveryUrl(treeId, ownerToken) {
    const u = new URL(location.href);
    u.hash = '';
    u.search = '';
    u.searchParams.set('t', treeId);
    u.searchParams.set('ot', ownerToken);
    return u.toString();
  }

  async function apiFetch(path, opts = {}) {
    const res = await fetch(api(path), {
      ...opts,
      headers: {
        'Content-Type': 'application/json',
        ...(opts.headers || {}),
      },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || `HTTP ${res.status}`);
      err.code = data.error || `http_${res.status}`;
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  // Inject floating HUD & dialogs once
  const root = document.createElement('div');
  root.id = 'social-layer';
  document.body.appendChild(root);

  const hud = document.createElement('div');
  hud.id = 'social-hud';
  hud.className = 'social-hud glass';
  hud.hidden = true;
  document.querySelector('.picture')?.appendChild(hud);

  const modal = document.createElement('dialog');
  modal.id = 'social-dialog';
  modal.className = 'social-dialog';
  root.appendChild(modal);

  modal.addEventListener('click', e => {
    if (e.target === modal) modal.close();
  });

  function openModal(html) {
    modal.innerHTML = html;
    if (!modal.open) modal.showModal();
  }

  function closeModal() {
    if (modal.open) modal.close();
  }

  async function refreshPoints() {
    const tokens = getAllOwnerTokens();
    if (!tokens.length) {
      state.points = { available: 0, earned: 0, views: 0, grown: 0, giftOpens: 0, giftUnlockCost: 30 };
      return state.points;
    }
    try {
      const res = await apiFetch('/api/points', {
        method: 'POST',
        body: JSON.stringify({ ownerTokens: tokens }),
      });
      state.points = res;
      return res;
    } catch {
      return state.points;
    }
  }

  function renderHud() {
    if (state.mode !== 'social' || !state.tree) {
      hud.hidden = true;
      return;
    }
    hud.hidden = false;
    const tr = state.tree;
    const pct = Math.min(100, Math.round((tr.notesCount / state.goalNotes) * 100));
    const title = `${tr.ownerName}’s 3D Tree`;
    const prog = tr.litUp
      ? `✨ ${tr.notesCount} notes · Lit up!`
      : `${tr.notesCount} / ${state.goalNotes} notes`;
    const countdown = state.unlocked
      ? '🎁 Notes unlocked!'
      : `${state.daysLeft}d until Dec 25`;

    if (state.isOwner) {
      hud.innerHTML = `
        <div class="social-hud-main">
          <div class="social-hud-title">
            <strong>${esc(title)}</strong>
            <span class="social-pill-tag">${esc(prog)}</span>
            <span class="social-pill-muted">${esc(countdown)}</span>
          </div>
          <div class="social-progress-track"><span style="width:${pct}%"></span></div>
        </div>
        <div class="social-hud-actions">
          <button type="button" class="social-btn primary" data-hud="share">📲 Share</button>
          <button type="button" class="social-btn" data-hud="story">Story pic</button>
          <button type="button" class="social-btn" data-hud="recovery">🔑 Owner key</button>
          <a class="social-btn gold" href="${esc(buildGiftUrl({ tree: tr.id, from: tr.ownerName }))}">✨ 3D Gift</a>
          <button type="button" class="social-btn ghost" data-hud="solo">Studio</button>
        </div>
      `;
    } else {
      const canHangMore = state.myNotesCount < state.maxNotesPerFriend;
      hud.innerHTML = `
        <div class="social-hud-main">
          <div class="social-hud-title">
            <strong>${esc(title)}</strong>
            <span class="social-pill-tag">${esc(prog)}</span>
            <span class="social-pill-muted">${esc(countdown)}</span>
          </div>
          <div class="social-progress-track"><span style="width:${pct}%"></span></div>
        </div>
        <div class="social-hud-actions">
          <button type="button" class="social-btn primary" data-hud="hang" ${canHangMore ? '' : 'disabled'}>
            ${canHangMore
              ? `🎄 Hang a 3D ornament for ${esc(tr.ownerName)}`
              : '3/3 ornaments hung'}
          </button>
          <button type="button" class="social-btn" data-hud="claim">🔑 I made this</button>
          <button type="button" class="social-btn ghost" data-hud="solo">Make mine</button>
        </div>
      `;
    }
  }

  hud.addEventListener('click', e => {
    const btn = e.target.closest('[data-hud]');
    if (!btn) return;
    const act = btn.dataset.hud;
    audio.playSoftClick();
    if (act === 'share') openShareDialog({ focus: false });
    else if (act === 'story') triggerStoryPoster();
    else if (act === 'recovery') openOwnerRecoveryDialog();
    else if (act === 'claim') openClaimOwnerDialog();
    else if (act === 'hang') openHangNoteDialog();
    else if (act === 'solo') leaveSocialMode();
  });

  function triggerStoryPoster() {
    const tr = state.tree;
    openStoryPoster(tr ? {
      ownerName: tr.ownerName,
      notesCount: tr.notesCount,
      goalNotes: state.goalNotes,
      shortCode: tr.code,
      shareUrl: buildShareUrl(tr.id, 'story'),
      unlocked: state.unlocked,
    } : null);
  }

  function leaveSocialMode() {
    state.mode = 'solo';
    state.tree = null;
    state.notes = [];
    state.isOwner = false;
    state.welcomeFrom = null;
    try {
      const u = new URL(location.href);
      u.searchParams.delete('t');
      u.searchParams.delete('tree');
      u.searchParams.delete('code');
      u.searchParams.delete('ot');
      u.searchParams.delete('s');
      window.history.replaceState(null, '', u.pathname + u.search);
    } catch {}
    renderHud();
    enterSoloMode();
  }

  async function loadTree(treeId, opts = {}) {
    const ownerToken = opts.ownerToken || getOwnerTokenFor(treeId);
    const qs = new URLSearchParams();
    qs.set('cid', clientId);
    try {
      const data = await apiFetch(`/api/trees/${encodeURIComponent(treeId)}?${qs.toString()}`, {
        headers: ownerToken ? { 'X-Owner-Token': ownerToken } : {},
      });

      state.mode = 'social';
      state.tree = data.tree;
      state.notes = data.notes || [];
      state.isOwner = Boolean(data.isOwner);
      state.unlocked = Boolean(data.unlocked);
      state.daysLeft = Number(data.daysLeft || 0);
      state.myNotesCount = Number(data.myNotesCount || 0);
      state.maxNotesPerFriend = Number(data.maxNotesPerFriend || 3);
      state.goalNotes = Number(data.goalNotes || 10);

      if (state.isOwner) {
        bumpProgress({
          receivedNotes: data.tree.notesCount,
          grownTrees: data.tree.grownTotal,
        });
        onUnlockChange();
      }

      // Clean URL (strip sensitive ownerToken so owner never accidentally shares it!)
      try {
        const u = new URL(location.href);
        u.hash = '';
        u.search = '';
        u.searchParams.set('t', treeId);
        window.history.replaceState(null, '', u.pathname + u.search);
      } catch {}

      await applyRemoteTree(data.tree, state.notes);
      renderHud();

      if (opts.openFocusShare) {
        openShareDialog({ focus: true });
      } else if (opts.openShare) {
        openShareDialog({ focus: false });
      }
      return data;
    } catch (err) {
      console.error('loadTree failed', err);
      say('Could not load that tree. Check the link and try again.');
      return null;
    }
  }

  function pickEmptyBranchSite() {
    const { sites } = getStudioState();
    const occupied = new Set([
      ...(state.tree?.items || []).map(i => i.site),
      ...state.notes.map(n => n.site),
    ]);
    const branchSites = sites
      .map((s, i) => ({ s, i }))
      .filter(({ s, i }) => s.kind === 'branch' && !occupied.has(i));
    if (branchSites.length > 0) {
      // Pick a pleasant mid-front branch site
      const front = branchSites.filter(({ s }) => s.pos.z > 0.15 && s.pos.y > 0.9 && s.pos.y < 2.8);
      const pool = front.length ? front : branchSites;
      return pool[Math.floor(Math.random() * pool.length)].i;
    }
    const anyBranch = sites.findIndex(s => s.kind === 'branch');
    return anyBranch >= 0 ? anyBranch : 0;
  }

  /* ---- 1. Create My Invite 3D Tree Modal ---- */
  function openCreateTreeDialog() {
    const saved = getMyTrees();
    const latest = saved[0];

    openModal(`
      <div class="social-modal-head">
        <h2>🎄 Publish Your 3D Invite Tree</h2>
        <button type="button" class="social-close" data-close>×</button>
      </div>
      <p class="social-sub">
        Get one share link & 9:16 Story poster. Friends orbit your 3D tree, hang ornaments with secret notes that unlock on Dec 25, and 10 notes light up a 3D Golden Aura!
      </p>
      ${latest ? `
        <div class="social-existing-banner">
          <span>You already have ${esc(latest.ownerName)}’s tree (code ${esc(latest.code)})</span>
          <button type="button" class="social-btn small primary" data-open-mine="${esc(latest.id)}">Open mine</button>
        </div>
      ` : ''}
      <form id="create-tree-form" class="social-form">
        <label>
          <span>Your name or nickname</span>
          <input type="text" name="ownerName" maxlength="20" required placeholder="e.g. Maya">
        </label>
        <label>
          <span>Recovery PIN (optional, 4–16 chars — protects your owner access on any device)</span>
          <input type="text" name="recoveryPin" maxlength="16" placeholder="e.g. 1225 or a secret word">
        </label>
        <label class="social-check">
          <input type="checkbox" name="isPublic" checked>
          <span>List my tree in Top Trees so visitors can hang ornaments too (notes stay private)</span>
        </label>
        <p class="social-error" id="create-tree-err" hidden></p>
        <div class="social-modal-foot">
          <button type="button" class="social-btn ghost" data-hash-share>Copy static snapshot link</button>
          <button type="submit" class="social-btn primary big">✨ Create my 3D tree link</button>
        </div>
      </form>
    `);

    modal.querySelector('[data-close]').onclick = closeModal;
    modal.querySelector('[data-open-mine]')?.addEventListener('click', e => {
      const tid = e.currentTarget.dataset.openMine;
      closeModal();
      loadTree(tid, { openShare: false });
    });
    modal.querySelector('[data-hash-share]').onclick = async () => {
      closeModal();
      await copyFallbackHash();
      recordShare();
    };
    modal.querySelector('#create-tree-form').onsubmit = async e => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      const ownerName = String(fd.get('ownerName') || '').trim();
      const recoveryPin = String(fd.get('recoveryPin') || '').trim();
      const isPublic = fd.get('isPublic') === 'on';
      const errEl = modal.querySelector('#create-tree-err');
      const submitBtn = modal.querySelector('button[type="submit"]');
      submitBtn.disabled = true;
      errEl.hidden = true;

      try {
        const { activeTree, draft } = getStudioState();
        const res = await apiFetch('/api/trees', {
          method: 'POST',
          body: JSON.stringify({
            ownerName,
            recoveryPin,
            isPublic,
            treeKey: activeTree,
            backdrop: draft.backdrop,
            light: draft.light,
            items: draft.items,
            clientId,
          }),
        });
        saveMyTree({
          id: res.tree.id,
          code: res.tree.code,
          ownerName: res.tree.ownerName,
          ownerToken: res.tree.ownerToken,
          createdAt: res.tree.createdAt,
          shared: false,
        });
        audio.playLights();
        closeModal();
        await loadTree(res.tree.id, { ownerToken: res.tree.ownerToken, openFocusShare: true });
      } catch (err) {
        submitBtn.disabled = false;
        errEl.hidden = false;
        errEl.textContent = err.code === 'invalid_pin'
          ? 'Recovery PIN must be 4–16 characters.'
          : 'Could not publish online right now. You can use "Copy static snapshot link" instead.';
      }
    };
  }

  /* ---- 2. Focus Share Screen + 5-Wave Spread + Restrained 3D Gift Bridge ---- */
  async function openShareDialog({ focus = false } = {}) {
    const tr = state.tree;
    if (!tr) return openCreateTreeDialog();
    const myEntry = getMyTrees().find(x => x.id === tr.id);
    const hasSharedBefore = Boolean(myEntry?.shared);
    const shareUrl = buildShareUrl(tr.id);
    const ref = lsGet(LS_REF, null);
    const cameFromSms = ref && state.welcomeFrom && ref.t === state.welcomeFrom.id && ref.s === 'sms' && IS_MOBILE;
    const primaryAction = cameFromSms ? 'sms' : (navigator.share ? 'native' : 'copy');
    const primaryLabel = {
      sms: '💬 Send it in Messages',
      native: '📲 Send my 3D tree to friends',
      copy: '🔗 Copy my 3D tree link',
    }[primaryAction];

    // Dynamic contextual headline (mirrors high-converting viral psychology)
    let heroTitle = '';
    let heroDesc = '';
    if (state.welcomeFrom && focus) {
      heroTitle = `🎉 Your own 3D tree is ready, ${tr.ownerName}!`;
      heroDesc = `${state.welcomeFrom.name} will read your note on Dec 25. Your tree stays empty until you send your link${state.welcomeFrom.notesCount >= 3 ? ` — ${state.welcomeFrom.name} already got ${state.welcomeFrom.notesCount} notes!` : '!'}`;
    } else if (state.unlocked && tr.notesCount > 0) {
      heroTitle = `🎁 Your ${tr.notesCount} notes are open!`;
      heroDesc = 'Tap any glowing 3D ornament to read your notes, then share your Christmas Day Story poster!';
    } else if (tr.notesCount === 0 && !hasSharedBefore) {
      heroTitle = '🤫 Your 3D tree is still a secret';
      heroDesc = 'Nobody has your link yet. Send it now — 10 notes light up a 3D Golden Aura!';
    } else if (tr.notesCount === 0 && hasSharedBefore) {
      heroTitle = 'No notes yet? Links get buried in busy chats';
      heroDesc = 'DM it straight to 3 close friends, or post your 9:16 Story pic with your short code!';
    } else {
      heroTitle = `🎄 ${tr.notesCount} / ${state.goalNotes} notes collected`;
      heroDesc = tr.litUp
        ? '✨ Your 3D Golden Aura is lit! Keep sharing to earn Star Points for a free 3D Snowglobe Gift.'
        : `${state.goalNotes - tr.notesCount} more notes to light up your 3D Golden Aura — every visitor also earns +1 Star Point!`;
    }

    const wavesHtml = tr.grownTotal > 0
      ? `<p class="social-wave-line">Your tree is spreading: ${tr.waves
          .map((v, i) => (v ? `${['1st', '2nd', '3rd', '4th', '5th'][i]} wave ${v}` : ''))
          .filter(Boolean)
          .join(' · ')}</p>`
      : '';

    // Restrained monetization card: ONLY show to returning owners (already shared) or right after leaving a friend's note!
    const showGiftBridge = hasSharedBefore || Boolean(state.welcomeFrom);
    const giftTo = state.welcomeFrom?.name || '';
    const giftHref = buildGiftUrl({
      tree: tr.id,
      to: giftTo,
      from: tr.ownerName,
      src: state.welcomeFrom ? 'after_note' : 'owner_return',
    });

    openModal(`
      <div class="social-modal-head">
        <h2>${esc(heroTitle)}</h2>
        <button type="button" class="social-close" data-close>×</button>
      </div>
      <p class="social-sub">${esc(heroDesc)}</p>

      ${INAPP ? `
        <div class="social-inapp-warn">
          ⚠️ In an in-app browser (Instagram/TikTok)? Tap ••• to Open in Browser, or press &amp; hold the link below to copy.
        </div>
      ` : ''}

      <button type="button" class="social-btn primary huge" data-sh="${primaryAction}">${primaryLabel}</button>

      <div class="social-share-grid">
        ${primaryAction !== 'copy' ? '<button type="button" class="social-btn" data-sh="copy">🔗 Copy link</button>' : ''}
        <button type="button" class="social-btn gold" data-sh="story">🖼 9:16 Story pic</button>
        <button type="button" class="social-btn" data-sh="code">🏷 Code ${tr.code}</button>
        ${primaryAction !== 'sms' ? '<button type="button" class="social-btn" data-sh="sms">💬 Messages</button>' : ''}
      </div>

      <div class="social-more-apps" ${state.shareAllApps ? '' : 'hidden'}>
        <button type="button" class="social-chip" data-sh="wa">WhatsApp</button>
        <button type="button" class="social-chip" data-sh="tg">Telegram</button>
        <button type="button" class="social-chip" data-sh="x">X</button>
        <button type="button" class="social-chip" data-sh="fb">Facebook</button>
        <button type="button" class="social-chip" data-sh="th">Threads</button>
      </div>
      ${state.shareAllApps ? '' : '<button type="button" class="social-link-btn" data-more-apps>More apps: WhatsApp, Telegram, X, Facebook, Threads ▾</button>'}

      <div class="social-copy-box">
        <input type="text" readonly value="${esc(shareUrl)}" id="social-share-url">
      </div>
      <p class="social-flash" id="social-share-flash" hidden></p>

      ${!focus ? `
        <div class="social-reach">
          <div><b>${tr.views}</b><span>Opened</span></div>
          <div><b>${tr.notesCount}</b><span>Notes</span></div>
          <div><b>${tr.grownTotal}</b><span>Trees grown</span></div>
          <div><b id="social-pts-num">…</b><span>⭐ Star Points</span></div>
        </div>
        ${wavesHtml}
      ` : '<button type="button" class="social-link-btn" data-full-panel>View spread stats &amp; my tree →</button>'}

      ${showGiftBridge ? `
        <div class="social-gift-card">
          <div>
            <strong>${giftTo
              ? `🔮 Send ${esc(giftTo)} a 3D Crystal Snowglobe Gift?`
              : '🔮 Turn Your 3D Tree Into a Crystal Snowglobe Gift'}</strong>
            <p>Free 3D preview. Unlock 1080p orbit video &amp; dedicated gift page with 30 Star Points (earned by sharing) or a one-time pass.</p>
          </div>
          <a class="social-btn gold small" href="${esc(giftHref)}">Create →</a>
        </div>
      ` : ''}
    `);

    modal.querySelector('[data-close]').onclick = closeModal;
    modal.querySelector('#social-share-url')?.addEventListener('click', e => e.target.select());
    modal.querySelector('[data-more-apps]')?.addEventListener('click', () => {
      state.shareAllApps = true;
      openShareDialog({ focus });
    });
    modal.querySelector('[data-full-panel]')?.addEventListener('click', () => {
      state.welcomeFrom = null;
      openShareDialog({ focus: false });
    });

    const flash = msg => {
      const el = modal.querySelector('#social-share-flash');
      if (el) { el.textContent = msg; el.hidden = false; }
    };

    const markShared = () => {
      if (myEntry && !myEntry.shared) {
        saveMyTree({ ...myEntry, shared: true });
      }
      return recordShare();
    };

    const unlockSuffix = unlockedNow => unlockedNow
      ? ` 🎉 All ${SHARE_UNLOCK_KEYS.length} bonus ornaments unlocked!`
      : '';

    const shareText = `Deco my tree in 3D! Hang an ornament with a note — it opens on Dec 25 🎄 (Code: ${tr.code})`;

    modal.querySelectorAll('[data-sh]').forEach(btn => {
      btn.onclick = async () => {
        const kind = btn.dataset.sh;
        const url = buildShareUrl(tr.id, kind);
        if (kind === 'story') {
          markShared();
          closeModal();
          triggerStoryPoster();
          return;
        }
        if (kind === 'code') {
          const unlockedNow = markShared();
          const text = `Go to ${location.host} and enter code ${tr.code} to decorate my 3D tree 🎄`;
          try { await navigator.clipboard.writeText(text); flash(`✅ Code ${tr.code} copied!${unlockSuffix(unlockedNow)}`); }
          catch { flash(`Code: ${tr.code}${unlockSuffix(unlockedNow)}`); }
          return;
        }
        if (kind === 'copy') {
          const unlockedNow = markShared();
          try {
            await navigator.clipboard.writeText(url);
            flash(`✅ Link copied! Paste it in your chat or story.${unlockSuffix(unlockedNow)}`);
          } catch {
            const inp = modal.querySelector('#social-share-url');
            inp?.focus(); inp?.select();
            flash(`Press and hold the link above to copy.${unlockSuffix(unlockedNow)}`);
          }
          return;
        }
        if (kind === 'native' && navigator.share) {
          try {
            await navigator.share({ title: 'Deco my 3D tree', text: shareText, url });
            const unlockedNow = markShared();
            if (unlockedNow) flash(`✅ Shared!${unlockSuffix(true)}`);
            return;
          } catch (e) {
            if (e?.name === 'AbortError') return;
          }
          const unlockedNow = markShared();
          try { await navigator.clipboard.writeText(url); flash(`✅ Link copied!${unlockSuffix(unlockedNow)}`); } catch {}
          return;
        }
        const unlockedNow = markShared();
        const enc = encodeURIComponent;
        const targets = {
          sms: `sms:?&body=${enc(`${shareText} ${url}`)}`,
          wa: `https://wa.me/?text=${enc(`${shareText} ${url}`)}`,
          tg: `https://t.me/share/url?url=${enc(url)}&text=${enc(shareText)}`,
          x: `https://twitter.com/intent/tweet?text=${enc(shareText)}&url=${enc(url)}`,
          fb: `https://www.facebook.com/sharer/sharer.php?u=${enc(url)}`,
          th: `https://www.threads.net/intent/post?text=${enc(`${shareText} ${url}`)}`,
        };
        if (targets[kind]) {
          window.open(targets[kind], '_blank', 'noopener');
          if (unlockedNow) flash(`✅ Shared!${unlockSuffix(true)}`);
        }
      };
    });

    if (!focus) {
      const pts = await refreshPoints();
      const el = modal.querySelector('#social-pts-num');
      if (el && pts) el.textContent = String(pts.available ?? 0);
    }
  }

  /* ---- 3. Friend Hang 3D Ornament & Secret Note Modal (Default-checked Viral Checkbox!) ---- */
  function openHangNoteDialog(preselectedKey = null, preselectedSite = null) {
    const tr = state.tree;
    if (!tr) return;
    const { itemName } = getStudioState();
    const baseHangKeys = [
      'red', 'gold', 'blue',
      'bow', 'cane', 'flake', 'cookie', 'bell', 'orange', 'heart',
    ];
    const usableKeys = [
      ...baseHangKeys,
      ...SHARE_UNLOCK_KEYS.filter(k => !isOrnamentLocked(k)),
    ];
    const hasLockedBonus = SHARE_UNLOCK_KEYS.some(isOrnamentLocked);
    if (preselectedKey && usableKeys.includes(preselectedKey)) {
      state.pendingHangKey = preselectedKey;
    } else if (!usableKeys.includes(state.pendingHangKey)) {
      state.pendingHangKey = usableKeys[0];
    }
    state.pendingHangSite = preselectedSite != null ? preselectedSite : pickEmptyBranchSite();

    const myTrees = getMyTrees();
    const alreadyHasTree = myTrees.length > 0;

    openModal(`
      <div class="social-modal-head">
        <h2>🎄 Hang a 3D Ornament for ${esc(tr.ownerName)}</h2>
        <button type="button" class="social-close" data-close>×</button>
      </div>
      <p class="social-sub">
        Pick a 3D ornament and tuck a note inside (up to 200 chars). ${esc(tr.ownerName)} opens it on Dec 25!
      </p>

      <div class="social-orn-strip" id="social-orn-strip">
        ${usableKeys.map(k => `
          <button type="button" class="social-orn-btn" data-orn="${esc(k)}" aria-pressed="${k === state.pendingHangKey}">
            <img src="${esc(new URL(`../assets/${k}.webp`, import.meta.url).href)}" alt="">
            <span>${esc(itemName(k))}</span>
          </button>
        `).join('')}
      </div>
      ${hasLockedBonus ? `<p class="social-tip-mini" style="margin-bottom:8px">🔒 Share once to unlock ${SHARE_UNLOCK_KEYS.length} more bonus ornaments!</p>` : ''}

      <form id="hang-note-form" class="social-form">
        <label>
          <span>From</span>
          <input type="text" name="senderName" maxlength="20" required value="${esc(myTrees[0]?.ownerName || '')}" placeholder="Your name">
        </label>
        <label>
          <span>Note for ${esc(tr.ownerName)} <em id="note-char-count">0/200</em></span>
          <textarea name="noteText" rows="3" maxlength="200" required placeholder="A favorite memory, a thank-you, or a wish for 2027…"></textarea>
        </label>
        <div class="social-quick-chips">
          ${QUICK_NOTES.map(h => `<button type="button" class="social-chip" data-quick="${esc(h)}">${esc(h.slice(0, 18))}…</button>`).join('')}
        </div>

        ${!alreadyHasTree ? `
          <label class="social-check viral-check">
            <input type="checkbox" name="alsoCreateTree" checked>
            <span><strong>Also make my own 3D tree, so ${esc(tr.ownerName)} can hang one back!</strong></span>
          </label>
        ` : `
          <p class="social-tip-mini">✨ Your ornament links back to your tree (${esc(myTrees[0].ownerName)}) so ${esc(tr.ownerName)} can hang one back!</p>
        `}

        <div class="social-privacy-row">
          <label class="social-check compact">
            <input type="checkbox" name="isPublic">
            <span>Let everyone read on Dec 25</span>
          </label>
          <label class="social-check compact">
            <input type="checkbox" name="isAnonymous">
            <span>Hide my name</span>
          </label>
        </div>

        <p class="social-error" id="hang-note-err" hidden></p>
        <div class="social-modal-foot">
          <button type="button" class="social-btn ghost" data-reroll-spot>Switch 3D spot ↻</button>
          <button type="submit" class="social-btn primary big">✨ Hang on 3D tree</button>
        </div>
      </form>
    `);

    modal.querySelector('[data-close]').onclick = closeModal;
    modal.querySelector('#social-orn-strip').addEventListener('click', e => {
      const b = e.target.closest('[data-orn]');
      if (!b) return;
      state.pendingHangKey = b.dataset.orn;
      modal.querySelectorAll('[data-orn]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      audio.playSoftClick();
    });
    const textarea = modal.querySelector('textarea[name="noteText"]');
    const counter = modal.querySelector('#note-char-count');
    textarea.addEventListener('input', () => { counter.textContent = `${[...textarea.value].length}/200`; });
    modal.querySelectorAll('[data-quick]').forEach(b => {
      b.onclick = () => {
        textarea.value = b.dataset.quick;
        counter.textContent = `${[...textarea.value].length}/200`;
      };
    });
    modal.querySelector('[data-reroll-spot]').onclick = () => {
      state.pendingHangSite = pickEmptyBranchSite();
      audio.playSoftClick();
      say('Picked another open 3D branch spot!');
    };

    modal.querySelector('#hang-note-form').onsubmit = async e => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      const senderName = String(fd.get('senderName') || '').trim();
      const noteText = String(fd.get('noteText') || '').trim();
      const alsoCreateTree = !alreadyHasTree && fd.get('alsoCreateTree') === 'on';
      const isPublic = fd.get('isPublic') === 'on';
      const isAnonymous = fd.get('isAnonymous') === 'on';
      const errEl = modal.querySelector('#hang-note-err');
      const submitBtn = modal.querySelector('button[type="submit"]');
      submitBtn.disabled = true;
      errEl.hidden = true;

      try {
        const { draft } = getStudioState();
        const res = await apiFetch(`/api/trees/${encodeURIComponent(tr.id)}/notes`, {
          method: 'POST',
          body: JSON.stringify({
            ornamentKey: state.pendingHangKey,
            site: state.pendingHangSite,
            senderName,
            noteText,
            isPublic,
            isAnonymous,
            alsoCreateTree,
            senderTreeId: myTrees[0]?.id || '',
            newTreeKey: tr.treeKey,
            newBackdrop: tr.backdrop,
            newTreeItems: draft.items.slice(0, 8),
            clientId,
          }),
        });

        audio.playPlace('topper');
        bumpProgress({ addHung: true });
        onUnlockChange();
        recordSentNote({
          treeId: tr.id,
          toName: tr.ownerName,
          ornamentKey: state.pendingHangKey,
          noteText,
          createdAt: Date.now(),
        });

        closeModal();
        const friendSnapshot = { id: tr.id, name: tr.ownerName, notesCount: res.notesCount };

        if (res.createdTree) {
          saveMyTree({
            id: res.createdTree.id,
            code: res.createdTree.code,
            ownerName: res.createdTree.ownerName,
            ownerToken: res.createdTree.ownerToken,
            createdAt: res.createdTree.createdAt,
            shared: false,
          });
          state.welcomeFrom = friendSnapshot;
          await loadTree(res.createdTree.id, { ownerToken: res.createdTree.ownerToken, openFocusShare: true });
        } else {
          await loadTree(tr.id);
          openPostNoteThankYou(friendSnapshot);
        }
      } catch (err) {
        submitBtn.disabled = false;
        errEl.hidden = false;
        errEl.textContent = err.code === 'friend_limit_reached'
          ? 'You can hang up to 3 ornaments per tree.'
          : 'Could not hang ornament. Please remove any URLs and try again.';
      }
    };
  }

  function openPostNoteThankYou(friend) {
    const myTree = getMyTrees()[0];
    const giftHref = buildGiftUrl({ to: friend.name, from: myTree?.ownerName || '', tree: myTree?.id || '', src: 'post_note' });
    openModal(`
      <div class="social-modal-head">
        <h2>✨ Hung on ${esc(friend.name)}’s 3D Tree!</h2>
        <button type="button" class="social-close" data-close>×</button>
      </div>
      <p class="social-sub">
        ${esc(friend.name)} will open your note on Dec 25 (${friend.notesCount} notes so far).
      </p>
      <div class="social-gift-card">
        <div>
          <strong>🔮 Surprise ${esc(friend.name)} with a 3D Snowglobe Gift?</strong>
          <p>Enclose a glowing 3D tree inside a rotating crystal snowglobe with their name engraved — free preview!</p>
        </div>
        <a class="social-btn gold small" href="${esc(giftHref)}">Preview free →</a>
      </div>
      <div class="social-modal-foot">
        ${myTree ? `<button type="button" class="social-btn primary" data-go-mine="${esc(myTree.id)}">Visit my tree</button>` : ''}
        <button type="button" class="social-btn ghost" data-close-btn>Keep orbiting</button>
      </div>
    `);
    modal.querySelector('[data-close]').onclick = closeModal;
    modal.querySelector('[data-close-btn]').onclick = closeModal;
    modal.querySelector('[data-go-mine]')?.addEventListener('click', e => {
      const id = e.currentTarget.dataset.goMine;
      closeModal();
      loadTree(id);
    });
  }

  /* ---- 4. Read Friend Note when clicking a Friend Ornament on the 3D Tree ---- */
  function openNoteReader(note) {
    const { itemName } = getStudioState();
    const lockedMsg = `🔒 This note unlocks on December 25 (${state.daysLeft} days left)`;

    openModal(`
      <div class="social-modal-head">
        <h2>💌 ${esc(note.senderName)} hung an ornament</h2>
        <button type="button" class="social-close" data-close>×</button>
      </div>
      <div class="social-note-preview">
        <img src="${esc(new URL(`../assets/${note.ornamentKey}.webp`, import.meta.url).href)}" alt="">
        <div>
          <strong>${esc(itemName(note.ornamentKey))}</strong>
          <p class="${note.canRead ? 'social-note-body' : 'social-note-locked'}">
            ${note.canRead ? esc(note.noteText) : esc(lockedMsg)}
          </p>
        </div>
      </div>
      <div class="social-modal-foot">
        ${note.senderTreeId ? `<button type="button" class="social-btn primary" data-visit-back="${esc(note.senderTreeId)}">🎄 Hang one back on ${esc(note.senderName)}’s tree</button>` : ''}
        <button type="button" class="social-btn ghost" data-close-btn>Close</button>
      </div>
    `);
    modal.querySelector('[data-close]').onclick = closeModal;
    modal.querySelector('[data-close-btn]').onclick = closeModal;
    modal.querySelector('[data-visit-back]')?.addEventListener('click', e => {
      const tid = e.currentTarget.dataset.visitBack;
      closeModal();
      loadTree(tid);
    });
  }

  /* ---- 5. Owner Anti-Loss Recovery Modal ---- */
  function openOwnerRecoveryDialog() {
    const tr = state.tree;
    if (!tr || !state.isOwner) return;
    const token = getOwnerTokenFor(tr.id);
    const ownerUrl = buildOwnerRecoveryUrl(tr.id, token);

    openModal(`
      <div class="social-modal-head">
        <h2>🔑 Owner Key & Settings</h2>
        <button type="button" class="social-close" data-close>×</button>
      </div>
      <p class="social-sub">
        No account needed — save your private Owner Link or set a Recovery PIN so you can always open your notes on Dec 25 from any phone or browser.
      </p>
      <div class="social-key-box">
        <label>Private Owner Link (keep private — save to Notes or email yourself)</label>
        <input type="text" readonly value="${esc(ownerUrl)}" id="owner-url-input">
        <div class="social-share-grid">
          <button type="button" class="social-btn primary" id="copy-owner-url">📋 Copy owner link</button>
          <a class="social-btn" href="mailto:?subject=${encodeURIComponent('My 3D Christmas Tree Owner Link')}&body=${encodeURIComponent(ownerUrl)}">✉️ Email myself</a>
        </div>
      </div>

      <form id="owner-settings-form" class="social-form">
        <label>
          <span>${tr.hasRecoveryPin
            ? 'Update Recovery PIN (already set ✓)'
            : 'Set a Recovery PIN (4–16 chars, recommended)'}</span>
          <input type="text" name="recoveryPin" maxlength="16" placeholder="New PIN (leave blank to keep)">
        </label>
        <label class="social-check">
          <input type="checkbox" name="isPublic" ${tr.isPublic ? 'checked' : ''}>
          <span>Show my tree in Top Trees</span>
        </label>
        <p class="social-flash" id="owner-save-msg" hidden></p>
        <div class="social-modal-foot">
          <button type="submit" class="social-btn primary">Save settings</button>
        </div>
      </form>
    `);

    modal.querySelector('[data-close]').onclick = closeModal;
    modal.querySelector('#owner-url-input').onclick = e => e.target.select();
    modal.querySelector('#copy-owner-url').onclick = async () => {
      try {
        await navigator.clipboard.writeText(ownerUrl);
        const m = modal.querySelector('#owner-save-msg');
        m.textContent = '✅ Private owner link copied!';
        m.hidden = false;
      } catch {}
    };
    modal.querySelector('#owner-settings-form').onsubmit = async e => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      const recoveryPin = String(fd.get('recoveryPin') || '').trim();
      const isPublic = fd.get('isPublic') === 'on';
      const msg = modal.querySelector('#owner-save-msg');
      try {
        await apiFetch(`/api/trees/${encodeURIComponent(tr.id)}`, {
          method: 'PATCH',
          headers: { 'X-Owner-Token': token },
          body: JSON.stringify({ isPublic, ...(recoveryPin ? { recoveryPin } : {}) }),
        });
        tr.isPublic = isPublic;
        if (recoveryPin) tr.hasRecoveryPin = true;
        msg.textContent = '✅ Settings saved!';
        msg.hidden = false;
      } catch {
        msg.textContent = 'Save failed. PIN must be 4–16 chars.';
        msg.hidden = false;
      }
    };
  }

  function openClaimOwnerDialog() {
    const tr = state.tree;
    if (!tr) return;
    openModal(`
      <div class="social-modal-head">
        <h2>🔑 Restore Owner Access</h2>
        <button type="button" class="social-close" data-close>×</button>
      </div>
      <p class="social-sub">
        Switched phones or cleared cache? Enter your Recovery PIN or paste your private Owner Link to restore access.
      </p>
      <form id="claim-owner-form" class="social-form">
        <label>
          <span>Recovery PIN or Owner Link</span>
          <input type="text" name="cred" required placeholder="Enter PIN or paste owner link">
        </label>
        <p class="social-error" id="claim-err" hidden></p>
        <div class="social-modal-foot">
          <button type="submit" class="social-btn primary">Verify &amp; restore</button>
        </div>
      </form>
    `);
    modal.querySelector('[data-close]').onclick = closeModal;
    modal.querySelector('#claim-owner-form').onsubmit = async e => {
      e.preventDefault();
      const raw = String(new FormData(e.currentTarget).get('cred') || '').trim();
      const errEl = modal.querySelector('#claim-err');
      errEl.hidden = true;
      let ownerToken = '';
      let recoveryPin = raw;
      if (raw.includes('ot=')) {
        try { ownerToken = new URL(raw).searchParams.get('ot') || ''; } catch {}
      }
      try {
        const res = await apiFetch(`/api/trees/${encodeURIComponent(tr.id)}/verify-owner`, {
          method: 'POST',
          body: JSON.stringify(ownerToken ? { ownerToken } : { recoveryPin }),
        });
        saveMyTree({
          id: tr.id,
          code: tr.code,
          ownerName: res.ownerName || tr.ownerName,
          ownerToken: res.ownerToken,
          shared: true,
        });
        closeModal();
        await loadTree(tr.id, { ownerToken: res.ownerToken });
        say('✅ Owner access restored!');
      } catch {
        errEl.hidden = false;
        errEl.textContent = 'PIN or owner link did not match.';
      }
    };
  }

  /* ---- 6. Discover: Short Code Lookup + Top Trees Leaderboard + My Trees + Cross-Holiday Strip ---- */
  async function openDiscoverDialog() {
    const mine = getMyTrees();
    const sent = getSentNotes();

    openModal(`
      <div class="social-modal-head">
        <h2>🔥 Top 3D Trees &amp; Story Code</h2>
        <button type="button" class="social-close" data-close>×</button>
      </div>

      <form id="code-lookup-form" class="social-code-bar">
        <input type="text" name="code" maxlength="10" placeholder="Enter 6-char Story code (e.g. A3K9P2)" autocomplete="off">
        <button type="submit" class="social-btn primary">Go →</button>
      </form>
      <p class="social-error" id="code-lookup-err" hidden></p>

      ${mine.length ? `
        <h3 class="social-section-title">🌲 My 3D Trees</h3>
        <div class="social-list">
          ${mine.map(t => `
            <button type="button" class="social-list-item" data-jump-tree="${esc(t.id)}">
              <span><strong>${esc(t.ownerName)}</strong> · <code class="social-code-tag">${esc(t.code)}</code></span>
              <span class="social-pill-muted">Open →</span>
            </button>
          `).join('')}
        </div>
      ` : ''}

      <h3 class="social-section-title">🏆 Top Trees This Season (tap to decorate)</h3>
      <div class="social-list" id="top-trees-list">
        <p class="social-sub">Loading top trees…</p>
      </div>

      ${sent.length ? `
        <details class="social-sent-details">
          <summary>💌 Notes I wrote (${sent.length})</summary>
          <div class="social-sent-list">
            ${sent.slice(0, 8).map(n => `
              <div class="social-sent-row">
                <strong>→ ${esc(n.toName)}</strong>
                <span>${esc(n.noteText)}</span>
              </div>
            `).join('')}
          </div>
        </details>
      ` : ''}

      <div class="social-occasions">
        <span class="social-occasions-label">✨ More 3D Social Experiences</span>
        <div class="social-occasions-grid">
          <a class="social-occasion-card" href="${esc(buildGiftUrl({ src: 'discover' }))}">
            <strong>🔮 3D Crystal Snowglobe</strong>
            <small>1080p 3D orbit video gift</small>
          </a>
          <a class="social-occasion-card" href="${esc(new URL('../world-tree/', import.meta.url).href)}">
            <strong>🌍 10,000-Spot World Tree</strong>
            <small>Global shared 3D giant tree</small>
          </a>
          <a class="social-occasion-card" href="${esc(buildPricingUrl())}">
            <strong>⭐ Star Points &amp; Pricing</strong>
            <small>Earn free via shares or 1-time</small>
          </a>
        </div>
      </div>
    `);

    modal.querySelector('[data-close]').onclick = closeModal;
    modal.querySelectorAll('[data-jump-tree]').forEach(b => {
      b.onclick = () => { closeModal(); loadTree(b.dataset.jumpTree); };
    });

    modal.querySelector('#code-lookup-form').onsubmit = async e => {
      e.preventDefault();
      const code = String(new FormData(e.currentTarget).get('code') || '').trim().toUpperCase();
      const errEl = modal.querySelector('#code-lookup-err');
      errEl.hidden = true;
      if (!code) return;
      try {
        const res = await apiFetch(`/api/trees/code/${encodeURIComponent(code)}`);
        closeModal();
        await loadTree(res.id);
      } catch {
        errEl.hidden = false;
        errEl.textContent = `No tree found for code "${code}".`;
      }
    };

    try {
      const res = await apiFetch('/api/trees/top');
      const listEl = modal.querySelector('#top-trees-list');
      if (!listEl) return;
      if (!res.trees?.length) {
        listEl.innerHTML = '<p class="social-sub">No public trees yet — publish yours to take #1!</p>';
        return;
      }
      listEl.innerHTML = res.trees.map((t, idx) => `
        <button type="button" class="social-list-item" data-top-tree="${esc(t.id)}">
          <span><b class="social-rank">${idx + 1}</b> <strong>${esc(t.ownerName)}</strong>${t.litUp ? ' ✨' : ''}</span>
          <span class="social-pill-tag">${t.notesCount} notes</span>
        </button>
      `).join('');
      listEl.querySelectorAll('[data-top-tree]').forEach(b => {
        b.onclick = () => { closeModal(); loadTree(b.dataset.topTree); };
      });
    } catch {
      const listEl = modal.querySelector('#top-trees-list');
      if (listEl) listEl.innerHTML = '<p class="social-sub">Leaderboard unavailable offline.</p>';
    }
  }

  /* ---- 7. Social Unlock Sheet (when clicking a 🔒 ornament) ---- */
  function openUnlockHintDialog(key) {
    const rule = SOCIAL_UNLOCKS[key];
    if (!rule) return;
    const prog = getSocialProgress();
    const cur = prog[rule.metric] || 0;
    const { itemName } = getStudioState();
    const canNativeShare = typeof navigator.share === 'function';
    const isSocialOwner = Boolean(state.tree && state.isOwner);

    openModal(`
      <div class="social-modal-head">
        <h2>🔒 ${esc(itemName(key))}</h2>
        <button type="button" class="social-close" data-close>×</button>
      </div>
      <div class="social-note-preview">
        <img src="${esc(new URL(`../assets/${key}.webp`, import.meta.url).href)}" alt="">
        <div>
          <strong>${esc(rule.en)}</strong>
          <p class="social-sub" style="margin:6px 0 0">
            Share your 3D Christmas tree link once to permanently unlock this ornament and ${SHARE_UNLOCK_KEYS.length - 1} more.
          </p>
          <p class="social-sub" style="margin:4px 0 0">Progress: ${cur} / ${rule.target} share</p>
        </div>
      </div>
      <p class="social-flash" id="unlock-share-flash" hidden></p>
      <div class="social-modal-foot">
        ${isSocialOwner ? `
          <button type="button" class="social-btn primary" data-go-share>📲 Share my 3D tree →</button>
        ` : `
          <button type="button" class="social-btn primary" data-quick-share="${canNativeShare ? 'native' : 'copy'}">
            ${canNativeShare ? '📲 Share to unlock' : '🔗 Copy share link to unlock'}
          </button>
          ${canNativeShare ? '<button type="button" class="social-btn" data-quick-share="copy">🔗 Copy link</button>' : ''}
          <button type="button" class="social-btn" data-go-create>🎄 Create Invite Tree</button>
        `}
        <button type="button" class="social-btn ghost" data-close-btn>Not now</button>
      </div>
    `);
    modal.querySelector('[data-close]').onclick = closeModal;
    modal.querySelector('[data-close-btn]').onclick = closeModal;
    modal.querySelector('[data-go-share]')?.addEventListener('click', () => {
      closeModal();
      openShareDialog();
    });
    modal.querySelector('[data-go-create]')?.addEventListener('click', () => {
      closeModal();
      openCreateTreeDialog();
    });

    const completeUnlock = () => {
      const unlockedNow = recordShare({ silentHint: Boolean(onPickOrnament) });
      closeModal();
      if (onPickOrnament) onPickOrnament(key, unlockedNow);
    };

    const copyLinkBestEffort = async url => {
      try {
        await navigator.clipboard.writeText(url);
        return true;
      } catch {
        try {
          if (copyFallbackHash) await copyFallbackHash();
        } catch {}
        return false;
      }
    };

    modal.querySelectorAll('[data-quick-share]').forEach(btn => {
      btn.onclick = async () => {
        const modeKind = btn.dataset.quickShare;
        const url = state.tree
          ? buildShareUrl(state.tree.id)
          : (getShareUrl ? getShareUrl() : location.href);
        if (modeKind === 'native' && navigator.share) {
          try {
            await navigator.share({
              title: 'Deco My Tree · 3D Christmas Tree',
              text: 'Check out my 3D Christmas tree! 🎄',
              url,
            });
            completeUnlock();
            return;
          } catch (e) {
            if (e?.name === 'AbortError') {
              const fl = modal.querySelector('#unlock-share-flash');
              if (fl) {
                fl.textContent = 'Share canceled — share once or copy the link to unlock.';
                fl.hidden = false;
              }
              return;
            }
          }
        }
        await copyLinkBestEffort(url);
        completeUnlock();
      };
    });
  }

  /* ---- Initial URL boot check (?t=..., ?tree=..., ?code=...) ---- */
  async function bootFromUrl() {
    const qs = new URLSearchParams(location.search);
    const tid = qs.get('t') || qs.get('tree');
    const ot = qs.get('ot') || '';
    const code = qs.get('code') || '';

    if (tid && /^[a-z0-9]{6,16}$/.test(tid)) {
      if (ot) {
        // Persist owner recovery token from URL immediately!
        try {
          const v = await apiFetch(`/api/trees/${encodeURIComponent(tid)}/verify-owner`, {
            method: 'POST',
            body: JSON.stringify({ ownerToken: ot }),
          });
          saveMyTree({
            id: tid,
            code: '',
            ownerName: v.ownerName || 'My Tree',
            ownerToken: v.ownerToken,
            shared: true,
          });
        } catch {}
      }
      const loaded = await loadTree(tid, { ownerToken: ot || getOwnerTokenFor(tid) });
      if (loaded?.isOwner && loaded.tree) {
        const cur = getMyTrees().find(x => x.id === tid);
        if (cur && !cur.code) saveMyTree({ ...cur, code: loaded.tree.code, ownerName: loaded.tree.ownerName });
      }
      return Boolean(loaded);
    }

    if (code) {
      try {
        const res = await apiFetch(`/api/trees/code/${encodeURIComponent(code)}`);
        if (res?.id) {
          await loadTree(res.id);
          return true;
        }
      } catch {}
    }

    return false;
  }

  return {
    getState: () => state,
    isSocialMode: () => state.mode === 'social',
    isLitUp: () => Boolean(state.mode === 'social' && state.tree?.litUp),
    getFriendNotes: () => (state.mode === 'social' ? state.notes : []),
    findNoteAtSite: site => (state.mode === 'social' ? state.notes.find(n => n.site === site) : null),
    bootFromUrl,
    renderHud,
    openCreateTreeDialog,
    openShareDialog,
    openDiscoverDialog,
    openHangNoteDialog,
    openNoteReader,
    openUnlockHintDialog,
    triggerStoryPoster,
  };
}
