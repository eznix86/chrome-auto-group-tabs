import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
} from 'react';
import { browser } from 'wxt/browser';
import { GROUP_COLORS, createRule, type TabGroupingRule } from '@/utils/rules';
import { autoGroupEnabled, tabGroupingRules } from '@/utils/storage';
import {
  assignTabToGroup,
  getCurrentWindowSnapshot,
  groupTabsByRules,
  type DomainSummary,
  type GroupedTabsSummary,
  type TabSnapshot,
  type TabSummary,
} from '@/utils/tabs';

type View = 'tabs' | 'rules';

const emptySnapshot: TabSnapshot = {
  grouped: [],
  ungrouped: [],
  ignoredCount: 0,
};

function App() {
  const [view, setView] = useState<View>('tabs');
  const [rules, setRules] = useState<TabGroupingRule[]>([]);
  const [snapshot, setSnapshot] = useState<TabSnapshot>(emptySnapshot);
  const [autoGroup, setAutoGroup] = useState(true);
  const [groupedOpen, setGroupedOpen] = useState(true);
  const [ungroupedOpen, setUngroupedOpen] = useState(true);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const patternInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const groupedTabCount = useMemo(
    () =>
      snapshot.grouped.reduce((total, group) => total + group.tabs.length, 0),
    [snapshot.grouped],
  );
  const activeRuleCount = useMemo(
    () =>
      rules.filter((rule) => rule.enabled && rule.pattern.trim() && rule.title.trim())
        .length,
    [rules],
  );

  const refresh = useCallback(async () => {
    setError('');

    try {
      const [storedRules, storedAutoGroup] = await Promise.all([
        tabGroupingRules.getValue(),
        autoGroupEnabled.getValue(),
      ]);
      const currentSnapshot = await getCurrentWindowSnapshot(storedRules);

      setRules(storedRules);
      setAutoGroup(storedAutoGroup);
      setSnapshot(currentSnapshot);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to read tabs.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    let refreshTimer: number | undefined;
    const queueRefresh = () => {
      window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(() => {
        void refresh();
      }, 150);
    };

    browser.tabs.onCreated.addListener(queueRefresh);
    browser.tabs.onRemoved.addListener(queueRefresh);
    browser.tabs.onUpdated.addListener(queueRefresh);
    browser.tabs.onMoved.addListener(queueRefresh);
    browser.tabGroups.onCreated.addListener(queueRefresh);
    browser.tabGroups.onRemoved.addListener(queueRefresh);
    browser.tabGroups.onUpdated.addListener(queueRefresh);
    browser.tabGroups.onMoved.addListener(queueRefresh);

    return () => {
      window.clearTimeout(refreshTimer);
      browser.tabs.onCreated.removeListener(queueRefresh);
      browser.tabs.onRemoved.removeListener(queueRefresh);
      browser.tabs.onUpdated.removeListener(queueRefresh);
      browser.tabs.onMoved.removeListener(queueRefresh);
      browser.tabGroups.onCreated.removeListener(queueRefresh);
      browser.tabGroups.onRemoved.removeListener(queueRefresh);
      browser.tabGroups.onUpdated.removeListener(queueRefresh);
      browser.tabGroups.onMoved.removeListener(queueRefresh);
    };
  }, [refresh]);

  async function saveRules(nextRules: TabGroupingRule[]) {
    setRules(nextRules);
    await tabGroupingRules.setValue(nextRules);
  }

  async function toggleAutoGroup(nextValue: boolean) {
    setAutoGroup(nextValue);
    await autoGroupEnabled.setValue(nextValue);
  }

  async function updateRule(
    id: string,
    patch: Partial<TabGroupingRule>,
  ): Promise<void> {
    await saveRules(
      rules.map((rule) => (rule.id === id ? { ...rule, ...patch } : rule)),
    );
  }

  async function addRule(): Promise<void> {
    const rule = createRule();

    await saveRules([...rules, rule]);
    window.requestAnimationFrame(() => patternInputRefs.current[rule.id]?.focus());
  }

  async function deleteRule(id: string): Promise<void> {
    await saveRules(rules.filter((rule) => rule.id !== id));
  }

  async function cycleRuleColor(rule: TabGroupingRule): Promise<void> {
    const currentIndex = GROUP_COLORS.indexOf(rule.color);
    const nextColor = GROUP_COLORS[(currentIndex + 1) % GROUP_COLORS.length];

    await updateRule(rule.id, { color: nextColor });
  }

  async function applyRules(): Promise<void> {
    setBusy(true);
    setError('');
    setStatus('');

    try {
      const result = await groupTabsByRules(rules);
      setStatus(
        result.tabsGrouped === 0
          ? 'No matching ungrouped tabs.'
          : `Grouped ${result.tabsGrouped} tab${
              result.tabsGrouped === 1 ? '' : 's'
            }.`,
      );
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to group tabs.');
    } finally {
      setBusy(false);
    }
  }

  async function assignTab(tabId: number, groupId: number): Promise<void> {
    setBusy(true);
    setError('');
    setStatus('');

    try {
      await assignTabToGroup(tabId, groupId);
      setStatus('Tab assigned.');
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to assign tab.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="shell">
      <header className="header">
        <div className="title-row">
          <h1>Tab Groups</h1>
          <label className="auto-toggle">
            <span>Auto-group</span>
            <input
              type="checkbox"
              checked={autoGroup}
              onChange={(event) => toggleAutoGroup(event.currentTarget.checked)}
            />
            <span className="switch" />
          </label>
        </div>

        <nav className="view-tabs" aria-label="Panel views">
          <button
            type="button"
            className={view === 'tabs' ? 'active' : ''}
            onClick={() => setView('tabs')}
          >
            Tabs
          </button>
          <button
            type="button"
            className={view === 'rules' ? 'active' : ''}
            onClick={() => setView('rules')}
          >
            Rules
          </button>
        </nav>
      </header>

      {(status || error) && (
        <div className={error ? 'notice error' : 'notice'} role="status">
          {error || status}
        </div>
      )}

      {view === 'tabs' ? (
        <TabsView
          busy={busy}
          groupedOpen={groupedOpen}
          groupedTabCount={groupedTabCount}
          loading={loading}
          snapshot={snapshot}
          ungroupedOpen={ungroupedOpen}
          onApplyRules={applyRules}
          onAssignTab={assignTab}
          onRefresh={refresh}
          onToggleGrouped={() => setGroupedOpen((current) => !current)}
          onToggleUngrouped={() => setUngroupedOpen((current) => !current)}
        />
      ) : (
        <RulesView
          activeRuleCount={activeRuleCount}
          rules={rules}
          patternInputRefs={patternInputRefs}
          onAddRule={addRule}
          onCycleRuleColor={cycleRuleColor}
          onDeleteRule={deleteRule}
          onUpdateRule={updateRule}
        />
      )}

      {snapshot.ignoredCount > 0 && (
        <footer>{snapshot.ignoredCount} browser page skipped</footer>
      )}
    </main>
  );
}

function TabsView({
  busy,
  groupedOpen,
  groupedTabCount,
  loading,
  snapshot,
  ungroupedOpen,
  onApplyRules,
  onAssignTab,
  onRefresh,
  onToggleGrouped,
  onToggleUngrouped,
}: {
  busy: boolean;
  groupedOpen: boolean;
  groupedTabCount: number;
  loading: boolean;
  snapshot: TabSnapshot;
  ungroupedOpen: boolean;
  onApplyRules: () => void;
  onAssignTab: (tabId: number, groupId: number) => void;
  onRefresh: () => void;
  onToggleGrouped: () => void;
  onToggleUngrouped: () => void;
}) {
  return (
    <section className="view-panel">
      <CollapsibleTitle
        badge={`${groupedTabCount} ${groupedTabCount === 1 ? 'tab' : 'tabs'}`}
        open={groupedOpen}
        title="Grouped"
        onToggle={onToggleGrouped}
      />
      {groupedOpen &&
        (loading ? (
          <Placeholder label="Loading grouped tabs" />
        ) : snapshot.grouped.length > 0 ? (
          <div className="group-list">
            {snapshot.grouped.map((group) => (
              <GroupCard group={group} key={group.groupId} />
            ))}
          </div>
        ) : (
          <Placeholder label="No grouped tabs" />
        ))}

      <CollapsibleTitle
        badge={`${snapshot.ungrouped.length} ${
          snapshot.ungrouped.length === 1 ? 'tab' : 'tabs'
        }`}
        open={ungroupedOpen}
        title="Ungrouped"
        onToggle={onToggleUngrouped}
      />
      {ungroupedOpen &&
        (loading ? (
          <Placeholder label="Loading ungrouped tabs" />
        ) : snapshot.ungrouped.length > 0 ? (
          <div className="tab-list">
            {snapshot.ungrouped.map((tab) => (
              <UngroupedTabRow
                groups={snapshot.grouped}
                key={tab.id}
                tab={tab}
                onAssignTab={onAssignTab}
              />
            ))}
          </div>
        ) : (
          <Placeholder label="No ungrouped tabs" />
        ))}

      <div className="action-bar">
        <button
          type="button"
          className="primary"
          disabled={busy || loading}
          onClick={onApplyRules}
        >
          {busy ? 'Grouping' : 'Group ungrouped tabs'}
        </button>
        <button type="button" className="secondary" disabled={busy} onClick={onRefresh}>
          Refresh
        </button>
      </div>
    </section>
  );
}

function RulesView({
  activeRuleCount,
  rules,
  patternInputRefs,
  onAddRule,
  onCycleRuleColor,
  onDeleteRule,
  onUpdateRule,
}: {
  activeRuleCount: number;
  rules: TabGroupingRule[];
  patternInputRefs: MutableRefObject<Record<string, HTMLInputElement | null>>;
  onAddRule: () => void;
  onCycleRuleColor: (rule: TabGroupingRule) => void;
  onDeleteRule: (id: string) => void;
  onUpdateRule: (id: string, patch: Partial<TabGroupingRule>) => void;
}) {
  return (
    <section className="view-panel rules-view">
      <div className="rules-summary">
        <span>{activeRuleCount} active</span>
      </div>

      <div className="rules-grid header-row" aria-hidden="true">
        <span>Pattern</span>
        <span>Group</span>
        <span>Color</span>
        <span />
      </div>

      <div className="rules-list">
        {rules.map((rule) => (
          <div className="rules-grid rule-line" key={rule.id}>
            <label className="mini-toggle">
              <input
                type="checkbox"
                checked={rule.enabled}
                onChange={(event) =>
                  onUpdateRule(rule.id, { enabled: event.currentTarget.checked })
                }
              />
              <span />
            </label>

            <input
              ref={(element) => {
                patternInputRefs.current[rule.id] = element;
              }}
              aria-label="URL pattern"
              className="pattern-input"
              value={rule.pattern}
              placeholder="url regex"
              onChange={(event) =>
                onUpdateRule(rule.id, {
                  pattern: event.currentTarget.value,
                  matchType: 'regex',
                })
              }
            />

            <input
              aria-label="Group name"
              value={rule.title}
              placeholder="group"
              onChange={(event) =>
                onUpdateRule(rule.id, { title: event.currentTarget.value })
              }
            />

            <button
              type="button"
              className={`color-dot ${rule.color}`}
              aria-label={`Change ${rule.title || 'rule'} color`}
              title={rule.color}
              onClick={() => onCycleRuleColor(rule)}
            />

            <button
              type="button"
              className="delete-rule"
              aria-label={`Delete ${rule.title || 'rule'}`}
              onClick={() => onDeleteRule(rule.id)}
            >
              x
            </button>
          </div>
        ))}
      </div>

      <button type="button" className="add-rule" onClick={onAddRule}>
        + Add rule
      </button>
    </section>
  );
}

function GroupCard({ group }: { group: GroupedTabsSummary }) {
  return (
    <article className={`group-card ${group.color}`}>
      <div className="group-card-head">
        <h2>{group.title}</h2>
        {group.matchedBy && <span>matched by {group.matchedBy}</span>}
      </div>
      <DomainChips domains={group.domains} />
    </article>
  );
}

function DomainChips({ domains }: { domains: DomainSummary[] }) {
  return (
    <div className="chip-list">
      {domains.map((item) => (
        <span className="domain-chip" key={item.domain}>
          <Favicon alt="" src={item.favIconUrl} />
          <span>{item.domain}</span>
          {item.count > 1 && <strong>x{item.count}</strong>}
        </span>
      ))}
    </div>
  );
}

function UngroupedTabRow({
  groups,
  tab,
  onAssignTab,
}: {
  groups: GroupedTabsSummary[];
  tab: TabSummary;
  onAssignTab: (tabId: number, groupId: number) => void;
}) {
  return (
    <div className="tab-row">
      <Favicon alt="" src={tab.favIconUrl} />
      <span title={tab.title}>{tab.domain}</span>
      <select
        aria-label={`Assign ${tab.domain} to group`}
        defaultValue=""
        disabled={groups.length === 0}
        onChange={(event) => {
          const groupId = Number(event.currentTarget.value);

          if (Number.isFinite(groupId)) {
            onAssignTab(tab.id, groupId);
            event.currentTarget.value = '';
          }
        }}
      >
        <option value="" disabled>
          Assign
        </option>
        {groups.map((group) => (
          <option key={group.groupId} value={group.groupId}>
            {group.title}
          </option>
        ))}
      </select>
    </div>
  );
}

function CollapsibleTitle({
  badge,
  open,
  title,
  onToggle,
}: {
  badge: string;
  open: boolean;
  title: string;
  onToggle: () => void;
}) {
  return (
    <button type="button" className="section-toggle" onClick={onToggle}>
      <span className={open ? 'chevron open' : 'chevron'} />
      <strong>{title}</strong>
      <em>{badge}</em>
    </button>
  );
}

function Favicon({ alt, src }: { alt: string; src?: string }) {
  if (!src) {
    return <span className="favicon fallback" />;
  }

  return <img className="favicon" src={src} alt={alt} />;
}

function Placeholder({ label }: { label: string }) {
  return <div className="placeholder">{label}</div>;
}

export default App;
