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

export const TAB_GROUP_COLOR_HEX: Record<TabGroupColor, string> = {
  grey: '#9aa0a6',
  blue: '#1a73e8',
  red: '#d93025',
  yellow: '#fbbc04',
  green: '#188038',
  pink: '#d01884',
  purple: '#9334e6',
  cyan: '#12b5cb',
  orange: '#fa7b17',
};

export const DEFAULT_RULES: TabGroupingRule[] = [];

export function createRule(): TabGroupingRule {
  return {
    id: crypto.randomUUID(),
    pattern: '',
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

export function getClosestTabGroupColor(hex: string): TabGroupColor {
  const target = parseHexColor(hex);

  if (!target) {
    return 'grey';
  }

  return GROUP_COLORS.reduce((closestColor, color) => {
    const closest = parseHexColor(TAB_GROUP_COLOR_HEX[closestColor]);
    const candidate = parseHexColor(TAB_GROUP_COLOR_HEX[color]);

    if (!closest || !candidate) {
      return closestColor;
    }

    return colorDistance(target, candidate) < colorDistance(target, closest)
      ? color
      : closestColor;
  }, 'grey' as TabGroupColor);
}

function parseHexColor(hex: string): [number, number, number] | undefined {
  const normalized = hex.trim().replace(/^#/, '');

  if (!/^[0-9a-f]{6}$/i.test(normalized)) {
    return undefined;
  }

  return [
    Number.parseInt(normalized.slice(0, 2), 16),
    Number.parseInt(normalized.slice(2, 4), 16),
    Number.parseInt(normalized.slice(4, 6), 16),
  ];
}

function colorDistance(
  [redA, greenA, blueA]: [number, number, number],
  [redB, greenB, blueB]: [number, number, number],
): number {
  return (
    (redA - redB) ** 2 +
    (greenA - greenB) ** 2 +
    (blueA - blueB) ** 2
  );
}
