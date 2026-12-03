export const TOTAL_SLOTS = 10000;

export const ORNAMENTS = [
  { id: 1, key: 'red', color: '#b52831', accent: '#e7bf70', en: 'Clay Red Bauble' },
  { id: 2, key: 'gold', color: '#d8a951', accent: '#fff0be', en: 'Antique Gold Bauble' },
  { id: 3, key: 'blue', color: '#4c88b8', accent: '#d8f0ff', en: 'Ice Blue Bauble' },
  { id: 4, key: 'emerald', color: '#216e4e', accent: '#b7e8c9', en: 'Pine Emerald Bauble' },
  { id: 5, key: 'silver', color: '#cfd9e3', accent: '#ffffff', en: 'Frost Silver Bauble' },
  { id: 6, key: 'rose', color: '#cf6f82', accent: '#ffe1e8', en: 'Rose Blush Bauble' },
  { id: 7, key: 'star', color: '#f0c45c', accent: '#fff4c4', en: 'Golden Star' },
  { id: 8, key: 'snowflake', color: '#c4e4ff', accent: '#ffffff', en: 'Crystal Snowflake' },
  { id: 9, key: 'bow', color: '#9c1c28', accent: '#e35d6b', en: 'Velvet Bow' },
  { id: 10, key: 'cane', color: '#d42c33', accent: '#faf4e8', en: 'Candy Cane' },
  { id: 11, key: 'bell', color: '#dda94e', accent: '#99202a', en: 'Brass Bell' },
  { id: 12, key: 'icicle', color: '#bce3ff', accent: '#eef8ff', en: 'Glass Icicle' },
  { id: 13, key: 'heart', color: '#a86535', accent: '#fbf4e6', en: 'Gingerbread Heart' },
  { id: 14, key: 'drum', color: '#ae262e', accent: '#e7ba64', en: 'Toy Drum' },
  { id: 15, key: 'gift', color: '#9f232c', accent: '#ecc472', en: 'Mini Gift Box' },
  { id: 16, key: 'lantern', color: '#ffcb6b', accent: '#fff6cc', en: 'Wish Lantern' },
];

export const ORNAMENT_BY_ID = new Map(ORNAMENTS.map(o => [o.id, o]));

export const WISHES = [
  { id: 1, en: 'Merry Christmas! May every gentle joy of winter find you.' },
  { id: 2, en: 'Wishing you peace, health, and every dream fulfilled next year.' },
  { id: 3, en: 'May the lights stay warm and loved ones stay close always.' },
  { id: 4, en: 'Hanging this year’s bright moments here — tomorrow will shine brighter!' },
  { id: 5, en: 'Peace on Earth, and a quiet, sparkling winter night for all.' },
  { id: 6, en: 'To friends far away: sending warm holiday cheer across the miles.' },
  { id: 7, en: 'Wishing endless inspiration, smooth work, and great fortune!' },
  { id: 8, en: 'May love stay sweet, warm, and true through every season.' },
  { id: 9, en: 'Wishing clarity, growth, and triumph in every exam and goal!' },
  { id: 10, en: 'May every quiet effort you made bloom into something brilliant.' },
  { id: 11, en: 'May your journeys stay free, bold, and full of wonder.' },
  { id: 12, en: 'You worked hard this year — wishing you deep rest and joy!' },
  { id: 13, en: 'Lighting this ornament for whoever discovers it tonight.' },
  { id: 14, en: 'Good health, cozy meals, and calm days for the whole family.' },
  { id: 15, en: 'Here’s to visiting places we’ve dreamed of and meeting people we miss.' },
  { id: 16, en: 'Lighting a giant tree with 10,000 strangers — pure holiday magic!' },
];

export const WISH_BY_ID = new Map(WISHES.map(w => [w.id, w]));

export function countryFlag(code) {
  if (!code || !/^[A-Z]{2}$/.test(code)) return '🌍';
  return String.fromCodePoint(...[...code].map(c => 0x1f1e6 + c.charCodeAt(0) - 65));
}

export function ornamentSvg(item) {
  const c = item.color;
  const a = item.accent;
  switch (item.key) {
    case 'star':
      return `<svg viewBox="0 0 40 40" aria-hidden="true"><polygon points="20,4 24.8,14.5 36,15.8 27.6,23.6 29.8,35 20,29.3 10.2,35 12.4,23.6 4,15.8 15.2,14.5" fill="${c}" stroke="${a}" stroke-width="1.6"/></svg>`;
    case 'snowflake':
      return `<svg viewBox="0 0 40 40" aria-hidden="true"><g stroke="${c}" stroke-width="2.4" stroke-linecap="round"><line x1="20" y1="5" x2="20" y2="35"/><line x1="5" y1="20" x2="35" y2="20"/><line x1="9.5" y1="9.5" x2="30.5" y2="30.5"/><line x1="30.5" y1="9.5" x2="9.5" y2="30.5"/></g><circle cx="20" cy="20" r="4.5" fill="${a}"/></svg>`;
    case 'bow':
      return `<svg viewBox="0 0 40 40" aria-hidden="true"><ellipse cx="12" cy="17" rx="8" ry="5.5" transform="rotate(-18 12 17)" fill="${c}" stroke="${a}" stroke-width="1.2"/><ellipse cx="28" cy="17" rx="8" ry="5.5" transform="rotate(18 28 17)" fill="${c}" stroke="${a}" stroke-width="1.2"/><path d="M17 20 L11 34 L16 33 L20 22 L24 33 L29 34 L23 20 Z" fill="${c}"/><circle cx="20" cy="18" r="4" fill="${a}"/></svg>`;
    case 'cane':
      return `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M16 34 L16 15 C16 8, 28 8, 28 15" fill="none" stroke="${a}" stroke-width="6.5" stroke-linecap="round"/><path d="M16 34 L16 15 C16 8, 28 8, 28 15" fill="none" stroke="${c}" stroke-width="6.5" stroke-linecap="round" stroke-dasharray="4 5"/></svg>`;
    case 'bell':
      return `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 8 C13 8 11 16 9 27 L31 27 C29 16 27 8 20 8 Z" fill="${c}" stroke="#fff1c4" stroke-width="1.3"/><circle cx="20" cy="30" r="3.2" fill="${c}"/><circle cx="20" cy="8" r="3" fill="${a}"/></svg>`;
    case 'icicle':
      return `<svg viewBox="0 0 40 40" aria-hidden="true"><polygon points="15,8 25,8 20,36" fill="${c}" stroke="${a}" stroke-width="1.5"/><rect x="16" y="5" width="8" height="4" rx="1.5" fill="#d9e3ee"/></svg>`;
    case 'heart':
      return `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 34 C9 26 6 19 6 14 C6 9.5 9.8 6.5 14 6.5 C17 6.5 19 8.2 20 10.2 C21 8.2 23 6.5 26 6.5 C30.2 6.5 34 9.5 34 14 C34 19 31 26 20 34 Z" fill="${c}" stroke="${a}" stroke-width="2"/></svg>`;
    case 'drum':
      return `<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="8" y="12" width="24" height="18" rx="3" fill="${c}"/><rect x="7" y="10" width="26" height="4" rx="1.5" fill="${a}"/><rect x="7" y="27" width="26" height="4" rx="1.5" fill="${a}"/><path d="M11 14 L16 27 L21 14 L26 27 L30 14" fill="none" stroke="#fff2d6" stroke-width="1.4"/></svg>`;
    case 'gift':
      return `<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="8" y="14" width="24" height="20" rx="2" fill="${c}"/><rect x="6" y="11" width="28" height="5" rx="1.5" fill="${c}" stroke="${a}" stroke-width="1"/><rect x="18" y="11" width="4" height="23" fill="${a}"/><rect x="8" y="21" width="24" height="3.5" fill="${a}"/><path d="M20 11 C15 6 11 9 14 11 M20 11 C25 6 29 9 26 11" fill="none" stroke="${a}" stroke-width="2.2" stroke-linecap="round"/></svg>`;
    case 'lantern':
      return `<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="22" r="13" fill="${c}" opacity="0.28"/><rect x="13" y="12" width="14" height="20" rx="4" fill="${c}" stroke="${a}" stroke-width="1.8"/><rect x="15" y="8" width="10" height="4" rx="1.5" fill="#c9953c"/><circle cx="20" cy="22" r="4.5" fill="#fffce8"/></svg>`;
    default:
      return `<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="16.5" y="6" width="7" height="5" rx="1.5" fill="#d8aa54"/><circle cx="20" cy="23" r="12" fill="${c}"/><ellipse cx="15.5" cy="18.5" rx="3.5" ry="5" transform="rotate(-25 15.5 18.5)" fill="${a}" opacity="0.55"/></svg>`;
  }
}

export const TEXT = {
  pageTitle: 'Deco My Tree · 10,000-Spot 3D World Christmas Tree',
  brandTitle: 'World Christmas Tree',
  brandSub: '10,000-Spot Collaborative 3D Tree',
  backStudio: 'Solo 3D Studio',
  hungCounter: (n, total) => `${n.toLocaleString()} / ${total.toLocaleString()} lit`,
  remaining: n => `${n.toLocaleString()} open`,
  jumpPlaceholder: 'Slot #1-10000',
  jumpBtn: 'Go',
  myOrnaments: 'My Spots',
  hangCta: 'Hang My Ornament',
  findSpot: 'Another Spot',
  orbitAuto: 'Auto Orbit',
  orbitPause: 'Pause',
  resetView: 'Full View',
  lightsWarm: 'Warm',
  lightsColour: 'Color',
  lightsStar: 'Starlight',
  photoBtn: 'Holiday Card',
  soundOn: 'Mute',
  soundOff: 'Ambience',
  heightLabel: 'Elevation',
  loading: 'Lighting up the 10,000-spot Giant Tree…',
  loadingSync: 'Syncing ornaments from around the world…',
  hintDefault: 'Drag to orbit 360° · Pinch/scroll to zoom · Tap any ornament to read its wish',
  hintPickSpot: 'Glowing gold dots are open spots — tap one or press Hang My Ornament',
  hintFlySlot: id => `Flew to Slot #${id.toLocaleString()}`,
  hintTreeFull: 'All 10,000 ornaments are lit! Thank you for decorating together!',
  hangModalTitle: 'Hang Your Ornament',
  slotBadge: id => `Slot #${id.toLocaleString()}`,
  chooseOrnament: '1. Choose a 3D Ornament',
  nicknameLabel: '2. Your Name (max 16 chars)',
  nicknamePlaceholder: 'e.g. Alex / Snowfox',
  wishLabel: '3. Choose a Holiday Wish',
  submitHang: 'Hang on World Tree',
  submitting: 'Hanging…',
  cancel: 'Cancel',
  inspectEmpty: id => `Slot #${id.toLocaleString()} is open! Want to claim it with your ornament?`,
  hangHere: 'Hang Here',
  likeBtn: 'Light Up',
  likedBtn: 'Lit Up',
  copySlotLink: 'Copy Direct Link',
  copyFallbackDesc: 'Press Ctrl/Cmd + C (or tap & hold) to copy this direct 3D link:',
  fullscreen: 'Fullscreen',
  exitFullscreen: 'Exit fullscreen',
  makeCard: 'Save Holiday Card',
  copied: 'Direct 3D link copied! Friends will fly straight to this ornament.',
  celebrateTitle: 'Your Ornament Is Live!',
  celebrateSub: id => `You lit up Slot #${id.toLocaleString()} on the World Christmas Tree`,
  celebrateQuota: n => n > 0 ? `You can hang ${n} more ornament${n > 1 ? 's' : ''} today` : 'Daily limit reached — come back tomorrow!',
  done: 'Back to Tree',
  cardTitle: 'Commemorative Holiday Card',
  savePng: 'Save PNG Card',
  cardFooter: 'World Christmas Tree · decomytree.christmas/world-tree',
  cardDefaultGreeting: 'World Christmas Tree · Merry Christmas',
  myTitle: 'My Ornaments',
  myEmpty: 'You haven’t hung an ornament yet — claim your own numbered spot!',
  tickerEmpty: 'Be among the first to light up the 10,000-spot World Tree ✨',
  tickerItem: (nick, orn, slot) => `${nick} hung ${orn} at #${slot}`,
  errNicknameRequired: 'Please enter a nickname first',
  errNicknameLong: 'Nickname must be 16 characters or fewer',
  errNicknameBlocked: 'Nickname cannot contain links, handles, or restricted words',
  errSlotTaken: s => s ? `That spot was just claimed! Switched to nearby open Slot #${s}` : 'That spot was just claimed — please pick another.',
  errDailyLimit: 'To keep the tree welcoming, each device can hang up to 5 ornaments per 24h.',
  errCooldown: 'Easy there! Please wait a few seconds before hanging another.',
  errNetwork: 'Network hiccup — please try again.',
  justNow: 'Just now',
  minsAgo: m => `${m}m ago`,
  hoursAgo: h => `${h}h ago`,
  daysAgo: d => `${d}d ago`,
};

export function createWorldI18n() {
  return {
    get lang() { return 'en'; },
    t() { return TEXT; },
    ornamentName(id) {
      const o = ORNAMENT_BY_ID.get(id) || ORNAMENTS[0];
      return o.en;
    },
    wishText(id) {
      const w = WISH_BY_ID.get(id) || WISHES[0];
      return w.en;
    },
    initDoc() {
      document.documentElement.lang = 'en';
    },
    relativeTime(ts) {
      const diff = Math.max(0, Date.now() - Number(ts || 0));
      const mins = Math.floor(diff / 60000);
      if (mins < 1) return TEXT.justNow;
      if (mins < 60) return TEXT.minsAgo(mins);
      const hrs = Math.floor(mins / 60);
      if (hrs < 24) return TEXT.hoursAgo(hrs);
      return TEXT.daysAgo(Math.floor(hrs / 24));
    },
  };
}
