export type RuleMatchType = 'contains' | 'regex';

export type TabGroupColor =
  | 'grey'
  | 'blue'
  | 'red'
  | 'yellow'
  | 'green'
  | 'pink'
  | 'purple'
  | 'cyan'
  | 'orange';

export interface TabGroupingRule {
  id: string;
  pattern: string;
  matchType: RuleMatchType;
  title: string;
  color: TabGroupColor;
  enabled: boolean;
}

export const GROUP_COLORS: TabGroupColor[] = [
  'grey',
  'blue',
  'red',
  'yellow',
  'green',
  'pink',
  'purple',
  'cyan',
  'orange',
];

export const DEFAULT_RULES: TabGroupingRule[] = [
  {
    id: 'entertainment-youtube',
    pattern: 'youtube.com',
    matchType: 'regex',
    title: 'Entertainment',
    color: 'red',
    enabled: true,
  },
  {
    id: 'work-caresofts',
    pattern: 'caresofts',
    matchType: 'regex',
    title: 'Work',
    color: 'blue',
    enabled: true,
  },
  {
    id: 'cife-work',
    pattern: 'cife',
    matchType: 'regex',
    title: 'Cife Work',
    color: 'green',
    enabled: true,
  },
];

export function createRule(): TabGroupingRule {
  return {
    id: crypto.randomUUID(),
    pattern: '',
    matchType: 'regex',
    title: '',
    color: 'grey',
    enabled: true,
  };
}

export function matchesRule(rule: TabGroupingRule, value: string): boolean {
  if (!rule.enabled || !rule.pattern.trim() || !rule.title.trim()) {
    return false;
  }

  try {
    return new RegExp(rule.pattern, 'i').test(value);
  } catch {
    return value.toLowerCase().includes(rule.pattern.trim().toLowerCase());
  }
}
