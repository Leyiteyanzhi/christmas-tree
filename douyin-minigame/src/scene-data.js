/**
 * 3D 圣诞树工坊核心静态数据（树种、场景、28 款饰品中文配置、精选祝福语、169 个挂点坐标与分享码编解码）。
 * 全部打包为纯 JS，零网络请求、零自由输入敏感词审核风险。
 */

const trees = {
  pine: { name: '饱满松', description: '宽阔浓密', top: 92, width: 465 },
  fir: { name: '高挑冷杉', description: '修长挺拔', top: 68, width: 284 },
  spruce: { name: '雪顶云杉', description: '霜雪枝梢', top: 83, width: 430 },
};

const backdrops = {
  room: { name: '雪夜木屋', subtitle: '壁炉暖光', icon: 'room-preview' },
  market: { name: '冬日市集', subtitle: '星夜彩灯', icon: 'market-preview' },
  bakery: { name: '姜饼烘焙坊', subtitle: '焦糖暖香', icon: 'bakery-preview' },
};

const categories = [
  { key: 'all', name: '全部' },
  { key: 'ball', name: '彩球' },
  { key: 'hanging', name: '挂饰' },
  { key: 'topper', name: '树顶' },
  { key: 'floor', name: '树下' },
];

const items = {
  red: { name: '红陶彩球', category: 'ball', color: '#b84731' },
  gold: { name: '古铜金球', category: 'ball', color: '#b99046' },
  blue: { name: '冰蓝彩球', category: 'ball', color: '#87a5af' },
  emerald: { name: '松绿彩球', category: 'ball', color: '#266150' },
  silver: { name: '霜银彩球', category: 'ball', color: '#c9cbcf' },
  rose: { name: '玫瑰粉球', category: 'ball', color: '#c9888b' },
  bow: { name: '丝绒蝴蝶结', category: 'hanging' },
  cane: { name: '拐杖糖', category: 'hanging' },
  star: { name: '金色树顶星', category: 'topper' },
  angel: { name: '木雕天使', category: 'topper' },
  'ice-star': { name: '水晶银星', category: 'topper' },
  flake: { name: '剪纸雪花', category: 'hanging' },
  icicle: { name: '水晶冰棱', category: 'hanging' },
  cookie: { name: '姜饼人', category: 'hanging' },
  bell: { name: '古铜铃铛', category: 'hanging' },
  'gift-red': { name: '红丝带礼盒', category: 'floor' },
  'gift-green': { name: '松绿礼盒', category: 'floor' },
  orange: { name: '干橙片', category: 'hanging' },
  horse: { name: '摇摆木马', category: 'hanging' },
  heart: { name: '姜饼爱心', category: 'hanging' },
  drum: { name: '复古小鼓', category: 'hanging' },
  cardinal: { name: '红雀挂饰', category: 'hanging' },
  wreath: { name: '冬青花环', category: 'hanging' },
  pinecone: { name: '镀金松果', category: 'hanging' },
  nutcracker: { name: '胡桃夹子', category: 'floor' },
  'gingerbread-house': { name: '姜饼屋', category: 'floor' },
  'gift-cream': { name: '奶油礼盒', category: 'floor' },
  'gift-tartan': { name: '格纹礼盒', category: 'floor' },
};

const itemKeys = Object.keys(items);

// 精选节日祝福语（替代自由文本输入，既精致又 100% 避免敏感词合规风险）
const GREETINGS = [
  '圣诞快乐 · 岁岁平安',
  '星光满树 · 喜乐安宁',
  '冬夜温暖 · 万事顺意',
  '愿你被温柔与好运环绕',
  '雪落成诗 · 好运常伴',
  '平安喜乐 · 温暖过冬',
  '把最亮的星送给最珍贵的你',
  '冬日限定 · 圣诞快乐',
];

// 侧边栏复访解锁的限定祝福语
const SIDEBAR_BONUS_GREETINGS = [
  '✦ 复访星愿 · 心想事成 ✦',
  '✦ 瑞雪兆福 · 好运加倍 ✦',
];

const LIGHT_MODES = ['warm', 'colour', 'off'];
const LIGHT_LABELS = {
  warm: '暖白灯',
  colour: '彩灯',
  off: '关灯',
};

// 169 个树枝挂点坐标（直接内嵌，免去 fetch anchors.json）
const BRANCH_ANCHORS = [
  [1.1257,0.7705,-0.0496],[1.1141,0.7535,-0.3396],[0.938,0.7225,-0.716],[0.6571,0.7635,-0.9179],[0.3201,0.7375,-1.0732],
  [-0.0422,0.7457,-1.1043],[-0.3153,0.745,-1.0001],[-0.6152,0.7671,-0.8562],[-0.8587,0.7539,-0.5794],[-1.1062,0.7752,-0.3543],
  [-1.1266,0.6933,0.0147],[-0.9991,0.7474,0.3576],[-0.871,0.7026,0.6526],[-0.5873,0.7598,0.8476],[-0.3663,0.7132,1.1554],
  [-0.048,0.7333,1.2081],[0.2755,0.7246,0.9926],[0.6759,0.7235,0.9093],[0.9507,0.7598,0.6723],[1.0903,0.7103,0.3859],
  [0.5875,0.9505,-0.8693],[0.2895,0.9499,-0.9564],[-0.0665,0.9223,-1.0224],[-0.4466,0.9564,-0.9978],[-0.6584,0.9845,-0.7977],
  [-0.8328,0.9762,-0.5089],[-0.9446,0.9502,-0.1992],[-1.0996,0.9708,0.1056],[-0.8566,0.993,0.4475],[-0.7038,0.9519,0.7441],
  [-0.4622,1.0033,0.9156],[-0.075,0.9827,1.041],[0.2668,0.9789,1.1119],[0.4973,0.9716,0.8345],[0.887,0.923,0.703],
  [0.9859,0.9717,0.3729],[1.0224,1.0025,0.0718],[0.9945,0.94,-0.2625],[0.9035,0.9533,-0.6914],[-0.3069,1.1765,-0.927],
  [-0.573,1.1607,-0.6693],[-0.8804,1.1508,-0.5265],[-0.9355,1.2225,-0.1573],[-0.9078,1.166,0.1579],[-0.8731,1.2151,0.4644],
  [-0.5963,1.2266,0.6556],[-0.3746,1.1631,0.9416],[0.0278,1.2203,0.9456],[0.321,1.1523,0.833],[0.6907,1.1858,0.7503],
  [0.8172,1.2101,0.4291],[0.8726,1.2198,0.172],[0.891,1.1588,-0.1796],[0.7965,1.1536,-0.4375],[0.5886,1.2017,-0.7022],
  [0.3588,1.1713,-0.9113],[0.0286,1.1485,-1.0302],[-0.9098,1.4398,-0.2642],[-0.9253,1.4064,0.0772],[-0.8384,1.3882,0.4818],
  [-0.5521,1.3862,0.6357],[-0.3045,1.4147,0.8235],[0.0226,1.4175,0.8623],[0.3095,1.4064,0.7499],[0.6644,1.4384,0.6977],
  [0.8861,1.4199,0.3737],[0.8215,1.4395,0.0765],[0.8003,1.4058,-0.2747],[0.6708,1.4397,-0.5511],[0.4443,1.3826,-0.7848],
  [0.1798,1.4584,-0.8596],[-0.1732,1.4401,-0.9315],[-0.4556,1.3875,-0.7306],[-0.6686,1.4508,-0.5134],[-0.6322,1.6393,0.5452],
  [-0.4302,1.6471,0.7579],[-0.0934,1.6203,0.8778],[0.2827,1.6196,0.7683],[0.5608,1.6625,0.6778],[0.7755,1.6418,0.3552],
  [0.8441,1.6445,0.0964],[0.846,1.6603,-0.2468],[0.6739,1.6497,-0.552],[0.4264,1.6549,-0.7657],[0.0492,1.6472,-0.7641],
  [-0.2414,1.6602,-0.7239],[-0.4844,1.6166,-0.584],[-0.7179,1.6577,-0.3567],[-0.7703,1.6603,-0.0613],[-0.8,1.6862,0.2363],
  [0.0922,1.8839,0.7791],[0.412,1.9075,0.666],[0.5929,1.8951,0.4653],[0.7057,1.904,0.1654],[0.7556,1.8809,-0.1215],
  [0.6145,1.8746,-0.4522],[0.4091,1.8895,-0.6402],[0.1028,1.8541,-0.6523],[-0.1821,1.8646,-0.6705],[-0.4461,1.9059,-0.5182],
  [-0.6838,1.8392,-0.3093],[-0.6653,1.899,-0.0053],[-0.6276,1.8752,0.2463],[-0.5415,1.8922,0.5445],[-0.2201,1.8833,0.6955],
  [0.5383,2.0675,0.3229],[0.5921,2.0968,0.0525],[0.5782,2.1316,-0.2219],[0.4084,2.1089,-0.434],[0.1768,2.1031,-0.559],
  [-0.1305,2.1404,-0.6395],[-0.3992,2.0701,-0.5441],[-0.5774,2.0774,-0.3183],[-0.694,2.0835,-0.0405],[-0.6261,2.1021,0.2518],
  [-0.3833,2.1184,0.4393],[-0.2024,2.0704,0.6051],[0.1241,2.1011,0.6593],[0.3922,2.1076,0.5155],[0.4942,2.3169,-0.2369],
  [0.3106,2.3147,-0.4791],[0.036,2.3512,-0.529],[-0.2411,2.3202,-0.4971],[-0.4262,2.3353,-0.2815],[-0.5115,2.3437,-0.0361],
  [-0.4844,2.2891,0.215],[-0.295,2.361,0.4514],[-0.0591,2.3392,0.5978],[0.2317,2.3347,0.4628],[0.4654,2.2933,0.3097],
  [0.5342,2.3043,0.0254],[0.0627,2.551,-0.491],[-0.2045,2.5212,-0.4265],[-0.3963,2.5777,-0.2799],[-0.4937,2.5347,-0.0053],
  [-0.3883,2.5618,0.2255],[-0.2036,2.5896,0.4509],[0.0687,2.5523,0.4328],[0.2836,2.5636,0.3384],[0.4198,2.5169,0.1439],
  [0.4234,2.5885,-0.1054],[0.3259,2.5279,-0.3497],[-0.2499,2.7998,-0.2307],[-0.3569,2.807,-0.0425],[-0.3173,2.7501,0.1776],
  [-0.1708,2.8027,0.3362],[0.0567,2.8009,0.3443],[0.2602,2.7711,0.2454],[0.3321,2.8145,0.0629],[0.3051,2.7609,-0.1486],
  [0.1367,2.801,-0.3107],[-0.0601,2.7843,-0.3699],[-0.2401,3.0294,0.039],[-0.1861,2.9878,0.2121],[0.0113,3.0018,0.2789],
  [0.1576,3.0376,0.1831],[0.2538,3.0401,0.0524],[0.2333,3.0257,-0.1287],[0.0848,3.0463,-0.2275],[-0.0812,3.0461,-0.2372],
  [-0.2397,2.9908,-0.1247],[-0.053,3.2359,0.1327],[0.0488,3.2584,0.1337],[0.1268,3.1975,0.0624],[0.1509,3.2068,-0.0586],
  [0.0568,3.2184,-0.13],[-0.0487,3.2339,-0.1324],[-0.1307,3.2642,-0.0564],[-0.1278,3.243,0.0528],
];

// 纯 JS base64url（不依赖浏览器 btoa/atob）
const B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
function encodeBase64Url(str) {
  let out = '';
  for (let i = 0; i < str.length; i += 3) {
    const a = str.charCodeAt(i);
    const b = i + 1 < str.length ? str.charCodeAt(i + 1) : 0;
    const c = i + 2 < str.length ? str.charCodeAt(i + 2) : 0;
    const n = (a << 16) | (b << 8) | c;
    out += B64_CHARS[(n >> 18) & 63];
    out += B64_CHARS[(n >> 12) & 63];
    if (i + 1 < str.length) out += B64_CHARS[(n >> 6) & 63];
    if (i + 2 < str.length) out += B64_CHARS[n & 63];
  }
  return out;
}

function decodeBase64Url(code) {
  const map = {};
  for (let i = 0; i < B64_CHARS.length; i++) map[B64_CHARS[i]] = i;
  let out = '';
  for (let i = 0; i < code.length; i += 4) {
    const c0 = map[code[i]];
    const c1 = map[code[i + 1]];
    const c2 = i + 2 < code.length ? map[code[i + 2]] : -1;
    const c3 = i + 3 < code.length ? map[code[i + 3]] : -1;
    if (c0 == null || c1 == null) return null;
    const n = (c0 << 18) | (c1 << 12) | ((c2 >= 0 ? c2 : 0) << 6) | (c3 >= 0 ? c3 : 0);
    out += String.fromCharCode((n >> 16) & 255);
    if (c2 >= 0) out += String.fromCharCode((n >> 8) & 255);
    if (c3 >= 0) out += String.fromCharCode(n & 255);
  }
  return out;
}

function encodeShareCode(treeKey, draft) {
  const indexOf = new Map(itemKeys.map((k, i) => [k, i]));
  const pairs = draft.items
    .map(({ key, site }) => (indexOf.has(key) ? `${site}:${indexOf.get(key)}` : ''))
    .filter(Boolean)
    .join(',');
  const raw = `v1|${treeKey}|${draft.backdrop}|${draft.light}|${pairs}`;
  return encodeBase64Url(raw);
}

function decodeShareCode(token) {
  if (!token || typeof token !== 'string') return null;
  try {
    const clean = token.replace(/^#?share=/, '').trim();
    const raw = decodeBase64Url(clean);
    if (!raw) return null;
    const [ver, tree, backdrop, light, pairsRaw = ''] = raw.split('|');
    if (ver !== 'v1' || !trees[tree] || !backdrops[backdrop] || !LIGHT_MODES.includes(light)) {
      return null;
    }
    const parsedItems = pairsRaw
      ? pairsRaw.split(',').map((pair) => {
          const [s, k] = pair.split(':').map(Number);
          const key = itemKeys[k];
          return Number.isInteger(s) && key ? { site: s, key } : null;
        }).filter(Boolean)
      : [];
    return { tree, draft: { backdrop, light, items: parsedItems } };
  } catch {
    return null;
  }
}

module.exports = {
  trees,
  backdrops,
  categories,
  items,
  itemKeys,
  GREETINGS,
  SIDEBAR_BONUS_GREETINGS,
  LIGHT_MODES,
  LIGHT_LABELS,
  BRANCH_ANCHORS,
  encodeShareCode,
  decodeShareCode,
};
