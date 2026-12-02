import { createCelestialState } from '../astro/celestialState';
import { historyMoonPhase, moonCycleDistance } from './historyMoonPhase';
import { historyEvidenceSources, ORIGINAL_CALENDAR_LABELS, type HistoryRecord } from './historyModel';
import type { Observation } from './observation';
import { civilDate } from './observation';

export type HistoryFilter = 'all' | 'birth' | 'event' | 'ready' | 'birthday' | 'season' | 'today' | 'saved';
export const EARLY_PERIODS = 'before-qing';
const earlyPeriods = new Set(['魏晋南北朝', '隋唐', '五代十国', '宋代', '元代', '明代']);
export const WORLD_PERIOD = '世界其他地区';

/** Preparation required by the record itself, before applying saved edits. */
export function historyViewingNeeds(record: HistoryRecord) {
  return { place: !record.place.observer, clock: record.kind === 'birth' && record.time.precision === 'date-only' };
}

// Character variants for supported catalog searches. Keep historical name
// spellings such as 修 and 脩 distinct; the cited source title contains 脩.
const searchVariants = new Map([
  ['蘇', '苏'], ['軾', '轼'], ['歐', '欧'], ['陽', '阳'], ['記', '记'],
  ['遊', '游'], ['蘭', '兰'], ['紹', '绍'], ['興', '兴'], ['書', '书'], ['東', '东'],
  ['啟', '启'], ['啓', '启'], ['魯', '鲁'], ['錢', '钱'], ['學', '学'], ['飛', '飞'],
  ['孫', '孙'], ['齊', '齐'], ['譚', '谭'], ['會', '会'], ['廣', '广'],
  ['國', '国'], ['縣', '县'], ['鄉', '乡'], ['門', '门'], ['圖', '图'],
  ['館', '馆'], ['臺', '台'], ['龍', '龙'], ['長', '长'], ['寧', '宁'],
]);
const variantPattern = new RegExp(`[${[...searchVariants.keys()].join('')}]`, 'g');
const normalizeSearch = (value: string) => value.normalize('NFKC').toLocaleLowerCase()
  .replace(variantPattern, character => searchVariants.get(character)!);

// Match complete standalone date terms, allowing spaces around separators.
// Partial dates and identifiers still use the existing text matching.
const gregorianDateTerm = /(?:^|\s)(\d{1,4})(?:\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日|\s*([-\/])\s*(\d{1,2})\s*\4\s*(\d{1,2}))(?=\s|$)/g;

type SearchDate = { literal: string; iso: string };
type SearchTerms = { text: string[]; dates: SearchDate[] };

function searchTerms(value: string): SearchTerms {
  const dates: SearchDate[] = [];
  const text = normalizeSearch(value).replace(gregorianDateTerm, (literal, year, chineseMonth, chineseDay, _separator, numericMonth, numericDay) => {
    const month = chineseMonth ?? numericMonth;
    const day = chineseDay ?? numericDay;
    dates.push({ literal: literal.trimStart(), iso: `${year.padStart(4, '0')}-${month.padStart(2, '0')}-${day.padStart(2, '0')}` });
    return ' ';
  });
  return { text: text.split(/\s+/).filter(Boolean), dates };
}

// 苏轼年谱简编 identifies his 字子瞻 and 號東坡 in the introduction
// and 東坡居士 in the 1082 entry. https://fns.pdsu.edu.cn/info/1062/1655.htm
const searchAliases = new Map([
  ['dsh:H002', ['苏东坡', '东坡居士', '苏子瞻']],
  // 香港教育局《蘭亭集序（節錄）》背景資料 ties the preface to the gathering in 353.
  // https://www.edb.gov.hk/attachment/tc/curriculum-development/kla/chi-edu/resources/primary/lang/jileiwen/jilei_wen_024.pdf
  ['dsh:H031', ['兰亭集序']],
]);

type SearchEntry = {
  place?: string;
  metadata: string;
  aliases: string[] | undefined;
  sources: { text: string; source: HistoryRecord['sources'][number] }[];
};

// The archive provides shared record objects; replacement records get new entries.
const searchEntries = new WeakMap<HistoryRecord, SearchEntry>();

function searchEntry(record: HistoryRecord) {
  const cached = searchEntries.get(record);
  if (cached) return cached;
  const dateEvidence = record.date.evidence;
  const time = record.time.precision === 'date-only' ? undefined : record.time;
  const entry: SearchEntry = {
    metadata: normalizeSearch([
      record.name, record.place.original, record.place.observer?.name, record.date.original,
      ORIGINAL_CALENDAR_LABELS[record.date.originalCalendar], dateEvidence?.originalLabel, dateEvidence?.calendarLabel,
      dateEvidence?.era, dateEvidence?.ganzhiYear && `${dateEvidence.ganzhiYear}年`,
      ...(dateEvidence?.ganzhiDays?.map(day => `${day}日`) ?? []), time?.original,
      record.date.iso, record.id, record.originalId, record.period, record.region === 'china' ? '中国' : '世界 海外 境外',
    ].join(' ')),
    aliases: searchAliases.get(record.id),
    sources: [...record.sources, ...historyEvidenceSources(record)].map(source => ({ source, text: normalizeSearch(source.title) })),
  };
  searchEntries.set(record, entry);
  return entry;
}

const matchesRecordText = (entry: SearchEntry, term: string) =>
  entry.metadata.includes(term) || entry.aliases?.includes(term);

const matchesRecordDate = (entry: SearchEntry, record: HistoryRecord, { literal, iso }: SearchDate) =>
  record.date.iso === iso || entry.metadata.includes(literal);

const searchRank = { source: 0, record: 1, place: 2 };

function rankSearchMatch(record: HistoryRecord, terms: SearchTerms) {
  const entry = searchEntry(record);
  let requiresSource = false;
  for (const term of terms.text) {
    if (matchesRecordText(entry, term)) continue;
    if (!entry.sources.some(({ text }) => text.includes(term))) return undefined;
    requiresSource = true;
  }
  for (const date of terms.dates) {
    if (matchesRecordDate(entry, record, date)) continue;
    if (!entry.sources.some(({ text }) => text.includes(date.literal))) return undefined;
    requiresSource = true;
  }
  // All terms must match. A term found only in a source lowers the entire result.
  if (requiresSource) return searchRank.source;
  if (!terms.text.length) return searchRank.record;
  const place = entry.place ??= normalizeSearch([record.place.original, record.place.observer?.name].join(' '));
  return terms.text.some(term => place.includes(term)) ? searchRank.place : searchRank.record;
}

export function matchedHistorySource(record: HistoryRecord, query: string) {
  const terms = searchTerms(query);
  if (!terms.text.length && !terms.dates.length) return undefined;
  const entry = searchEntry(record);
  const sourceTerms = terms.text.filter(term => !matchesRecordText(entry, term));
  for (const date of terms.dates) {
    if (!matchesRecordDate(entry, record, date)) sourceTerms.push(date.literal);
  }
  return entry.sources.find(({ text }) => sourceTerms.some(term => text.includes(term)))?.source;
}

export function monthDayDistance(a: string, b: string) {
  // Leap-year reference gives February 29 its own place; no implicit Feb 28 birthday.
  const day = (iso: string) => civilDate('2000-' + iso.slice(5)).getTime() / 86400000;
  const delta = Math.abs(day(a) - day(b));
  return Math.min(delta, 366 - delta);
}

export function selectHistory(records: HistoryRecord[], options: {
  query?: string; filter?: HistoryFilter; period?: string; birth?: Observation | null;
  favorites?: string[]; today?: string; similarMoonPhase?: boolean;
}) {
  const terms = searchTerms(options.query || '');
  const hasTerms = terms.text.length > 0 || terms.dates.length > 0;
  const filter = options.filter || 'all';
  const birthDate = options.birth?.civilDate;
  if (options.similarMoonPhase && !options.birth) return [];
  const birthPhase = options.similarMoonPhase && options.birth
    ? createCelestialState(options.birth.utc).cycleAngleDeg : undefined;
  const matchesFilter = (record: HistoryRecord, distance: number) => {
    if (filter === 'birth' || filter === 'event') return record.kind === filter;
    if (filter === 'ready') {
      const needs = historyViewingNeeds(record);
      return !needs.place && !needs.clock;
    }
    if (filter === 'birthday') return !!birthDate && record.date.iso.slice(5) === birthDate.slice(5);
    if (filter === 'season') return !!birthDate && distance <= 14;
    if (filter === 'today') return !!options.today && record.date.iso.slice(5) === options.today.slice(5);
    if (filter === 'saved') return options.favorites?.includes(record.id);
    return true;
  };
  const matches: { record: HistoryRecord; distance: number; rank: number }[] = [];
  for (const record of records) {
    if (options.period === EARLY_PERIODS) {
      if (!earlyPeriods.has(record.period) || record.region !== 'china') continue;
    } else if (options.period && options.period !== 'all' && record.period !== options.period) continue;

    const rank = hasTerms ? rankSearchMatch(record, terms) : searchRank.record;
    if (rank === undefined) continue;
    const dateDistance = filter === 'season' && birthDate ? monthDayDistance(record.date.iso, birthDate) : 0;
    if (!matchesFilter(record, dateDistance)) continue;

    let distance = dateDistance;
    if (birthPhase !== undefined) {
      if (record.kind !== 'event' || historyViewingNeeds(record).place) continue;
      const { cycleAngleDeg } = historyMoonPhase(record);
      if ((cycleAngleDeg < 180) !== (birthPhase < 180)) continue;
      distance = moonCycleDistance(cycleAngleDeg, birthPhase);
    }
    matches.push({ record, distance, rank });
  }
  matches.sort((a, b) => a.distance - b.distance || b.rank - a.rank || a.record.date.iso.localeCompare(b.record.date.iso));
  return (options.similarMoonPhase ? matches.slice(0, 3) : matches).map(({ record }) => record);
}

export function relationLabel(record: HistoryRecord, birth: Observation | null) {
  if (!birth) return null;
  const days = monthDayDistance(record.date.iso, birth.civilDate);
  return days === 0 ? '与你同月同日 · 换算公历' : days <= 14 ? `与你的生日相距 ${days} 天 · 公历时节` : null;
}

export function localToday(date = new Date()) {
  return `${date.getFullYear().toString().padStart(4, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
