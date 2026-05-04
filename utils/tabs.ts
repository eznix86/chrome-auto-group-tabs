import { browser, type Browser } from 'wxt/browser';
import { matchesRule, type TabGroupingRule } from './rules';

const NO_GROUP_ID = -1;

export interface DomainSummary {
  domain: string;
  count: number;
  favIconUrl?: string;
}

export interface TabSummary {
  id: number;
  windowId: number;
  domain: string;
  title: string;
  favIconUrl?: string;
}

export interface GroupedTabsSummary {
  groupId: number;
  title: string;
  color: string;
  matchedBy?: string;
  domains: DomainSummary[];
  tabs: TabSummary[];
}

export interface TabSnapshot {
  grouped: GroupedTabsSummary[];
  ungrouped: TabSummary[];
  ignoredCount: number;
}

export interface GroupTabsResult {
  tabsGrouped: number;
  groupsTouched: number;
}

export async function getCurrentWindowSnapshot(
  rules: TabGroupingRule[] = [],
): Promise<TabSnapshot> {
  const tabs = await browser.tabs.query({ currentWindow: true });
  const grouped = new Map<number, Browser.tabs.Tab[]>();
  const ungroupedTabs: Browser.tabs.Tab[] = [];
  let ignoredCount = 0;

  for (const tab of tabs) {
    if (!getDisplayDomain(tab)) {
      ignoredCount += 1;
      continue;
    }

    if (tab.groupId != null && tab.groupId !== NO_GROUP_ID) {
      grouped.set(tab.groupId, [...(grouped.get(tab.groupId) ?? []), tab]);
    } else {
      ungroupedTabs.push(tab);
    }
  }

  const groupedSummaries = await Promise.all(
    [...grouped.entries()].map(async ([groupId, groupTabs]) => {
      const group = await browser.tabGroups.get(groupId);

      return {
        groupId,
        title: group.title?.trim() || 'Untitled',
        color: group.color,
        matchedBy: getRuleLabel(group.title, rules),
        domains: summarizeDomains(groupTabs),
        tabs: groupTabs.map(toTabSummary).filter(isTabSummary),
      };
    }),
  );

  return {
    grouped: groupedSummaries.sort((a, b) => a.title.localeCompare(b.title)),
    ungrouped: ungroupedTabs.map(toTabSummary).filter(isTabSummary),
    ignoredCount,
  };
}

export async function groupTabsByRules(
  rules: TabGroupingRule[],
): Promise<GroupTabsResult> {
  const tabs = await browser.tabs.query({ currentWindow: true });
  const eligibleTabs = tabs.filter(
    (tab) =>
      tab.id != null &&
      !tab.pinned &&
      (tab.groupId == null || tab.groupId === NO_GROUP_ID) &&
      Boolean(getDisplayDomain(tab)),
  );
  const tabsByRuleId = new Map<string, Browser.tabs.Tab[]>();

  for (const tab of eligibleTabs) {
    const fullUrl = getMatchUrl(tab);
    const rule = rules.find((candidate) => matchesRule(candidate, fullUrl));

    if (rule) {
      tabsByRuleId.set(rule.id, [...(tabsByRuleId.get(rule.id) ?? []), tab]);
    }
  }

  if (tabsByRuleId.size === 0) {
    return { tabsGrouped: 0, groupsTouched: 0 };
  }

  const windowId = eligibleTabs[0]?.windowId;
  const currentGroups = await browser.tabGroups.query(
    windowId == null ? {} : { windowId },
  );
  const groupsByTitle = new Map(
    currentGroups
      .filter((group) => group.title)
      .map((group) => [group.title as string, group]),
  );
  let tabsGrouped = 0;
  let groupsTouched = 0;

  for (const [ruleId, ruleTabs] of tabsByRuleId) {
    const rule = rules.find((candidate) => candidate.id === ruleId);
    const tabIds = ruleTabs
      .map((tab) => tab.id)
      .filter((tabId): tabId is number => tabId != null);

    if (!rule || tabIds.length === 0) {
      continue;
    }

    const existingGroup = groupsByTitle.get(rule.title);
    const nonEmptyTabIds = tabIds as [number, ...number[]];
    const groupOptions = existingGroup
      ? { groupId: existingGroup.id, tabIds: nonEmptyTabIds }
      : windowId == null
        ? { tabIds: nonEmptyTabIds }
        : { createProperties: { windowId }, tabIds: nonEmptyTabIds };
    const groupId = await (browser.tabs.group(groupOptions) as Promise<number>);

    await (browser.tabGroups.update(groupId, {
      title: rule.title,
      color: rule.color,
      collapsed: false,
    }) as Promise<Browser.tabGroups.TabGroup | undefined>);

    tabsGrouped += tabIds.length;
    groupsTouched += 1;

    if (!existingGroup) {
      const group = await (browser.tabGroups.get(
        groupId,
      ) as Promise<Browser.tabGroups.TabGroup>);
      groupsByTitle.set(rule.title, group);
    }
  }

  return { tabsGrouped, groupsTouched };
}

export async function groupTabByRules(
  tab: Browser.tabs.Tab,
  rules: TabGroupingRule[],
): Promise<boolean> {
  if (
    tab.id == null ||
    tab.pinned ||
    (tab.groupId != null && tab.groupId !== NO_GROUP_ID) ||
    !getDisplayDomain(tab)
  ) {
    return false;
  }

  const rule = rules.find((candidate) =>
    matchesRule(candidate, getMatchUrl(tab)),
  );

  if (!rule) {
    return false;
  }

  const currentGroups = await browser.tabGroups.query({ windowId: tab.windowId });
  const existingGroup = currentGroups.find((group) => group.title === rule.title);
  const groupId = await (browser.tabs.group(
    existingGroup
      ? { groupId: existingGroup.id, tabIds: tab.id }
      : { createProperties: { windowId: tab.windowId }, tabIds: tab.id },
  ) as Promise<number>);

  await (browser.tabGroups.update(groupId, {
    title: rule.title,
    color: rule.color,
    collapsed: false,
  }) as Promise<Browser.tabGroups.TabGroup | undefined>);

  return true;
}

export async function assignTabToGroup(
  tabId: number,
  groupId: number,
): Promise<void> {
  await (browser.tabs.group({ groupId, tabIds: tabId }) as Promise<number>);
}

function summarizeDomains(tabs: Browser.tabs.Tab[]): DomainSummary[] {
  const domains = new Map<string, DomainSummary>();

  for (const tab of tabs) {
    const domain = getDisplayDomain(tab);

    if (domain) {
      const existing = domains.get(domain);

      domains.set(domain, {
        domain,
        count: (existing?.count ?? 0) + 1,
        favIconUrl: existing?.favIconUrl ?? tab.favIconUrl,
      });
    }
  }

  return [...domains.values()].sort((a, b) => a.domain.localeCompare(b.domain));
}

function getMatchUrl(tab: Browser.tabs.Tab): string {
  return tab.pendingUrl || tab.url || '';
}

function getDisplayDomain(tab: Browser.tabs.Tab): string | undefined {
  const rawUrl = tab.pendingUrl || tab.url;

  if (!rawUrl) {
    return undefined;
  }

  try {
    const url = new URL(rawUrl);

    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return undefined;
    }

    return url.hostname.replace(/^www\./, '');
  } catch {
    return undefined;
  }
}

function toTabSummary(tab: Browser.tabs.Tab): TabSummary | undefined {
  if (tab.id == null) {
    return undefined;
  }

  const domain = getDisplayDomain(tab);

  if (!domain) {
    return undefined;
  }

  return {
    id: tab.id,
    windowId: tab.windowId,
    domain,
    title: tab.title || domain,
    favIconUrl: tab.favIconUrl,
  };
}

function isTabSummary(tab: TabSummary | undefined): tab is TabSummary {
  return tab != null;
}

function getRuleLabel(
  groupTitle: string | undefined,
  rules: TabGroupingRule[],
): string | undefined {
  if (!groupTitle) {
    return undefined;
  }

  const rule = rules.find((candidate) => candidate.title === groupTitle);

  if (!rule) {
    return undefined;
  }

  return rule.pattern;
}
