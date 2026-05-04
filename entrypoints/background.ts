import { browser, type Browser } from 'wxt/browser';
import { autoGroupEnabled, tabGroupingRules } from '@/utils/storage';
import { groupTabByRules } from '@/utils/tabs';

export default defineBackground(() => {
  browser.sidePanel
    ?.setPanelBehavior({ openPanelOnActionClick: true })
    .catch((error) => {
      console.error('Unable to enable side panel action click.', error);
    });

  browser.tabs.onCreated.addListener((tab) => {
    scheduleTabGrouping(tab.id, tab);
  });

  browser.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    if (changeInfo.url || changeInfo.status === 'complete') {
      scheduleTabGrouping(tabId, tab);
    }
  });
});

function scheduleTabGrouping(tabId?: number, tab?: Browser.tabs.Tab): void {
  if (tabId == null) {
    return;
  }

  void groupTab(tabId, tab);
}

async function groupTab(tabId: number, tab?: Browser.tabs.Tab): Promise<void> {
  try {
    if (!(await autoGroupEnabled.getValue())) {
      return;
    }

    const latestTab = tab?.url || tab?.pendingUrl ? tab : await browser.tabs.get(tabId);
    const rules = await tabGroupingRules.getValue();

    await groupTabByRules(latestTab, rules);
  } catch (error) {
    console.error('Unable to auto-group tab.', error);
  }
}
