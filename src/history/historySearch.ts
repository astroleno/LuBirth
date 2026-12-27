import { historyEvidenceSources, ORIGINAL_CALENDAR_LABELS, type HistoryRecord, type HistorySource } from './historyModel';
import { historyReadings } from './historyReadings';

// These are search equivalents only. Keep the record, source title and calendar
// spellings intact, including distinct historical names such as 修 and 脩.
const variants: Record<string, string> = {
  陸:'陆', 燈:'灯', 閉:'闭', 讀:'读', 樓:'楼',
  復:'复', 憶:'忆', 閏:'闰', 閨:'闺', 灣:'湾', 環:'环', 湯:'汤', 燭:'烛',
  調:'调', 詞:'词', 轍:'辙', 嬰:'婴', 蘿:'萝', 鏡:'镜', 潔:'洁',
  蒼:'苍', 遠:'远', 無:'无', 見:'见', 猶:'犹', 歸:'归', 戶:'户', 鱗:'鳞', 層:'层', 於:'于',
  蘇:'苏', 軾:'轼', 歐:'欧', 陽:'阳', 記:'记', 遊:'游', 蘭:'兰', 紹:'绍', 興:'兴', 書:'书', 東:'东',
  啟:'启', 啓:'启', 魯:'鲁', 錢:'钱', 學:'学', 飛:'飞', 孫:'孙', 齊:'齐', 譚:'谭', 會:'会', 廣:'广',
  國:'国', 縣:'县', 鄉:'乡', 門:'门', 圖:'图', 館:'馆', 臺:'台', 龍:'龙', 長:'长', 寧:'宁',
  趙:'赵', 聖:'圣', 緒:'绪', 儀:'仪', 歷:'历', 曆:'历', 慶:'庆', 燁:'烨', 顒:'颙', 載:'载', 臨:'临',
  樹:'树', 壽:'寿', 統:'统', 圓:'圆', 園:'园', 鄧:'邓', 陳:'陈', 橋:'桥', 變:'变', 謝:'谢', 綽:'绰',
  舊:'旧', 鑑:'鉴', 資:'资', 績:'绩', 續:'续', 編:'编', 譜:'谱', 簡:'简', 藝:'艺', 體:'体', 滿:'满',
  發:'发', 現:'现', 爾:'尔', 觀:'观', 測:'测', 匯:'汇', 間:'间', 時:'时', 際:'际', 傳:'传',
  張:'张', 劉:'刘', 吳:'吴', 執:'执', 華:'华', 澤:'泽', 黃:'黄', 鐵:'铁', 義:'义', 軍:'军', 廟:'庙',
  亞:'亚', 夢:'梦', 羅:'罗', 達:'达', 維:'维', 嚴:'严', 龔:'龚', 鴻:'鸿', 則:'则', 餘:'余', 陝:'陕',
  號:'号', 關:'关', 濟:'济', 譯:'译', 戰:'战', 滬:'沪', 盧:'卢', 宮:'宫', 劍:'剑', 憲:'宪', 獨:'独', 簽:'签', 倫:'伦', 轉:'转', 開:'开',
  區:'区', 鎮:'镇', 線:'线', 萬:'万', 禮:'礼', 費:'费', 機:'机', 運:'运', 奧:'奥', 場:'场',
};
const variantPattern = new RegExp(`[${Object.keys(variants).join('')}]`, 'g');
const normalize = (value: string) => value.normalize('NFKC').toLowerCase()
  .replace(variantPattern, character => variants[character]).replace(/[’‘]/g, "'");

// Exact terms with a documented link to a person, work or event. No expansion
// to coordinates, date evidence or the set of observations with a known site.
const suNames = ['苏东坡', '东坡居士', '苏子瞻'];
type Link = { terms: string[]; label: string };
const links = new Map<string, Link[]>([
  // 苏轼年谱简编 https://fns.pdsu.edu.cn/info/1062/1655.htm
  ['dsh:H002', [{ terms: suNames, label: '别称' }]],
  // 故宫博物院 https://www.dpm.org.cn/lemmas/242565.html
  // https://www.edb.gov.hk/attachment/tc/curriculum-development/kla/chi-edu/resources/primary/lang/jileiwen/jilei_wen_024.pdf
  ['dsh:H031', [
    { terms: ['兰亭集序', '兰亭序'], label: '相关作品' },
    { terms: ['王羲之', '谢安', '孙绰'], label: '与会者' },
  ]],
  // https://www.longkou.gov.cn/art/2018/7/13/art_14969_1365782.html
  ['dsh:H012', [{ terms: ['赵匡胤'], label: '姓名' }]],
  ['dsh:H043', [{ terms: ['宋太祖', '赵匡胤'], label: '相关人物' }]],
  // https://www.dpm.org.cn/court/lineage/226244.html
  ['dsh:H013', [{ terms: ['朱元璋', '洪武皇帝'], label: '又称' }]],
  // https://m.hnzx.gov.cn/2023/02-10/4314143.html
  ['dsh:H041', [{ terms: ['李世民', '唐太宗'], label: '相关人物' }]],
  // Alternate spellings in the linked primary texts and archive catalogues.
  ['curated:luyou-lamp', [{ terms: ['船帆', '塔灯', '金山塔灯', '江那边的塔灯'], label: '文中所记' }]],
  ['curated:bingxin-letter', [{ terms: ['水仙', '菊花', '案头的水仙', '湖畔归来'], label: '信中所记' }]],
  ['curated:moon-goodnight', [{ terms: ['frank', 'borman', '弗兰克·博尔曼'], label: '姓名' }, { terms: ['apollo', 'apollo 8', '平安夜', '给地球的晚安'], label: '相关事件' }]],
  ['curated:shen-qixi', [{ terms: ['七夕', '朱文', '白文', '印章', '两方印章'], label: '文中所记' }]],
  ['curated:zhang-feast', [{ terms: ['红毡', '大锅', '借一口大锅'], label: '文中所记' }]],
  ['curated:pepys-hill', [{ terms: ['samuel', 'pepys'], label: '姓名' }]],
  ['curated:brassey-hilo', [{ terms: ['annie', 'brassey'], label: '姓名' }, { terms: ['花环', '十来串花环'], label: '文中所记' }]],
  ['curated:mizhou-moon', [{ terms: ['子由', '苏辙', '苏子由'], label: '相关人物' }]],
  ['curated:caroline-comet', [{ terms: ['caroline', 'herschel'], label: '姓名' }]],
  ['curated:dorothy-lake', [{ terms: ['dorothy', 'wordsworth'], label: '姓名' }]],
  ['curated:duhalde-coffee', [{ terms: ['duhalde', 'oscar'], label: '姓名' }, { terms: ['sn1987a'], label: '超新星' }]],
  ['curated:luxun-moon', [{ terms: ['周树人'], label: '姓名' }]],
  ['curated:luxun-roof', [{ terms: ['周树人'], label: '姓名' }]],
  // The Shaoxing local history article cited by H052 gives both names.
  ['dsh:H052', [{ terms: ['周樟寿', '周树人'], label: '姓名' }]],
]);
// Names in the respective Palace Museum biographies cited by each record.
for (const [id, name] of Object.entries({
  H006: '玄烨', H007: '弘历', H008: '颙琰', H009: '旻宁', H010: '福临',
  H015: '胤禛', H016: '奕詝', H017: '载淳', H018: '载湉', H019: '溥仪',
})) links.set('dsh:' + id, [{ terms: [name], label: '名' }]);

type Term = { text: string; iso?: string; offset?: number };

function parseTerm(text: string): Term {
  // Compare complete dates, years, year-months and month-days at the
  // corresponding ISO field, so e.g. 1月 does not find 11月.
  const numeric = /^(\d{1,4})([-/.])(\d{1,2})\2(\d{1,2})$/.exec(text);
  const compact = /^(\d{4})(\d{2})(\d{2})$/.exec(text);
  const chinese = /^(?:(\d{1,4})年)?(?:(\d{1,2})月(?:(\d{1,2})[日号]?)?)?$/.exec(text);
  if (!numeric && !compact && !chinese) return { text };
  const [year, month, day] = numeric ? [numeric[1], numeric[3], numeric[4]] : (compact ?? chinese)!.slice(1);
  const iso = [year?.padStart(4, '0'), month?.padStart(2, '0'), day?.padStart(2, '0')].filter(Boolean).join('-');
  return { text, iso, offset: year ? 0 : 5 };
}

export function searchTerms(query: string) {
  if (!query.trim()) return [];
  const normalized = normalize(query)
    .replace(/(\d)\s*([./-])\s*(?=\d)/g, '$1$2')
    .replace(/(\d)\s*([年月])\s*(?=\d)/g, '$1$2')
    .replace(/(\d)\s+([日号])/g, '$1$2');
  const words = normalized.split(/[\s,。、;《》「」“”]+/).filter(Boolean);
  return (words.length ? words : [normalized.trim()]).map(parseTerm);
}

type SearchEntry = {
  text: string;
  metadataLength: number;
  name?: string;
  place?: string;
  links?: Link[];
  sources: HistorySource[];
  suByline?: HistorySource;
  passage?: string;
};
const entries = new WeakMap<HistoryRecord, SearchEntry>();

function dateFields(record: HistoryRecord) {
  const evidence = record.date.evidence;
  return [
    record.date.original, ORIGINAL_CALENDAR_LABELS[record.date.originalCalendar], evidence?.originalLabel,
    evidence?.calendarLabel, evidence?.era, evidence?.ganzhiYear && evidence.ganzhiYear + '年',
    ...(evidence?.ganzhiDays?.map(day => day + '日') ?? []),
  ];
}

function searchEntry(record: HistoryRecord) {
  const cached = entries.get(record);
  if (cached) return cached;
  // Keep source punctuation for display, but accept a continuous excerpt.
  const passage = historyReadings[record.id]?.quote.replace(/[，。、；]/g, '');
  const metadata = normalize([
    record.name, record.place.original, record.place.observer?.name, passage,
    ...dateFields(record), record.time.precision !== 'date-only' ? record.time.original : '',
    record.date.iso, record.id, record.originalId, record.period, record.region === 'china' ? '中国' : '世界 海外 境外',
  ].join(' '));
  const sources = [...record.sources, ...historyEvidenceSources(record)];
  const entry: SearchEntry = {
    text: metadata + ' ' + normalize(sources.map(source => source.title).join(' ')),
    metadataLength: metadata.length,
    links: links.get(record.id), sources, passage: passage && normalize(passage),
    // Only extend a Su Shi alias to a work if the source lists him as author.
    suByline: record.kind === 'event' ? sources.find(source => source.title.startsWith('苏轼《')) : undefined,
  };
  entries.set(record, entry);
  return entry;
}

function literalIndex(field: string, term: Term) {
  let pos = field.indexOf(term.text);
  if (pos === -1) return pos;
  // S15-03's “陕西安康” names Ankang, not the city of Xi'an.
  if (term.text === '西安') {
    while (pos !== -1 && pos > 0 && field.slice(pos - 1, pos + 3) === '陕西安康') {
      pos = field.indexOf(term.text, pos + 1);
    }
    return pos;
  }
  if (!term.iso) return pos;
  // A date in a source or transcription can differ from the converted date.
  // Retain literal matches at digit boundaries, e.g. 1月 does not find 11月.
  while (pos !== -1) {
    const left = pos === 0 || !/\d/.test(field[pos - 1]);
    const right = !/\d$/.test(term.text) || !/\d/.test(field[pos + term.text.length]);
    if (left && right) return pos;
    pos = field.indexOf(term.text, pos + 1);
  }
  return -1;
}

function matchesMetadata(entry: SearchEntry, term: Term) {
  const pos = literalIndex(entry.text, term);
  return pos >= 0 && pos < entry.metadataLength;
}

function matchesDate(record: HistoryRecord, term: Term) {
  return term.iso !== undefined && record.date.iso.startsWith(term.iso, term.offset);
}

function sourceFor(entry: SearchEntry, term: Term) {
  if (entry.suByline && suNames.includes(term.text)) return entry.suByline;
  return entry.sources.find(source => literalIndex(normalize(source.title), term) >= 0);
}

const rank = { source: 0, record: 1, place: 2, exact: 3 };

export function rankSearchMatch(record: HistoryRecord, terms: Term[]) {
  const entry = searchEntry(record);
  let score = rank.record;
  for (const term of terms) {
    if (matchesDate(record, term)) continue;
    // Search the normalized row once. Record fields precede source titles,
    // so the first position also distinguishes source-only matches.
    const pos = literalIndex(entry.text, term);
    if (pos >= 0 && pos < entry.metadataLength) {
      if (score === rank.source) continue;
      if ((entry.name ??= normalize(record.name)) === term.text) score = rank.exact;
      else {
        const place = entry.place ??= normalize([record.place.original, record.place.observer?.name].join(' '));
        if (score !== rank.exact && place.includes(term.text)) score = rank.place;
      }
    } else if (entry.links?.some(link => link.terms.includes(term.text))) {
      if (record.kind === 'birth' && score !== rank.source) score = rank.exact;
    } else if (pos >= 0 || (entry.suByline && suNames.includes(term.text))) score = rank.source;
    else return undefined;
  }
  return score;
}

export function matchedHistorySource(record: HistoryRecord, query: string) {
  const entry = searchEntry(record);
  for (const term of searchTerms(query)) {
    if (!matchesDate(record, term) && !matchesMetadata(entry, term) && !entry.links?.some(link => link.terms.includes(term.text))) {
      return sourceFor(entry, term);
    }
  }
}

// Only the visible batch of rows needs an explanation. Avoid repeating
// the name, location, period and Gregorian date already printed on each row.
export function historyMatchLabel(record: HistoryRecord, query: string): string | undefined {
  const terms = searchTerms(query);
  if (!terms.length || rankSearchMatch(record, terms) === undefined) return;
  const entry = searchEntry(record);
  const shown = normalize([record.name, record.place.original, record.period, record.date.iso].join(' '));
  const labels = new Set<string>();
  const titles = new Set<string>();
  for (const term of terms) {
    if (matchesDate(record, term) || literalIndex(shown, term) >= 0) continue;
    const hit = entry.links?.find(link => link.terms.includes(term.text));
    if (hit) labels.add(`${hit.label} · ${term.text}`);
    else if (entry.passage?.includes(term.text)) labels.add('原文 · ' + historyReadings[record.id].quote);
    else if (record.place.observer && normalize(record.place.observer.name).includes(term.text)) {
      const { name, precision } = record.place.observer;
      labels.add(precision === 'representative' ? '地区代表点 · ' + name.replace(/代表点$/, '') : '观测点 · ' + name);
    } else if (record.time.precision !== 'date-only' && literalIndex(normalize(record.time.original), term) >= 0) {
      labels.add('原载时段 · ' + record.time.original);
    } else if (matchesMetadata(entry, term)) {
      const field = dateFields(record).find(value => value && literalIndex(normalize(value), term) >= 0);
      if (field) labels.add('日期资料 · ' + excerpt(field, term.text));
      else if (normalize(record.id).includes(term.text)) labels.add('编号 · ' + record.originalId);
      else labels.add('地区 · ' + (record.region === 'china' ? '中国' : '世界其他地区'));
    } else {
      const source = sourceFor(entry, term);
      if (source) titles.add(source.title);
    }
  }
  // One citation with a byline can also cover the shorter title-only hit.
  for (const title of titles) {
    if (![...titles].some(other => other !== title && other.includes(title))) labels.add('出处 · ' + title);
  }
  return labels.size ? [...labels].join('　') : undefined;
}

function excerpt(value: string, term: string) {
  if (value.length <= 30) return value;
  const index = normalize(value).indexOf(term);
  const start = Math.min(value.length - 30, Math.max(0, index - 8));
  const end = Math.max(start + 30, index + term.length);
  return (start ? '…' : '') + value.slice(start, end) + (end < value.length ? '…' : '');
}
