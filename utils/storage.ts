import { storage } from '#imports';
import { DEFAULT_RULES, type TabGroupingRule } from './rules';

export const tabGroupingRules = storage.defineItem<TabGroupingRule[]>(
  'local:tab-grouping-rules',
  {
    fallback: DEFAULT_RULES,
    version: 1,
  },
);

export const autoGroupEnabled = storage.defineItem<boolean>(
  'local:auto-group-enabled',
  {
    fallback: true,
    version: 1,
  },
);
