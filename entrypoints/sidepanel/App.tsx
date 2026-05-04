import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
} from 'react';
import { ChevronRight, Plus, RefreshCw, X } from 'lucide-react';
import { browser } from 'wxt/browser';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import {
  TAB_GROUP_COLOR_HEX,
  type TabGroupColor,
  createRule,
  getClosestTabGroupColor,
  type TabGroupingRule,
} from '@/utils/rules';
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

const groupBorderClasses: Record<string, string> = {
  grey: 'border-l-slate-400',
  blue: 'border-l-blue-500',
  red: 'border-l-red-500',
  yellow: 'border-l-yellow-400',
  green: 'border-l-green-600',
  pink: 'border-l-pink-500',
  purple: 'border-l-purple-500',
  cyan: 'border-l-cyan-500',
  orange: 'border-l-orange-500',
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
    <main className="dark min-h-screen w-full min-w-80 bg-background p-3 text-foreground">
      <div className="flex flex-col gap-3">
        <header className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <h1 className="text-xl font-semibold tracking-tight">Tab Groups</h1>
            <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
              <span>Auto-group</span>
              <Switch
                checked={autoGroup}
                onCheckedChange={toggleAutoGroup}
                size="default"
              />
            </div>
          </div>

          <Tabs
            value={view}
            onValueChange={(nextView) => setView(nextView as View)}
          >
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="tabs">Tabs</TabsTrigger>
              <TabsTrigger value="rules">Rules</TabsTrigger>
            </TabsList>
            <TabsContent className="sr-only" value="tabs" />
            <TabsContent className="sr-only" value="rules" />
          </Tabs>
        </header>

        {(status || error) && (
          <div
            className={cn(
              'rounded-lg border px-3 py-2 text-xs',
              error
                ? 'border-destructive/40 bg-destructive/15 text-destructive dark:border-destructive/50 dark:bg-destructive/20 dark:text-red-200'
                : 'border-border bg-card text-card-foreground shadow-sm',
            )}
            role="status"
          >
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
            onToggleGrouped={setGroupedOpen}
            onToggleUngrouped={setUngroupedOpen}
          />
        ) : (
          <RulesView
          activeRuleCount={activeRuleCount}
          rules={rules}
          patternInputRefs={patternInputRefs}
          onAddRule={addRule}
          onDeleteRule={deleteRule}
          onUpdateRule={updateRule}
        />
        )}

        {snapshot.ignoredCount > 0 && (
          <footer className="border-t pt-2 text-xs text-muted-foreground">
            {snapshot.ignoredCount} browser page skipped
          </footer>
        )}
      </div>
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
  onToggleGrouped: (open: boolean) => void;
  onToggleUngrouped: (open: boolean) => void;
}) {
  return (
    <section className="flex flex-col gap-3">
      <Collapsible open={groupedOpen} onOpenChange={onToggleGrouped}>
        <SectionTrigger
          badge={`${groupedTabCount} ${groupedTabCount === 1 ? 'tab' : 'tabs'}`}
          open={groupedOpen}
          title="Grouped"
        />
        <CollapsibleContent className="pt-2">
          {loading ? (
            <Placeholder label="Loading grouped tabs" />
          ) : snapshot.grouped.length > 0 ? (
            <div className="flex flex-col gap-2">
              {snapshot.grouped.map((group) => (
                <GroupCard group={group} key={group.groupId} />
              ))}
            </div>
          ) : (
            <Placeholder label="No grouped tabs" />
          )}
        </CollapsibleContent>
      </Collapsible>

      <Collapsible open={ungroupedOpen} onOpenChange={onToggleUngrouped}>
        <SectionTrigger
          badge={`${snapshot.ungrouped.length} ${
            snapshot.ungrouped.length === 1 ? 'tab' : 'tabs'
          }`}
          open={ungroupedOpen}
          title="Ungrouped"
        />
        <CollapsibleContent className="pt-2">
          {loading ? (
            <Placeholder label="Loading ungrouped tabs" />
          ) : snapshot.ungrouped.length > 0 ? (
            <div className="flex flex-col gap-2">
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
          )}
        </CollapsibleContent>
      </Collapsible>

      <div className="grid grid-cols-[minmax(0,1fr)_6.5rem] gap-2 pt-1">
        <Button disabled={busy || loading} onClick={onApplyRules}>
          {busy ? 'Grouping' : 'Group ungrouped tabs'}
        </Button>
        <Button disabled={busy} variant="outline" onClick={onRefresh}>
          <RefreshCw />
          Refresh
        </Button>
      </div>
    </section>
  );
}

function RulesView({
  activeRuleCount,
  rules,
  patternInputRefs,
  onAddRule,
  onDeleteRule,
  onUpdateRule,
}: {
  activeRuleCount: number;
  rules: TabGroupingRule[];
  patternInputRefs: MutableRefObject<Record<string, HTMLInputElement | null>>;
  onAddRule: () => void;
  onDeleteRule: (id: string) => void;
  onUpdateRule: (id: string, patch: Partial<TabGroupingRule>) => void;
}) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-muted-foreground">Rules</span>
        <Badge variant="secondary">{activeRuleCount} active</Badge>
      </div>

      <div className="grid grid-cols-[2rem_minmax(0,1fr)_minmax(4.5rem,0.6fr)_2rem_2rem] items-center gap-2 px-1 text-[0.65rem] font-medium uppercase text-muted-foreground">
        <span />
        <span>Pattern</span>
        <span>Group</span>
        <span>Color</span>
        <span />
      </div>

      <div className="flex flex-col gap-2">
        {rules.map((rule) => (
          <div
            className="grid min-h-11 grid-cols-[2rem_minmax(0,1fr)_minmax(4.5rem,0.6fr)_2rem_2rem] items-center gap-2 rounded-lg border bg-card p-2"
            key={rule.id}
          >
            <Switch
              checked={rule.enabled}
              size="sm"
              onCheckedChange={(enabled) => onUpdateRule(rule.id, { enabled })}
            />

            <Input
              ref={(element) => {
                patternInputRefs.current[rule.id] = element;
              }}
              aria-label="URL pattern"
              className="font-mono text-xs"
              value={rule.pattern}
              placeholder="url regex"
              onChange={(event) =>
                onUpdateRule(rule.id, {
                  pattern: event.currentTarget.value,
                })
              }
            />

            <Input
              aria-label="Group name"
              className="text-xs"
              value={rule.title}
              placeholder="group"
              onChange={(event) =>
                onUpdateRule(rule.id, { title: event.currentTarget.value })
              }
            />

            <Input
              aria-label={`Pick ${rule.title || 'rule'} color`}
              className="size-8 cursor-pointer rounded-lg p-1"
              title={rule.color}
              type="color"
              value={TAB_GROUP_COLOR_HEX[rule.color]}
              onChange={(event) =>
                onUpdateRule(rule.id, {
                  color: getClosestTabGroupColor(event.currentTarget.value),
                })
              }
            />

            <Button
              aria-label={`Delete ${rule.title || 'rule'}`}
              className="text-destructive"
              size="icon-sm"
              type="button"
              variant="ghost"
              onClick={() => onDeleteRule(rule.id)}
            >
              <X />
            </Button>
          </div>
        ))}
      </div>

      <Button variant="outline" onClick={onAddRule}>
        <Plus />
        Add rule
      </Button>
    </section>
  );
}

function GroupCard({ group }: { group: GroupedTabsSummary }) {
  return (
    <article
      className={cn(
        'rounded-lg border border-l-4 bg-card p-3 text-card-foreground shadow-sm',
        groupBorderClasses[group.color] ?? groupBorderClasses.grey,
      )}
    >
      <div className="mb-2 flex items-center">
        <h2 className="truncate text-sm font-semibold">{group.title}</h2>
      </div>
      <DomainChips domains={group.domains} />
    </article>
  );
}

function DomainChips({ domains }: { domains: DomainSummary[] }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {domains.map((item) => (
        <Badge className="max-w-full gap-1.5" variant="outline" key={item.domain}>
          <Favicon alt="" src={item.favIconUrl} />
          <span className="max-w-36 truncate">{item.domain}</span>
          {item.count > 1 && <strong className="text-muted-foreground">x{item.count}</strong>}
        </Badge>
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
    <div className="grid min-h-11 grid-cols-[1.125rem_minmax(0,1fr)_6.5rem] items-center gap-2 rounded-lg border bg-card p-2 text-card-foreground">
      <Favicon alt="" src={tab.favIconUrl} />
      <span className="truncate text-sm font-medium" title={tab.title}>
        {tab.domain}
      </span>
      <Select
        disabled={groups.length === 0}
        value={null}
        onValueChange={(value) => {
          const groupId = Number(value);

          if (Number.isFinite(groupId)) {
            onAssignTab(tab.id, groupId);
          }
        }}
      >
        <SelectTrigger
          aria-label={`Assign ${tab.domain} to group`}
          className="w-full"
          size="sm"
        >
          <SelectValue placeholder="Assign" />
        </SelectTrigger>
        <SelectContent>
          {groups.map((group) => (
            <SelectItem key={group.groupId} value={String(group.groupId)}>
              {group.title}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function SectionTrigger({
  badge,
  open,
  title,
}: {
  badge: string;
  open: boolean;
  title: string;
}) {
  return (
    <CollapsibleTrigger className="flex h-9 w-full items-center gap-2 border-b text-left">
      <ChevronRight
        className={cn('size-4 text-muted-foreground transition-transform', open && 'rotate-90')}
      />
      <strong className="flex-1 text-xs font-semibold uppercase tracking-wide">
        {title}
      </strong>
      <Badge variant="secondary">{badge}</Badge>
    </CollapsibleTrigger>
  );
}

function Favicon({ alt, src }: { alt: string; src?: string }) {
  if (!src) {
    return (
      <span className="inline-block size-4 shrink-0 rounded-sm border bg-muted" />
    );
  }

  return <img className="size-4 shrink-0 rounded-sm" src={src} alt={alt} />;
}

function Placeholder({ label }: { label: string }) {
  return (
    <div className="rounded-lg border border-dashed bg-muted/30 px-3 py-4 text-sm text-muted-foreground">
      {label}
    </div>
  );
}

export default App;
