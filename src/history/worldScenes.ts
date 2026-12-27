import type { HistoryScene } from './historyScenes';

// These are retellings. Their primary sources and site evidence are kept with
// the corresponding curated records, apart from the imported archive.
export const worldScenes: Record<string, HistoryScene> = {
  'curated:basho-departure': {
    title: '芭蕉启程的黎明', place: '深川',
    line: '松尾芭蕉写道，天快亮了，月光渐淡。船沿隅田川往上游去。',
    arrival: '芭蕉回望花梢，不知何时才能再见。',
  },
  'curated:walden': {
    title: '梭罗在湖边的第一夜', place: '瓦尔登湖',
    line: '梭罗搬进湖边的小屋。墙板间的缝很宽，夜里很凉。',
    arrival: '那时，湖边的小屋还没有烟囱。',
  },
  'curated:parkes-apollo': {
    title: '从月球传来的画面', place: '帕克斯',
    line: '澳大利亚的午后，帕克斯望远镜在大风里接收月面传来的画面。',
    arrival: '信号在悉尼分作两路，一路留在澳洲，一路送往休斯敦。',
  },
};
