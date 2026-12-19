'use strict';

// Serialized into the isolated preload world. Keep this function self-contained.
function localize(window, dictionary) {
  if (window.top !== window || window.__AG_LOCAL_ZH__) return;
  if ((window.location.protocol !== 'https:' && window.location.protocol !== 'http:') || window.location.hostname !== '127.0.0.1') return;
  window.__AG_LOCAL_ZH__ = true;
  const document = window.document;
  const protectedSelector = [
    'script', 'style', 'noscript', 'pre', 'code', 'svg', 'canvas', 'iframe',
    'textarea', '[contenteditable]:not([contenteditable="false"])', '[role="textbox"]',
    '.monaco-editor', '.xterm', '.terminal', '.view-lines', '.hljs',
    '.markdown', '.markdown-body', '.prose', '[data-message-id]', '[data-message-author-role]',
    '[data-conversation-id]', '[data-session-id]', '[data-thread-id]',
    '[data-project-id]', '[data-workspace-id]', '[data-local-zh="off"]'
  ].join(',');
  // Deliberately exclude generic div/span/body text: it may be a conversation or filename.
  const controls = 'button,[role="button"],[role="menuitem"],[role="menuitemradio"],[role="tab"],[role="tooltip"],label,option,[role="option"],[data-mention-menu],[data-testid="side-question-tab-empty"],[data-testid="agent-browser-cross-window-banner"],[data-testid="model-selector-panel"],[data-testid="agent-input-box"] p.pointer-events-none,[role="menu"] .select-none,[data-testid="inline-permission-unsandboxed-warning"],[data-testid="customize-sidebar-modal"],[data-testid="remote-automation-chat-card"],[data-testid="chat-automation-card"],[data-testid="voice-dock"],[data-testid="url-security-chrome-import"],[data-testid="computer-app-policies"],[data-testid="context-usage-panel"],[data-testid="webview-download-drawer"],[data-testid="home-migrate-card"],[data-testid="live-browser-point-to-prompt-notice"],[data-testid="webview-picked-element-actions"],[data-testid="plugin-updates-popover"],[data-testid="rc-pairing-modal"],[data-testid="rc-status-popover"],[data-testid="dictation-native-audio-prompt"],[data-testid="computer-browser-use-prompt"],[data-testid="custom-mcp-server-form"],h1,h2,h3,h4,h5,h6,[role="heading"],a,[role="radio"],[role="checkbox"],[role="switch"],summary,[data-testid="ssh-machine-switcher-status"]';
  const panels = new WeakSet();
  let settingsPanel = null;
  const navigation = new Set([
    'New Conversation', 'Conversation History', 'Scheduled Tasks', 'Install IDE', 'Provide Feedback',
    'Subagents', 'Background Tasks', 'Artifacts', 'Files Changed', 'Terminals',
    'Skills & Customizations', 'Active Workspace'
  ]);
  // A settings modal may be built entirely from divs, without ARIA roles.
  // Recognize a concrete combination of settings navigation and content, never body.
  function discoverPanels() {
    if (settingsPanel?.isConnected) return;
    const modal = document.querySelector('.settings-modal-container, .agy-dialog, [data-testid^="settings-nav-item-"]');
    if (modal) {
      let root = modal.closest('.settings-modal-container, .agy-dialog') || modal.parentElement;
      while (root && root.parentElement && root.parentElement !== document.body && !root.matches('.settings-modal-container, .agy-dialog')) {
        root = root.parentElement;
      }
      if (root && root !== document.body && root !== document.documentElement) {
        panels.add(root);
        settingsPanel = root;
        return;
      }
    }
    const walker = document.createTreeWalker(document.body || document.documentElement, 4);
    const anchors = [
      'Configure agent execution, queued message delivery, and permissions.',
      '配置智能体执行、排队消息发送和权限。'
    ];
    let text;
    while ((text = walker.nextNode())) {
      const value = text.nodeValue.trim();
      const navigationAnchor = value === 'Settings' || value === dictionary.Settings;
      if ((!anchors.includes(value) && !navigationAnchor) || !eligible(text.parentElement)) continue;
      for (let parent = text.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
        const content = parent.textContent;
        if (['Preferences', 'Permissions', 'Application', 'Customizations', 'Browser', 'Appearance', 'Models'].some(key =>
          content.includes(key) || (dictionary[key] && content.includes(dictionary[key])))) {
          const panel = navigationAnchor ? parent.parentElement : parent;
          if (panel && panel !== document.body && panel !== document.documentElement) {
            panels.add(panel);
            settingsPanel = panel;
            return;
          }
          break;
        }
      }
    }
  }
  function inPanel(element) {
    for (let parent = element; parent; parent = parent.parentElement) {
      if (panels.has(parent)) return true;
      if (parent.matches('dialog,[role="dialog"],[aria-modal="true"],.settings-modal-container,[class*="settings-modal"],.agy-dialog')) return true;
    }
    return false;
  }
  const attributes = ['title', 'aria-label', 'aria-description', 'placeholder'];
  const eligible = element => element && !element.closest(protectedSelector);
  function translate(value) {
    const key = value.trim().replace(/\s+/g, ' ');
    if (Object.hasOwn(dictionary, key)) {
      return value.replace(/\S[\s\S]*\S|\S/, dictionary[key]);
    }
    const breakdownMatch = key.match(/^Show\s+(\d+)\s+breakdowns?$/i);
    if (breakdownMatch) return value.replace(/\S[\s\S]*\S|\S/, `查看 ${breakdownMatch[1]} 项明细`);
    const hideBreakdownMatch = key.match(/^Hide\s+(\d+)\s+breakdowns?$/i);
    if (hideBreakdownMatch) return value.replace(/\S[\s\S]*\S|\S/, `收起 ${hideBreakdownMatch[1]} 项明细`);
    const toolsMatch = key.match(/^(\d+)\s+tools?$/i);
    if (toolsMatch) return value.replace(/\S[\s\S]*\S|\S/, `${toolsMatch[1]} 个工具`);
    const demotedMatch = key.match(/^(\d+)\s+demoted$/i);
    if (demotedMatch) return value.replace(/\S[\s\S]*\S|\S/, `${demotedMatch[1]} 项已降级`);
    const excludedMatch = key.match(/^(\d+)\s+excluded$/i);
    if (excludedMatch) return value.replace(/\S[\s\S]*\S|\S/, `${excludedMatch[1]} 项已排除`);
    const toolsExcludedMatch = key.match(/^(\d+)\s+tools?\s+excluded$/i);
    if (toolsExcludedMatch) return value.replace(/\S[\s\S]*\S|\S/, `${toolsExcludedMatch[1]} 个工具已排除`);
    const sideQuestionsMatch = key.match(/^(\d+)\s+Side\s+Questions?$/i);
    if (sideQuestionsMatch) return value.replace(/\S[\s\S]*\S|\S/, `${sideQuestionsMatch[1]} 个副问题`);
    const viewSideQuestionsMatch = key.match(/^View\s+(\d+)\s+side\s+questions?$/i);
    if (viewSideQuestionsMatch) return value.replace(/\S[\s\S]*\S|\S/, `查看 ${viewSideQuestionsMatch[1]} 个副问题`);
    const viewHelpAndSideMatch = key.match(/^View\s+(\d+)\s+help(?:\s+items?)?\s+and\s+(\d+)\s+side\s+questions?$/i);
    if (viewHelpAndSideMatch) return value.replace(/\S[\s\S]*\S|\S/, `查看 ${viewHelpAndSideMatch[1]} 项求助与 ${viewHelpAndSideMatch[2]} 个副问题`);
    const outsideMatch = key.match(/^Settings for conversations outside of (.+)\.?$/i);
    if (outsideMatch) {
      const scope = outsideMatch[1].replace(/projects?/i, '项目').replace(/workspaces?/i, '工作区');
      return value.replace(/\S[\s\S]*\S|\S/, `${scope}外部会话的设置。`);
    }
    const sshConnectingMatch = key.match(/^Connecting\s+to\s+(.+?)(?:\u2026|\.\.\.)$/i);
    if (sshConnectingMatch) return value.replace(/\S[\s\S]*\S|\S/, `正在连接到 ${sshConnectingMatch[1]}…`);
    const sshFailedHostMatch = key.match(/^Couldn't\s+connect\s+to\s+(.+)$/i);
    if (sshFailedHostMatch) return value.replace(/\S[\s\S]*\S|\S/, `无法连接到 ${sshFailedHostMatch[1]}`);
    const sshConfigGroupMatch = key.match(/^SSH\s+Config\s+\((.+)\)$/);
    if (sshConfigGroupMatch) return value.replace(/\S[\s\S]*\S|\S/, `SSH 配置 (${sshConfigGroupMatch[1]})`);
    const sshConfigLineMatch = key.match(/^SSH\s+config:\s+(.+)$/i);
    if (sshConfigLineMatch) return value.replace(/\S[\s\S]*\S|\S/, `SSH 配置：${sshConfigLineMatch[1]}`);
    const hiddenHostsMatch = key.match(/^(\d+)\s+hidden\s+hosts?$/i);
    if (hiddenHostsMatch) return value.replace(/\S[\s\S]*\S|\S/, `${hiddenHostsMatch[1]} 个已隐藏主机`);
    const removeRecentMatch = key.match(/^Remove\s+(.+)\s+from\s+Recent$/);
    if (removeRecentMatch) return value.replace(/\S[\s\S]*\S|\S/, `从最近记录中移除 ${removeRecentMatch[1]}`);
    const hideHostMatch = key.match(/^Hide\s+(.+)\s+from\s+this\s+list$/);
    if (hideHostMatch) return value.replace(/\S[\s\S]*\S|\S/, `从此列表中隐藏 ${hideHostMatch[1]}`);
    const showHostMatch = key.match(/^Show\s+(.+)\s+in\s+the\s+list\s+again$/);
    if (showHostMatch) return value.replace(/\S[\s\S]*\S|\S/, `重新在列表中显示 ${showHostMatch[1]}`);
    const sshConnectedMatch = key.match(/^Connected\s+to\s+(.+)$/);
    if (sshConnectedMatch) return value.replace(/\S[\s\S]*\S|\S/, `已连接到 ${sshConnectedMatch[1]}`);
    const sshNoticeMatch = key.match(/^This\s+window's\s+agents,\s+files,\s+and\s+terminals\s+are\s+on\s+(.+)\.$/);
    if (sshNoticeMatch) return value.replace(/\S[\s\S]*\S|\S/, `此窗口的智能体、文件和终端均位于 ${sshNoticeMatch[1]}。`);
    const micDeniedHostMatch = key.match(/^Microphone\s+access\s+for\s+(.+)\s+was\s+denied\.\s+Quit\s+and\s+reopen\s+the\s+app\s+to\s+be\s+asked\s+again\.$/);
    if (micDeniedHostMatch) return value.replace(/\S[\s\S]*\S|\S/, `对 ${micDeniedHostMatch[1]} 的麦克风访问已被拒绝。请退出并重新打开应用以重新请求授权。`);
    const micNotAllowedHostMatch = key.match(/^Microphone\s+access\s+for\s+(.+)\s+wasn't\s+allowed\.$/);
    if (micNotAllowedHostMatch) return value.replace(/\S[\s\S]*\S|\S/, `未允许 ${micNotAllowedHostMatch[1]} 访问麦克风。`);
    const searchingAsMatch = key.match(/^Searching\s+as\s+(.+)$/);
    if (searchingAsMatch) return value.replace(/\S[\s\S]*\S|\S/, `正在以 ${searchingAsMatch[1]} 身份搜索`);
    const unavailableTriggerMatch = key.match(/^(@\S+)\s+is\s+currently\s+unavailable$/);
    if (unavailableTriggerMatch) return value.replace(/\S[\s\S]*\S|\S/, `${unavailableTriggerMatch[1]} 当前不可用`);
    const unableSearchTriggerMatch = key.match(/^Unable\s+to\s+search\s+(@\S+)$/);
    if (unableSearchTriggerMatch) return value.replace(/\S[\s\S]*\S|\S/, `无法搜索 ${unableSearchTriggerMatch[1]}`);
    const signInToPluginMatch = key.match(/^Sign\s+in\s+to\s+(.+)$/);
    if (signInToPluginMatch) return value.replace(/\S[\s\S]*\S|\S/, `登录到 ${signInToPluginMatch[1]}`);
    const reconnectPluginMatch = key.match(/^Reconnect\s+(.+)$/);
    if (reconnectPluginMatch) return value.replace(/\S[\s\S]*\S|\S/, `重新连接 ${reconnectPluginMatch[1]}`);
    const availableCreditsMatch = key.match(/^Available\s+AI\s+Credits:\s*(.+)$/i);
    if (availableCreditsMatch) return value.replace(/\S[\s\S]*\S|\S/, `可用 AI 积分：${availableCreditsMatch[1]}`);
    const yourPlanMatch = key.match(/^Your\s+Plan:\s*(.+)$/i);
    if (yourPlanMatch) return value.replace(/\S[\s\S]*\S|\S/, `当前方案：${yourPlanMatch[1]}`);
    const manageAppSettingsMatch = key.match(/^Manage\s+(.+?)\s+app\s+settings\.$/i);
    if (manageAppSettingsMatch) return value.replace(/\S[\s\S]*\S|\S/, `管理 ${manageAppSettingsMatch[1]} 应用设置。`);
    const resumeCommentDraftsMatch = key.match(/^Resume\s+(\d+)\s+comment\s+drafts?$/i);
    if (resumeCommentDraftsMatch) return value.replace(/\S[\s\S]*\S|\S/, `恢复 ${resumeCommentDraftsMatch[1]} 条评论草稿`);
    const modelsSelectedMatch = key.match(/^(\d+)\s+models\s+selected$/i);
    if (modelsSelectedMatch) return value.replace(/\S[\s\S]*\S|\S/, `已选择 ${modelsSelectedMatch[1]} 个模型`);
    const pctLeftMatch = key.match(/^(\d+(?:\.\d+)?)%\s+left$/i);
    if (pctLeftMatch) return value.replace(/\S[\s\S]*\S|\S/, `${pctLeftMatch[1]}% 剩余`);
    const resetsInMatch = key.match(/^Resets\s+in\s+(.+)$/i);
    if (resetsInMatch) {
      const span = resetsInMatch[1] === '<1m' ? '不足 1 分钟' : resetsInMatch[1];
      return value.replace(/\S[\s\S]*\S|\S/, `${span}后重置`);
    }
    const quotaDetailResetMatch = key.match(/^(.+?),\s*resets\s+in\s+(.+)$/i);
    if (quotaDetailResetMatch) {
      const prefixKey = quotaDetailResetMatch[1].trim();
      const prefix = Object.hasOwn(dictionary, prefixKey) ? dictionary[prefixKey] : prefixKey;
      const span = quotaDetailResetMatch[2] === '<1m' ? '不足 1 分钟' : quotaDetailResetMatch[2];
      return value.replace(/\S[\s\S]*\S|\S/, `${prefix}，${span}后重置`);
    }
    const offloadOrchestratorMatch = key.match(/^(.+?)\s+that\s+may\s+offload\s+routine\s+steps\s+to\s+(.+?)\.\s+Same\s+(.+?)-level\s+quality,\s+fewer\s+tokens\s+used\.$/i);
    if (offloadOrchestratorMatch) {
      return value.replace(/\S[\s\S]*\S|\S/, `可将常规步骤分流给 ${offloadOrchestratorMatch[2]} 处理的 ${offloadOrchestratorMatch[1]} 编排器，兼顾同级质量与更低 Token 消耗。`);
    }
    const addBundleMatch = key.match(/^Add\s+bundle\s+(.+)$/);
    if (addBundleMatch) return value.replace(/\S[\s\S]*\S|\S/, `添加插件包 ${addBundleMatch[1]}`);
    const addingPluginsFromMatch = key.match(/^Adding\s+plugins\s+from\s+(.+)$/);
    if (addingPluginsFromMatch) return value.replace(/\S[\s\S]*\S|\S/, `正在从 ${addingPluginsFromMatch[1]} 添加插件`);
    const bundleSingleCautionMatch = key.match(/^This\s+plugin\s+in\s+(.+?)\s+may\s+have\s+looser\s+code\s+review\.\s+Review\s+its\s+contents\s+before\s+adding\s+the\s+bundle\.$/);
    if (bundleSingleCautionMatch) return value.replace(/\S[\s\S]*\S|\S/, `${bundleSingleCautionMatch[1]} 中的此插件代码审查可能较宽松，添加插件包前请先查看其内容。`);
    const bundleMultiCautionMatch = key.match(/^These\s+plugins\s+in\s+(.+?)\s+may\s+have\s+looser\s+code\s+review\.\s+Review\s+their\s+contents\s+before\s+adding\s+the\s+bundle\.$/);
    if (bundleMultiCautionMatch) return value.replace(/\S[\s\S]*\S|\S/, `${bundleMultiCautionMatch[1]} 中的这些插件代码审查可能较宽松，添加插件包前请先查看其内容。`);
    const selectSidebarItemMatch = key.match(/^Select\s+Sidebar\s+Item\s+(\d+)$/i);
    if (selectSidebarItemMatch) return value.replace(/\S[\s\S]*\S|\S/, `选择侧边栏第 ${selectSidebarItemMatch[1]} 项`);
    const heyBuildMatch = key.match(/^Hey\s+(.+?),\s+what\s+should\s+we\s+build\s+today\?$/i);
    if (heyBuildMatch) return value.replace(/\S[\s\S]*\S|\S/, `你好 ${heyBuildMatch[1]}，今天一起构建些什么？`);
    const welcomeBackMatch = key.match(/^Welcome\s+back,\s+(.+?)\.\s+Where\s+should\s+we\s+pick\s+up\?$/i);
    if (welcomeBackMatch) return value.replace(/\S[\s\S]*\S|\S/, `欢迎回来，${welcomeBackMatch[1]}。我们从哪里继续？`);
    const goodToSeeMatch = key.match(/^Good\s+to\s+see\s+you,\s+(.+?)\.\s+What's\s+next\?$/i);
    if (goodToSeeMatch) return value.replace(/\S[\s\S]*\S|\S/, `很高兴见到你，${goodToSeeMatch[1]}。接下来做什么？`);
    const workLocallyMatch = key.match(/^Work\s+locally\s+on\s+(.+)$/i);
    if (workLocallyMatch) return value.replace(/\S[\s\S]*\S|\S/, `在本地处理 ${workLocallyMatch[1]}`);
    const agentRunsMatch = key.match(/^Where\s+the\s+agent\s+runs,\s+current:\s+(.+)$/i);
    if (agentRunsMatch) return value.replace(/\S[\s\S]*\S|\S/, `智能体运行位置，当前：${agentRunsMatch[1]}`);
    const selectEnvMatch = key.match(/^Select\s+Environment\s*\((.+)\)$/i);
    if (selectEnvMatch) return value.replace(/\S[\s\S]*\S|\S/, `选择环境 (${selectEnvMatch[1]})`);
    const importChromeMatch = key.match(/^Import\s+cookies\s+from\s+Chrome\s*\((.+)\)$/i);
    if (importChromeMatch) return value.replace(/\S[\s\S]*\S|\S/, `从 Chrome 导入 Cookie (${importChromeMatch[1]})`);
    const failedImportChromeMatch = key.match(/^Could\s+not\s+import\s+cookies\s+for\s+(.+?)\.?$/i);
    if (failedImportChromeMatch) return value.replace(/\S[\s\S]*\S|\S/, `无法导入 ${failedImportChromeMatch[1]} 的 Cookie。`);
    const showMoreMatch = key.match(/^Show\s+(\d+)\s+More$/i);
    if (showMoreMatch) return value.replace(/\S[\s\S]*\S|\S/, `显示其余 ${showMoreMatch[1]} 条`);
    const pctUsedMatch = key.match(/^(\d+)%\s+used$/i);
    if (pctUsedMatch) return value.replace(/\S[\s\S]*\S|\S/, `已用 ${pctUsedMatch[1]}%`);
    return value;
  }
  function visit(node) {
    if (node.nodeType === 3) {
      const parent = node.parentElement;
      const key = node.nodeValue.trim().replace(/\s+/g, ' ');
      if (eligible(parent) && (parent.closest(controls) || inPanel(parent) || navigation.has(key))) {
        const next = translate(node.nodeValue);
        if (next !== node.nodeValue) node.nodeValue = next;
      }
      return;
    }
    if (node.nodeType !== 1) return;
    if (eligible(node) || (node.tagName === 'TEXTAREA' && !node.closest('.monaco-editor,.terminal,.xterm'))) {
      // Input values and application data attributes are never modified.
      for (const name of attributes) {
        if (!node.hasAttribute(name)) continue;
        const value = node.getAttribute(name);
        const next = translate(value);
        if (next !== value) node.setAttribute(name, next);
      }
    }
    if (!eligible(node)) return;
    for (const child of node.childNodes) visit(child);
  }
  function start() {
    discoverPanels();
    visit(document.documentElement);
    const pending = new Set();
    let timer = null;
    const options = { subtree: true, childList: true, characterData: true,
      attributes: true, attributeFilter: attributes };
    const observer = new window.MutationObserver(records => {
      for (const record of records) {
        if (record.type === 'childList') {
          for (const node of record.addedNodes) pending.add(node);
        } else pending.add(record.target);
      }
      // Coalesce oversized batches instead of silently losing changes.
      if (pending.size > 500) { pending.clear(); pending.add(document.documentElement); }
      if (timer !== null) return;
      timer = window.setTimeout(() => {
        timer = null;
        observer.disconnect();
        try {
          discoverPanels();
          // A newly inserted settings panel can also contain previously mounted nodes.
          const roots = new Set();
          for (const node of pending) if (node.isConnected) {
            let root = node.nodeType === 1 ? node : node.parentElement;
            for (let parent = root; parent; parent = parent.parentElement) {
              if (panels.has(parent)) { root = parent; break; }
            }
            roots.add(root || node);
          }
          for (const root of roots) visit(root);
        } finally {
          pending.clear();
          observer.observe(document.documentElement, options);
        }
      }, 32);
    });
    observer.observe(document.documentElement, options);
    injectComposerStyles(document);
    startContextMonitor(window, document);
    startConversationTitleLocalizer(window, document);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();

  function injectComposerStyles(document) {
    if (document.getElementById('ag-center-composer-style')) return;
    const style = document.createElement('style');
    style.id = 'ag-center-composer-style';
    style.setAttribute('data-local-zh', 'off');
    style.textContent = `
      body .surface-composer,
      .surface-composer {
        background: transparent !important;
        border: none !important;
        box-shadow: none !important;
        padding: 0 !important;
      }
      .surface-composer [data-mention-menu],
      .surface-composer [role="listbox"],
      .surface-composer div.absolute,
      [data-mention-menu],
      [role="listbox"] {
        display: block !important;
        visibility: visible !important;
        opacity: 1 !important;
        pointer-events: auto !important;
        z-index: 50 !important;
      }
      .surface-composer-card {
        border: 1px solid var(--border, rgba(128, 128, 128, 0.22)) !important;
        border-radius: 14px !important;
        background: var(--card, #fff) !important;
        box-shadow: none !important;
        padding: 8px 10px 6px !important;
        transition: border-color 0.15s ease !important;
        outline: none !important;
      }
      .surface-composer-card:focus-within {
        border-color: rgba(128, 128, 128, 0.5) !important;
        box-shadow: none !important;
        outline: none !important;
      }
      [data-testid="model-selector-plan-footer"] {
        display: none !important;
      }
      .agy-home [data-testid="home-greeting"],
      div[data-media-drop-scope] [data-testid="home-greeting"] {
        display: none !important;
      }
      .agy-home > [data-media-drop-scope] {
        justify-content: center !important;
      }
      .agy-home > [data-media-drop-scope] > div:first-child {
        flex: 0 1 auto !important;
        padding-top: 0 !important;
        padding-bottom: 0 !important;
        gap: 0 !important;
      }
      .agy-home > [data-media-drop-scope] > div:first-child:has(.agy-tip-card) {
        margin-bottom: 16px !important;
      }
      .agy-home > [data-media-drop-scope] > div:first-child > div[aria-hidden="true"] {
        display: none !important;
      }
      .agy-home > [data-media-drop-scope] > div:has(.surface-composer) {
        padding-bottom: 0 !important;
        margin-top: -2vh !important;
      }
      code:not(pre code) {
        color: #7C3AED !important;
        background-color: rgba(124, 58, 237, 0.08) !important;
        border: 1px solid rgba(124, 58, 237, 0.22) !important;
        border-radius: 5px !important;
        padding: 1.5px 6px !important;
        font-weight: 500 !important;
      }
    `;
    const target = document.head || document.documentElement;
    if (target) target.appendChild(style);
  }

  function readCsrfToken(win, doc) {
    try {
      const cfgToken = win.__APP_CONFIG__ && typeof win.__APP_CONFIG__.csrfToken === 'string'
        ? win.__APP_CONFIG__.csrfToken.trim()
        : '';
      if (cfgToken) return cfgToken;
    } catch {}
    try {
      const stored = win.localStorage ? win.localStorage.getItem('agy_session_csrf_token') : null;
      if (typeof stored === 'string' && stored.trim()) return stored.trim();
    } catch {}
    try {
      const rawCookie = doc && typeof doc.cookie === 'string' ? doc.cookie : '';
      if (rawCookie) {
        for (const entry of rawCookie.split(';')) {
          const part = entry.trim();
          if (!part.startsWith('csrfToken=')) continue;
          const rawVal = part.slice('csrfToken='.length).trim();
          if (!rawVal) continue;
          try {
            const decoded = decodeURIComponent(rawVal).trim();
            if (decoded) return decoded;
          } catch {
            return rawVal;
          }
        }
      }
    } catch {}
    try {
      const scripts = doc && doc.scripts
        ? Array.from(doc.scripts).map(s => s.textContent || '').join('\n')
        : (doc && doc.documentElement ? doc.documentElement.innerHTML : '');
      const kvMatch = scripts.match(/["']?csrfToken["']?\s*:\s*["']([^"'\s]+)["']/i);
      if (kvMatch && kvMatch[1]) return kvMatch[1];
      const uuidMatch = scripts.match(/csrfToken\W+([0-9a-f-]{36})/i);
      if (uuidMatch && uuidMatch[1]) return uuidMatch[1];
    } catch {}
    return null;
  }

  function startContextMonitor(window, document) {
    if (window.__AG_CTX_MONITOR__) return;
    if (typeof window.fetch !== 'function') return;
    window.__AG_CTX_MONITOR__ = true;

    const getCsrfToken = () => readCsrfToken(window, document);

    const cache = new Map();
    const inflight = new Set();
    let cardExpanded = false;

    const fmtK = n => {
      const num = Number(n) || 0;
      if (num >= 100000) return (num / 1000).toFixed(0) + 'k';
      if (num >= 1000) return (num / 1000).toFixed(1) + 'k';
      return String(num);
    };

    const getActiveCascadeId = () => {
      try {
        const sp = new window.URLSearchParams(window.location.search);
        const focused = sp.get('focused') || sp.get('cascadeId');
        if (focused && focused !== '_new') return focused.split('+')[0];
        const m = window.location.pathname.match(/^\/c\/([^/?#]+)/);
        if (m) {
          const decoded = decodeURIComponent(m[1]).split('+').filter(Boolean);
          const first = decoded.find(id => id !== '_new');
          if (first) return first;
        }
      } catch {}
      const selectedRow = document.querySelector('[data-testid="conversation-row-sidebar"][data-selected="true"]');
      if (selectedRow) {
        const directId = selectedRow.getAttribute('data-cascade-id');
        if (directId) return directId;
        const parentId = selectedRow.closest('[data-sidebar-row-id]')?.getAttribute('data-sidebar-row-id');
        if (parentId) return parentId;
      }
      const fallbackRow = document.querySelector('[data-sidebar-row-id][data-selected="true"]');
      return fallbackRow ? fallbackRow.getAttribute('data-sidebar-row-id') : null;
    };

    const openTrajectoryDebugger = e => {
      if (e) { e.preventDefault(); e.stopPropagation(); }
      try {
        const url = new window.URL(window.location.href);
        url.searchParams.set('trajectoryDebugOpen', 'true');
        window.history.replaceState(window.history.state, '', url.toString());
        window.dispatchEvent(new window.PopStateEvent('popstate'));
      } catch (err) {
        console.error('[ag-ctx]', err);
      }
    };

    const resolvePlaceholderModel = m => {
      if (!m) return '';
      const s = String(m).toLowerCase();
      if (s.includes('m525') || s.includes('m526') || s.includes('m527') || s.includes('m528')) return 'gemini-4-hydrogen';
      if (s.includes('m417') || s.includes('m418') || s.includes('m419')) return 'gemini-4-argon';
      if (s.includes('m668')) return 'orchestrator-argon';
      if (s.includes('m670')) return 'gemini-4-carbon';
      if (s.includes('m318') || s.includes('m319') || s.includes('m320')) return 'gemini-3.8-flash';
      if (s.includes('m400') || s.includes('m401') || s.includes('m402')) return 'claude-opus-5.5';
      if (s.includes('m403') || s.includes('m404') || s.includes('m405')) return 'claude-sonnet-5.5';
      return m;
    };

    const parseGeneratorMetadata = (list, prev) => {
      if (!Array.isArray(list) || list.length === 0) return prev || null;
      let latestMeta = null;
      let latestModel = '';
      let latestUsage = null;
      let checkpointIdx = prev?.checkpointIdx ?? -1;
      for (let i = list.length - 1; i >= 0; i--) {
        const item = list[i];
        if (!latestModel && item?.plannerConfig?.modelName) latestModel = item.plannerConfig.modelName;
        const cm = item?.chatModel;
        if (cm) {
          if (!latestUsage && cm.usage) latestUsage = cm.usage;
          if (!latestModel && cm.usage?.model) latestModel = resolvePlaceholderModel(cm.usage.model);
          const csm = cm.chatStartMetadata;
          if (csm && typeof csm.checkpointIndex === 'number') checkpointIdx = csm.checkpointIndex;
          if (csm?.contextWindowMetadata && !latestMeta) {
            latestMeta = csm.contextWindowMetadata;
          }
        }
        if (latestMeta && latestModel && latestUsage) break;
      }
      latestModel = latestModel || prev?.modelName || '';
      latestUsage = latestUsage || prev?.usage || null;
      const max = Number(latestMeta?.maxContextTokens) || prev?.max || 256000;
      const uncachedIn = Number(latestUsage?.inputTokens) || 0;
      const cachedIn = Number(latestUsage?.cacheReadTokens) || 0;
      const outTokens = Number(latestUsage?.outputTokens) || 0;
      const thinkTokens = Number(latestUsage?.thinkingOutputTokens) || 0;
      const usedFromUsage = uncachedIn + cachedIn;
      const used = Number(latestMeta?.estimatedTokensUsed) || usedFromUsage || prev?.used || 0;
      const pct = max > 0 ? Math.min(100, (used / max) * 100) : 0;

      let sysTokens = prev?.sysTokens || 0;
      let toolsTokens = prev?.toolsTokens || 0;
      let msgTokens = prev?.msgTokens || 0;
      let topChildren = prev?.topChildren || [];

      const groups = latestMeta?.tokenBreakdown?.groups;
      if (Array.isArray(groups) && groups.length > 0) {
        sysTokens = 0; toolsTokens = 0; msgTokens = 0;
        const childItems = [];
        for (const g of groups) {
          const gt = Number(g.numTokens) || 0;
          if (g.type === 'TOKEN_TYPE_SYSTEM_PROMPT' || g.name === 'System Prompt') {
            sysTokens += gt;
            if (Array.isArray(g.children)) {
              for (const c of g.children) childItems.push({ group: '系统', name: c.name, tokens: Number(c.numTokens) || 0 });
            }
          } else if (g.type === 'TOKEN_TYPE_TOOLS' || g.name === 'Tools') {
            toolsTokens += gt;
            if (Array.isArray(g.children)) {
              for (const c of g.children) childItems.push({ group: '工具', name: c.name, tokens: Number(c.numTokens) || 0 });
            }
          } else {
            msgTokens += gt;
          }
        }
        childItems.sort((a, b) => b.tokens - a.tokens);
        topChildren = childItems.slice(0, 5);
      } else if (used > 0 && sysTokens === 0 && msgTokens === 0) {
        msgTokens = used;
      }

      return {
        used,
        max,
        pct,
        sysTokens,
        toolsTokens,
        msgTokens,
        uncachedIn,
        cachedIn,
        outTokens,
        thinkTokens,
        modelName: latestModel || 'gemini',
        checkpointIdx,
        topChildren,
        sig: `${used}:${max}:${sysTokens}:${toolsTokens}:${msgTokens}:${cachedIn}:${outTokens}:${latestModel}`
      };
    };

    const fetchCascadeContext = async (cid, isRefresh = false) => {
      if (!cid || cid === '_new' || inflight.has(cid)) return;
      const token = getCsrfToken();
      if (!token) return;
      const existing = cache.get(cid);
      if (existing && !isRefresh && Date.now() - existing.updatedAt < 15000) return;
      inflight.add(cid);
      try {
        const offset = existing && existing.totalTurns > 1 ? existing.totalTurns - 1 : 0;
        const body = offset > 0 ? { cascadeId: cid, generatorMetadataOffset: offset } : { cascadeId: cid };
        const res = await window.fetch('/exa.language_server_pb.LanguageServerService/GetCascadeTrajectoryGeneratorMetadata', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Connect-Protocol-Version': '1',
            'x-codeium-csrf-token': token
          },
          body: JSON.stringify(body)
        });
        if (!res.ok) return;
        const data = await res.json();
        const list = data?.generatorMetadata || [];
        const totalTurns = offset > 0 ? offset + list.length : list.length;
        const parsed = parseGeneratorMetadata(list, existing);
        if (parsed) {
          parsed.totalTurns = totalTurns;
          parsed.updatedAt = Date.now();
          cache.set(cid, parsed);
          renderAll();
        }
      } catch {} finally {
        inflight.delete(cid);
      }
    };

    let cachedQuota = null;
    let lastQuotaFetchTime = 0;

    const formatResetCountdown = isoStr => {
      if (!isoStr) return '';
      try {
        const diffMs = new Date(isoStr).getTime() - Date.now();
        if (diffMs <= 0) return '即将重置';
        const totalMins = Math.floor(diffMs / 60000);
        const days = Math.floor(totalMins / 1440);
        const hours = Math.floor((totalMins % 1440) / 60);
        const mins = totalMins % 60;
        if (days > 0) return `${days}d${hours}h`;
        if (hours > 0) return `${hours}h${mins}m`;
        return `${mins}m`;
      } catch {
        return '';
      }
    };

    const parseQuotaGroups = groups => {
      if (!Array.isArray(groups)) return null;
      const res = { gemini5h: null, geminiWeekly: null, claude5h: null, claudeWeekly: null, argonWeekly: null };
      for (const g of groups) {
        const dName = (g.displayName || '').toLowerCase();
        for (const b of (g.buckets || [])) {
          const bId = (b.bucketId || '').toLowerCase();
          const pct = Math.round((Number(b.remainingFraction) || 0) * 100);
          const countdown = formatResetCountdown(b.resetTime);
          const item = { name: b.displayName, pct, countdown, rawFraction: b.remainingFraction };
          if (dName.includes('argon') || (dName.includes('gemini 4') && !dName.includes('hydrogen') && !dName.includes('carbon') && !dName.includes('neon')) || bId.includes('argon')) {
            res.argonWeekly = item;
          } else if (dName.includes('claude') || dName.includes('gpt') || bId.includes('3p')) {
            if (b.window === '5h' || bId.includes('5h')) res.claude5h = item;
            else res.claudeWeekly = item;
          } else if (dName.includes('gemini')) {
            if (b.window === '5h' || bId.includes('5h')) res.gemini5h = item;
            else res.geminiWeekly = item;
          }
        }
      }
      return res;
    };

    const fetchUserQuotaSummary = async (force = false) => {
      const now = Date.now();
      if (!force && cachedQuota && (now - lastQuotaFetchTime < 15000)) return cachedQuota;
      const token = getCsrfToken();
      if (!token) return cachedQuota;
      try {
        const res = await window.fetch('/exa.language_server_pb.LanguageServerService/RetrieveUserQuotaSummary', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Connect-Protocol-Version': '1',
            'x-codeium-csrf-token': token
          },
          body: JSON.stringify({})
        });
        if (!res.ok) return cachedQuota;
        const json = await res.json();
        const groups = json?.response?.groups || [];
        cachedQuota = parseQuotaGroups(groups);
        lastQuotaFetchTime = now;
        renderAll();
        return cachedQuota;
      } catch {
        return cachedQuota;
      }
    };

    const getActiveModelCategory = activeInfo => {
      const selectorBtn = document.querySelector('[data-testid="model-selector-trigger"]');
      const selectorLabel = selectorBtn ? (selectorBtn.getAttribute('aria-label') || '') : '';
      const selectorText = selectorBtn ? selectorBtn.textContent.trim() : '';
      const candidate = (selectorText || selectorLabel || activeInfo?.modelName || '').toLowerCase();
      // Only Argon models (Gemini 4 Argon / Orchestrator (Argon)) use the separate Argon weekly quota pool.
      if (candidate.includes('argon') || candidate.includes('m417') || candidate.includes('m418') || candidate.includes('m419') || candidate.includes('m668')) {
        return 'argon';
      }
      if (candidate.includes('claude') || candidate.includes('sonnet') || candidate.includes('opus') || candidate.includes('gpt') ||
          candidate.includes('m400') || candidate.includes('m401') || candidate.includes('m402') ||
          candidate.includes('m403') || candidate.includes('m404') || candidate.includes('m405')) {
        return 'claude';
      }
      // Gemini 4 Hydrogen, Gemini 4 Carbon, Gemini 3.8 Flash and Pro share the Gemini Models quota pool.
      return 'gemini';
    };

    const getActiveQuotaBadge = (quota, activeInfo) => {
      if (!quota) return null;
      const cat = getActiveModelCategory(activeInfo);
      let target = null;
      let prefix = '';

      if (cat === 'argon') {
        target = quota.argonWeekly || quota.geminiWeekly;
        prefix = 'G4周额';
      } else if (cat === 'claude') {
        target = quota.claude5h || quota.claudeWeekly;
        prefix = quota.claude5h ? '5h额度' : '周额度';
      } else {
        target = quota.gemini5h || quota.geminiWeekly;
        prefix = quota.gemini5h ? '5h额度' : '周额度';
      }

      if (!target) return null;
      const pct = target.pct;
      const color = pct >= 50 ? '#34d399' : (pct >= 20 ? '#fbbf24' : '#f43f5e');
      return { prefix, pct, countdown: target.countdown, color };
    };

    const getBadgeColors = pct => {
      if (pct >= 75) return { bg: 'rgba(244, 63, 94, 0.16)', fg: '#fb7185', border: 'rgba(244, 63, 94, 0.35)' };
      if (pct >= 50) return { bg: 'rgba(245, 158, 11, 0.15)', fg: '#fbbf24', border: 'rgba(245, 158, 11, 0.32)' };
      return { bg: 'rgba(56, 189, 248, 0.12)', fg: '#38bdf8', border: 'rgba(56, 189, 248, 0.25)' };
    };

    const buildPopoverHtml = (info, quota) => {
      const hasContext = info && info.used > 0;
      if (!hasContext && !quota) return '';
      const qColor = pct => (pct >= 50 ? '#34d399' : (pct >= 20 ? '#fbbf24' : '#f43f5e'));

      const quotaSection = quota ? `
        <div style="${hasContext ? 'margin-bottom:8px;padding-bottom:6px;border-bottom:1px solid rgba(128,128,128,0.18);' : ''}">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px;">
            <span style="font-size:12px;font-weight:600;color:var(--foreground,#e5e7eb);">模型用量额度概览</span>
            <span style="font-size:10px;color:var(--muted-foreground,#9ca3af);">剩余 (重置倒计时)</span>
          </div>
          <div style="display:flex;flex-direction:column;gap:3px;font-size:11px;">
            ${quota.argonWeekly ? `
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <span style="color:#c084fc;">Gemini 4 Argon (周额度)</span>
                <span style="font-variant-numeric:tabular-nums;color:${qColor(quota.argonWeekly.pct)};font-weight:600;">
                  ${quota.argonWeekly.pct}% ${quota.argonWeekly.countdown ? `<small style="font-size:9.5px;opacity:0.85;font-weight:normal;">(${quota.argonWeekly.countdown})</small>` : ''}
                </span>
              </div>
            ` : ''}
            ${quota.gemini5h ? `
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <span style="color:#38bdf8;">Gemini 系列 · Hydrogen/Flash (5小时)</span>
                <span style="font-variant-numeric:tabular-nums;color:${qColor(quota.gemini5h.pct)};font-weight:600;">
                  ${quota.gemini5h.pct}% ${quota.gemini5h.countdown ? `<small style="font-size:9.5px;opacity:0.85;font-weight:normal;">(${quota.gemini5h.countdown})</small>` : ''}
                </span>
              </div>
            ` : ''}
            ${quota.geminiWeekly ? `
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <span style="color:#60a5fa;">Gemini 系列 · Hydrogen/Flash (周额度)</span>
                <span style="font-variant-numeric:tabular-nums;color:${qColor(quota.geminiWeekly.pct)};font-weight:600;">
                  ${quota.geminiWeekly.pct}% ${quota.geminiWeekly.countdown ? `<small style="font-size:9.5px;opacity:0.85;font-weight:normal;">(${quota.geminiWeekly.countdown})</small>` : ''}
                </span>
              </div>
            ` : ''}
            ${quota.claude5h ? `
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <span style="color:#fb923c;">Claude & GPT (5小时)</span>
                <span style="font-variant-numeric:tabular-nums;color:${qColor(quota.claude5h.pct)};font-weight:600;">
                  ${quota.claude5h.pct}% ${quota.claude5h.countdown ? `<small style="font-size:9.5px;opacity:0.85;font-weight:normal;">(${quota.claude5h.countdown})</small>` : ''}
                </span>
              </div>
            ` : ''}
            ${quota.claudeWeekly ? `
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <span style="color:#f59e0b;">Claude & GPT (周额度)</span>
                <span style="font-variant-numeric:tabular-nums;color:${qColor(quota.claudeWeekly.pct)};font-weight:600;">
                  ${quota.claudeWeekly.pct}% ${quota.claudeWeekly.countdown ? `<small style="font-size:9.5px;opacity:0.85;font-weight:normal;">(${quota.claudeWeekly.countdown})</small>` : ''}
                </span>
              </div>
            ` : ''}
          </div>
        </div>
      ` : '';

      if (!hasContext) return quotaSection;

      const max = info.max || 256000;
      const msgColor = info.pct >= 75 ? '#f43f5e' : '#f59e0b';
      const cacheRatio = (info.uncachedIn + info.cachedIn) > 0
        ? Math.round((info.cachedIn / (info.uncachedIn + info.cachedIn)) * 100)
        : 0;

      return `
        ${quotaSection}
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;padding-bottom:5px;border-bottom:1px solid rgba(128,128,128,0.18);">
          <span style="font-size:12px;font-weight:600;color:var(--foreground,#e5e7eb);">当前对话上下文拆解</span>
          <span style="font-size:11px;font-family:monospace;color:var(--muted-foreground,#9ca3af);">${info.modelName}</span>
        </div>
        <div style="display:flex;flex-direction:column;gap:4px;font-size:11px;color:var(--muted-foreground,#9ca3af);">
          <div style="display:flex;justify-content:space-between;gap:12px;">
            <span>总上下文占用</span>
            <span style="color:var(--foreground,#e5e7eb);font-weight:600;font-variant-numeric:tabular-nums;">${info.used.toLocaleString()} / ${max.toLocaleString()} (${info.pct.toFixed(2)}%)</span>
          </div>
          <div style="display:flex;justify-content:space-between;gap:12px;">
            <span><i style="display:inline-block;width:7px;height:7px;border-radius:2px;background:#6366f1;margin-right:4px;"></i>系统提示词 (Rules / Skills)</span>
            <span style="color:#818cf8;font-variant-numeric:tabular-nums;">${info.sysTokens.toLocaleString()} (${((info.sysTokens / max) * 100).toFixed(1)}%)</span>
          </div>
          <div style="display:flex;justify-content:space-between;gap:12px;">
            <span><i style="display:inline-block;width:7px;height:7px;border-radius:2px;background:#06b6d4;margin-right:4px;"></i>工具定义 (Tools)</span>
            <span style="color:#22d3ee;font-variant-numeric:tabular-nums;">${info.toolsTokens.toLocaleString()} (${((info.toolsTokens / max) * 100).toFixed(1)}%)</span>
          </div>
          <div style="display:flex;justify-content:space-between;gap:12px;">
            <span><i style="display:inline-block;width:7px;height:7px;border-radius:2px;background:${msgColor};margin-right:4px;"></i>对话历史与工具输出</span>
            <span style="color:${msgColor};font-variant-numeric:tabular-nums;">${info.msgTokens.toLocaleString()} (${((info.msgTokens / max) * 100).toFixed(1)}%)</span>
          </div>
          ${(info.cachedIn > 0 || info.uncachedIn > 0) ? `
          <div style="display:flex;justify-content:space-between;gap:12px;">
            <span>本轮 Prompt 缓存命中</span>
            <span style="color:#34d399;font-variant-numeric:tabular-nums;">${info.cachedIn.toLocaleString()} / ${(info.cachedIn + info.uncachedIn).toLocaleString()} (${cacheRatio}%)</span>
          </div>` : ''}
          ${info.outTokens > 0 ? `
          <div style="display:flex;justify-content:space-between;gap:12px;">
            <span>本轮输出 (思考 / 回复)</span>
            <span style="color:var(--foreground,#e5e7eb);font-variant-numeric:tabular-nums;">${info.thinkTokens.toLocaleString()} / ${(info.outTokens - info.thinkTokens).toLocaleString()} tokens</span>
          </div>` : ''}
          ${info.checkpointIdx >= 0 ? `
          <div style="display:flex;justify-content:space-between;gap:12px;">
            <span>长对话自动压缩 (Checkpoint)</span>
            <span style="color:#34d399;">已启用 (#${info.checkpointIdx})</span>
          </div>` : ''}
          ${info.topChildren.length > 0 ? `
          <div style="margin-top:4px;padding-top:5px;border-top:1px dashed rgba(128,128,128,0.2);">
            <div style="margin-bottom:3px;font-size:10px;opacity:0.8;">高占用子项 Top 5:</div>
            ${info.topChildren.slice(0, 5).map(ch => `
              <div style="display:flex;justify-content:space-between;font-size:10px;opacity:0.92;padding:1px 0;">
                <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:190px;">[${ch.group}] ${ch.name}</span>
                <span style="font-variant-numeric:tabular-nums;">${ch.tokens.toLocaleString()}</span>
              </div>
            `).join('')}
          </div>` : ''}
          <div style="margin-top:6px;padding-top:6px;border-top:1px solid rgba(128,128,128,0.18);display:flex;justify-content:flex-end;">
            <button type="button" data-ag-action="open-debug" style="font-size:11px;padding:3px 8px;border-radius:5px;border:1px solid rgba(128,128,128,0.3);background:rgba(99,102,241,0.15);color:#818cf8;cursor:pointer;font-weight:500;">
              打开官方全屏轨迹分析器
            </button>
          </div>
        </div>
      `;
    };

    const hasNativeContextIndicator = () => Boolean(document.querySelector('[data-testid="context-usage-indicator"]'));

    const buildTitlebarHtml = (info, quota, nativeIndicator = false) => {
      const qb = getActiveQuotaBadge(quota, info);
      if (!info || info.used === 0) {
        if (qb) {
          return `
            <div data-ag-action="toggle-popover" title="点击展开/收起模型额度概览" style="display:inline-flex;align-items:center;gap:6px;height:100%;cursor:pointer;font-size:11px;font-variant-numeric:tabular-nums;white-space:nowrap;">
              <span style="color:var(--muted-foreground,#9ca3af);">新对话</span>
              <span style="width:1px;height:10px;background:rgba(128,128,128,0.18);flex-shrink:0;"></span>
              <span style="display:inline-flex;align-items:center;gap:3px;color:${qb.color};font-weight:500;">
                <span style="width:5px;height:5px;border-radius:999px;background:${qb.color};"></span>
                <span>${qb.prefix} ${qb.pct}%</span>
                ${qb.countdown ? `<span style="font-size:10px;opacity:0.85;">(${qb.countdown})</span>` : ''}
              </span>
              <span style="font-size:10px;color:var(--muted-foreground,#9ca3af);">${cardExpanded ? '▴' : '▾'}</span>
            </div>
          `;
        }
        return `<span style="font-size:11px;color:var(--muted-foreground,#9ca3af);">上下文加载中…</span>`;
      }
      const max = info.max || 256000;
      const sysPct = Math.min(100, (info.sysTokens / max) * 100);
      const toolsPct = Math.min(100, (info.toolsTokens / max) * 100);
      const msgPct = Math.min(100 - sysPct - toolsPct, (info.msgTokens / max) * 100);
      const c = getBadgeColors(info.pct);
      const msgColor = info.pct >= 75 ? '#f43f5e' : '#f59e0b';
      const cacheRatio = (info.uncachedIn + info.cachedIn) > 0
        ? Math.round((info.cachedIn / (info.uncachedIn + info.cachedIn)) * 100)
        : 0;

      const contextMeterHtml = nativeIndicator ? '' : `
          <span style="display:inline-flex;align-items:center;gap:4px;font-weight:600;color:${c.fg};font-variant-numeric:tabular-nums;white-space:nowrap;">
            <span style="width:6px;height:6px;border-radius:999px;background:${c.fg};"></span>
            <span>${fmtK(info.used)} / ${fmtK(max)} (${info.pct.toFixed(1)}%)</span>
          </span>
          <div style="width:76px;height:6px;border-radius:999px;background:rgba(128,128,128,0.2);overflow:hidden;display:flex;flex-shrink:0;" title="上下文构成：系统 ${(sysPct).toFixed(1)}% / 工具 ${(toolsPct).toFixed(1)}% / 消息 ${(msgPct).toFixed(1)}%">
            <div style="width:${sysPct.toFixed(2)}%;background:#6366f1;height:100%;"></div>
            <div style="width:${toolsPct.toFixed(2)}%;background:#06b6d4;height:100%;"></div>
            <div style="width:${msgPct.toFixed(2)}%;background:${msgColor};height:100%;"></div>
          </div>
          <span style="width:1px;height:12px;background:rgba(128,128,128,0.22);flex-shrink:0;"></span>`;

      return `
        <div data-ag-action="toggle-popover" title="点击展开/收起详细上下文与模型额度" style="display:inline-flex;align-items:center;gap:7px;height:100%;cursor:pointer;">${contextMeterHtml}
          <span style="display:inline-flex;align-items:center;gap:7px;font-size:11px;font-variant-numeric:tabular-nums;white-space:nowrap;">
            <span style="color:#34d399;font-weight:500;">缓存 ${cacheRatio}%</span>
            ${qb ? `
              <span style="width:1px;height:10px;background:rgba(128,128,128,0.18);flex-shrink:0;"></span>
              <span style="display:inline-flex;align-items:center;gap:3px;color:${qb.color};font-weight:500;">
                <span style="width:5px;height:5px;border-radius:999px;background:${qb.color};"></span>
                <span>${qb.prefix} ${qb.pct}%</span>
                ${qb.countdown ? `<span style="font-size:10px;opacity:0.85;">(${qb.countdown})</span>` : ''}
              </span>
            ` : ''}
          </span>
          <span style="font-size:10px;color:var(--muted-foreground,#9ca3af);">${cardExpanded ? '▴' : '▾'}</span>
        </div>
        <span style="width:1px;height:12px;background:rgba(128,128,128,0.22);flex-shrink:0;"></span>
        <button type="button" data-ag-action="open-debug" title="打开官方全屏上下文与轨迹分析器 (Trajectory Debug View)" style="font-size:11px;line-height:16px;padding:1px 5px;border-radius:4px;border:none;background:rgba(99,102,241,0.14);color:#818cf8;cursor:pointer;font-weight:500;white-space:nowrap;">
          轨迹分析
        </button>
      `;
    };

    const bindEvents = container => {
      if (container.getAttribute('data-bound') === '1') return;
      container.setAttribute('data-bound', '1');
      container.addEventListener('click', e => {
        const target = e.target.closest('[data-ag-action]');
        if (!target) return;
        const action = target.getAttribute('data-ag-action');
        if (action === 'open-debug') {
          cardExpanded = false;
          openTrajectoryDebugger(e);
          renderAll(true);
        } else if (action === 'toggle-popover') {
          e.preventDefault();
          e.stopPropagation();
          cardExpanded = !cardExpanded;
          if (cardExpanded) fetchUserQuotaSummary(true);
          renderAll(true);
        }
      });
    };

    const renderTitlebarWidget = (activeInfo, quota) => {
      const anchor = document.querySelector('[data-testid="titlebar-more-actions"]') ||
                     document.querySelector('[data-testid="install-editor"]') ||
                     document.querySelector('[data-testid="feedback-button"]') ||
                     document.querySelector('header [data-testid="user-profile-button"]') ||
                     document.querySelector('header div[class*="flex"] > button:last-child');
      if (!anchor || !anchor.parentElement) return;
      const host = anchor.parentElement;

      let bar = document.getElementById('ag-titlebar-context-bar');
      if (!bar) {
        bar = document.createElement('div');
        bar.id = 'ag-titlebar-context-bar';
        bar.setAttribute('data-local-zh', 'off');
        bar.setAttribute('data-no-drag', '');
        bar.style.cssText = 'display:inline-flex;align-items:center;gap:6px;height:24px;padding:0 8px;margin-right:4px;border-radius:6px;border:1px solid var(--border,rgba(128,128,128,0.22));background:rgba(128,128,128,0.06);font-size:12px;line-height:1;user-select:none;app-region:no-drag;-webkit-app-region:no-drag;flex-shrink:0;';
        host.insertBefore(bar, anchor);
        bindEvents(bar);
      } else if (bar.nextElementSibling !== anchor && host.contains(anchor)) {
        host.insertBefore(bar, anchor);
      }

      const qb = getActiveQuotaBadge(quota, activeInfo);
      const nativeIndicator = hasNativeContextIndicator();
      const qSig = qb ? `${qb.prefix}:${qb.pct}:${qb.countdown}` : 'noq';
      const sig = (activeInfo ? activeInfo.sig : 'none') + ':' + (cardExpanded ? '1' : '0') + ':' + (nativeIndicator ? '1' : '0') + ':' + qSig;
      if (bar.getAttribute('data-sig') !== sig) {
        bar.setAttribute('data-sig', sig);
        bar.innerHTML = buildTitlebarHtml(activeInfo, quota, nativeIndicator);
      }

      let pop = document.getElementById('ag-titlebar-context-popover');
      if (!cardExpanded || (!activeInfo && !quota)) {
        if (pop) pop.style.display = 'none';
        return;
      }
      if (!pop) {
        pop = document.createElement('div');
        pop.id = 'ag-titlebar-context-popover';
        pop.setAttribute('data-local-zh', 'off');
        pop.style.cssText = 'position:fixed;z-index:9999;width:320px;padding:10px 12px;border-radius:8px;border:1px solid var(--border,rgba(128,128,128,0.25));background:var(--card,var(--background,#18181b));box-shadow:0 10px 25px rgba(0,0,0,0.35);user-select:none;app-region:no-drag;-webkit-app-region:no-drag;';
        document.body.appendChild(pop);
        bindEvents(pop);
      }
      const rect = bar.getBoundingClientRect();
      pop.style.display = 'block';
      pop.style.top = `${Math.round(rect.bottom + 6)}px`;
      pop.style.left = `${Math.max(8, Math.round(rect.right - 320))}px`;
      if (pop.getAttribute('data-sig') !== sig) {
        pop.setAttribute('data-sig', sig);
        pop.innerHTML = buildPopoverHtml(activeInfo, quota);
      }
    };

    const renderAll = (force = false) => {
      const activeCid = getActiveCascadeId();
      if (activeCid && !cache.has(activeCid)) {
        fetchCascadeContext(activeCid, true);
      }
      if (!cachedQuota) {
        fetchUserQuotaSummary();
      }
      const activeInfo = activeCid ? cache.get(activeCid) : null;
      if (force) {
        const b = document.getElementById('ag-titlebar-context-bar');
        if (b) b.removeAttribute('data-sig');
        const p = document.getElementById('ag-titlebar-context-popover');
        if (p) p.removeAttribute('data-sig');
      }
      renderTitlebarWidget(activeInfo, cachedQuota);
    };

    renderAll();
    if (window.__AG_CTX_OBSERVER__) window.__AG_CTX_OBSERVER__.disconnect();
    const isOwnUiNode = node => node && node.nodeType === 1 &&
      (node.id === 'ag-titlebar-context-bar' || node.id === 'ag-titlebar-context-popover');
    const contextDomObserver = new window.MutationObserver(records => {
      let shouldRender = false;
      for (const r of records) {
        const el = r.target.nodeType === 1 ? r.target : r.target.parentElement;
        if (!el) continue;
        if (el.closest('#ag-titlebar-context-bar, #ag-titlebar-context-popover, .monaco-editor, .xterm, .prose, [data-message-id]')) {
          continue;
        }
        if (r.type === 'childList' &&
            (r.addedNodes.length > 0 || r.removedNodes.length > 0) &&
            Array.from(r.addedNodes).every(isOwnUiNode) &&
            Array.from(r.removedNodes).every(isOwnUiNode)) {
          continue;
        }
        if (el.closest('[data-testid="model-selector-trigger"], [data-testid="conversation-row-sidebar"], [data-sidebar-row-id]')) {
          shouldRender = true;
          break;
        }
        if (!document.getElementById('ag-titlebar-context-bar') && el.closest('header')) {
          shouldRender = true;
          break;
        }
        if (r.type === 'childList') {
          for (const n of r.addedNodes) {
            if (n.nodeType === 1 && (
              n.matches?.('[data-testid="model-selector-trigger"], [data-testid="conversation-row-sidebar"], [data-sidebar-row-id], [data-testid="context-usage-indicator"], header') ||
              n.querySelector?.('[data-testid="model-selector-trigger"], [data-testid="conversation-row-sidebar"], [data-sidebar-row-id], [data-testid="titlebar-more-actions"], [data-testid="context-usage-indicator"]')
            )) {
              shouldRender = true;
              break;
            }
          }
          if (shouldRender) break;
          for (const n of r.removedNodes) {
            if (n.nodeType === 1 && (
              n.id === 'ag-titlebar-context-bar' ||
              n.matches?.('[data-testid="context-usage-indicator"]') ||
              n.querySelector?.('#ag-titlebar-context-bar, [data-testid="context-usage-indicator"]')
            )) {
              shouldRender = true;
              break;
            }
          }
          if (shouldRender) break;
        }
      }
      if (shouldRender) renderAll();
    });
    if (document.documentElement) {
      contextDomObserver.observe(document.documentElement, {
        subtree: true,
        childList: true,
        characterData: true,
        attributes: true,
        attributeFilter: ['aria-label', 'data-selected', 'data-cascade-id', 'data-sidebar-row-id']
      });
      window.__AG_CTX_OBSERVER__ = contextDomObserver;
    }
    if (window.__AG_CTX_BOOT_TIMER__) {
      window.clearInterval(window.__AG_CTX_BOOT_TIMER__);
      window.__AG_CTX_BOOT_TIMER__ = null;
    }
    if (!getCsrfToken()) {
      let bootAttempts = 0;
      window.__AG_CTX_BOOT_TIMER__ = window.setInterval(() => {
        bootAttempts += 1;
        const token = getCsrfToken();
        if (token || bootAttempts >= 20) {
          if (window.__AG_CTX_BOOT_TIMER__) {
            window.clearInterval(window.__AG_CTX_BOOT_TIMER__);
            window.__AG_CTX_BOOT_TIMER__ = null;
          }
          if (token) renderAll();
        }
      }, 250);
    }
    window.addEventListener('storage', e => {
      if (!e || !e.key || e.key === 'agy_session_csrf_token') renderAll();
    });
    if (window.__AG_CTX_TIMER__) window.clearInterval(window.__AG_CTX_TIMER__);
    window.__AG_CTX_TIMER__ = window.setInterval(() => {
      const activeCid = getActiveCascadeId();
      if (activeCid) fetchCascadeContext(activeCid, true);
      fetchUserQuotaSummary();
      renderAll();
    }, 3000);
    window.addEventListener('popstate', () => renderAll());
    document.addEventListener('click', e => {
      if (cardExpanded) {
        const bar = document.getElementById('ag-titlebar-context-bar');
        const pop = document.getElementById('ag-titlebar-context-popover');
        if (bar && !bar.contains(e.target) && (!pop || !pop.contains(e.target))) {
          cardExpanded = false;
          renderAll(true);
        }
      }
      window.setTimeout(() => renderAll(), 120);
      window.setTimeout(() => renderAll(), 350);
    }, true);
    document.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === 'Escape') {
        window.setTimeout(() => renderAll(), 120);
      }
    }, true);
  }

  function startConversationTitleLocalizer(window, document) {
    if (window.__AG_TITLE_LOCALIZER__) return;
    if (typeof window.fetch !== 'function') return;
    window.__AG_TITLE_LOCALIZER__ = true;

    const checkedCids = new Set();
    const inflightCids = new Set();

    const getCsrfToken = () => readCsrfToken(window, document);

    const PROPER_NOUNS = [
      ['Kingdom Come Deliverance 2', '天国拯救2'],
      ['Kingdom Come Deliverance', '天国拯救'],
      ['Phantom Blade Zero', '影之刃零'],
      ['Google Chrome', '谷歌浏览器'],
      ['Chrome', 'Chrome'],
      ['Google', 'Google'],
      ['Gemini', 'Gemini'],
      ['Antigravity', 'Antigravity'],
      ['GitHub', 'GitHub'],
      ['Obsidian', 'Obsidian'],
      ['Zotero', 'Zotero'],
      ['Nvidia', 'Nvidia'],
      ['Ayakaleaf Pro', 'Ayakaleaf Pro'],
      ['Program Files', 'Program Files'],
      ['BRAT', 'BRAT'],
      ['DeepSeek', 'DeepSeek'],
      ['Claude', 'Claude'],
      ['WSL2', 'WSL2'],
      ['WSL', 'WSL'],
      ['IDM', 'IDM']
    ];

    const WORD_MAP = [
      ['Update Highlights', '更新速览'],
      ['Update', '更新'],
      ['Highlights', '速览'],
      ['Authentication Error', '认证错误'],
      ['Authentication', '认证'],
      ['Virtual Machine Error', '虚拟机错误'],
      ['Virtual Machine', '虚拟机'],
      ['Open Source Project', '开源项目'],
      ['Open Source', '开源'],
      ['Repository Analysis', '仓库分析'],
      ['Repository', '仓库'],
      ['Overview', '概览'],
      ['Discussion', '探讨'],
      ['Issue', '问题排查'],
      ['Cleanup', '清理'],
      ['Explanation', '说明'],
      ['Magnet Link', '磁力链接'],
      ['First Name', '名字确认'],
      ['Installation File', '安装文件'],
      ['Installation', '安装'],
      ['Student Account Access', '学生账号权限'],
      ['Student Account', '学生账号'],
      ['Student Membership', '学生会员'],
      ['Canceling', '取消'],
      ['Subscription', '订阅'],
      ['Roleplay Setup', '角色设定'],
      ['Roleplay', '角色扮演'],
      ['Casual Greeting', '日常问候'],
      ['Initial Greeting', '日常问候'],
      ['General Greeting', '日常问候'],
      ['Greeting', '问候'],
      ['Benefits', '优惠权益'],
      ['Review', '审核'],
      ['Email Review', '邮件审核'],
      ['Connection And Proxy', '网络连接与代理'],
      ['Connection', '连接'],
      ['Connectivity', '连通性'],
      ['Proxy', '代理'],
      ['Checking', '检测'],
      ['Network', '网络'],
      ['Challenge Ideas', '方案思路'],
      ['Challenge', '方案'],
      ['Ideas', '思路'],
      ['Economic Burden', '经济负担'],
      ['Awards And Certificates', '奖项与证书'],
      ['Recommendation Form', '推荐表'],
      ['Recommendations', '推荐'],
      ['Recommendation', '推荐'],
      ['Graduation', '毕业'],
      ['Video Info', '视频信息'],
      ['Catgirl', '猫娘'],
      ['Self-Portrait', '自画像'],
      ['Troubleshooting', '排错'],
      ['Solution', '解决方案'],
      ['Configuration', '配置'],
      ['Settings', '设置'],
      ['Reverse Engineering', '逆向分析'],
      ['Built-in', '内置'],
      ['Computer Use', '电脑操作'],
      ['Wireless Mouse', '无线鼠标'],
      ['New Conversation', '新会话'],
      ['New Chat', '新对话'],
      ['Starting', '新建']
    ];

    const translateEnglishTitle = title => {
      let res = title;
      for (const [en, zh] of PROPER_NOUNS) {
        res = res.replace(new RegExp('\\b' + en + '\\b', 'gi'), zh);
      }
      for (const [en, zh] of WORD_MAP) {
        res = res.replace(new RegExp('\\b' + en + '\\b', 'gi'), zh);
      }
      res = res.replace(/([\u4e00-\u9fa5])\s+([\u4e00-\u9fa5])/g, '$1$2');
      res = res.replace(/([\u4e00-\u9fa5])\s+([\u4e00-\u9fa5])/g, '$1$2');
      return res.trim();
    };

    const cleanChinesePrompt = prompt => {
      if (!prompt || !/[\u4e00-\u9fa5]/.test(prompt)) return '';
      let p = prompt.trim();
      p = p.replace(/^(请问|帮我|如何|怎么|为什么|你能|帮我看下|这个|一下|请帮我|想问下|诶好神奇，?|神了，?)\s*/g, '');
      const parts = p.split(/[，。！？\n,!?]/);
      for (let part of parts) {
        part = part.trim();
        if (part.length >= 4) {
          if (part.length > 18) {
            part = part.slice(0, 18).replace(/[的一是在有个了]$/, '');
          }
          return part;
        }
      }
      return p.slice(0, 16);
    };

    const inspectAndLocalizeRow = async (row) => {
      const cid = row.getAttribute('data-sidebar-row-id') || row.getAttribute('data-cascade-id');
      if (!cid || cid === '_new' || checkedCids.has(cid) || inflightCids.has(cid)) return;

      const rowText = (row.textContent || '').trim();
      if (/[\u4e00-\u9fa5]/.test(rowText)) {
        checkedCids.add(cid);
        return;
      }

      const token = getCsrfToken();
      if (!token) return;

      inflightCids.add(cid);
      try {
        const stepRes = await window.fetch('/exa.language_server_pb.LanguageServerService/GetCascadeTrajectorySteps', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Connect-Protocol-Version': '1',
            'x-codeium-csrf-token': token
          },
          body: JSON.stringify({ cascadeId: cid, stepOffset: 0, stepLimit: 1 })
        });
        if (!stepRes.ok) return;
        const stepData = await stepRes.json();
        const steps = stepData?.steps || [];
        const rawUser = steps[0]?.userInput?.userResponse || '';
        const userPrompt = rawUser.replace(/<USER_REQUEST>|<\/USER_REQUEST>/gi, '').replace(/@\[[^\]]+\]/g, '').replace(/https?:\/\/\S+/g, '').trim();

        let newTitle = '';
        const extracted = cleanChinesePrompt(userPrompt);
        if (extracted && extracted.length >= 4 && !extracted.startsWith('"') && !extracted.includes(':\\')) {
          newTitle = extracted;
        } else {
          const cleanRowText = rowText.replace(/\b(\d+[smhd]|now)\b/gi, '').trim();
          newTitle = translateEnglishTitle(cleanRowText);
        }

        if (newTitle && /[\u4e00-\u9fa5]/.test(newTitle)) {
          await window.fetch('/exa.language_server_pb.LanguageServerService/UpdateConversationAnnotations', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Connect-Protocol-Version': '1',
              'x-codeium-csrf-token': token
            },
            body: JSON.stringify({
              cascadeId: cid,
              annotations: { title: newTitle },
              mergeAnnotations: true
            })
          });
          checkedCids.add(cid);
        }
      } catch (err) {
        console.error('[ag-title-zh]', err);
      } finally {
        inflightCids.delete(cid);
      }
    };

    const scanSidebar = () => {
      const rows = document.querySelectorAll('[data-sidebar-row-id], [data-cascade-id], [data-testid="conversation-row-sidebar"]');
      for (const row of rows) {
        inspectAndLocalizeRow(row);
      }
    };

    scanSidebar();
    if (window.__AG_TITLE_BOOT_TIMER__) {
      window.clearInterval(window.__AG_TITLE_BOOT_TIMER__);
      window.__AG_TITLE_BOOT_TIMER__ = null;
    }
    if (!getCsrfToken()) {
      let titleBootAttempts = 0;
      window.__AG_TITLE_BOOT_TIMER__ = window.setInterval(() => {
        titleBootAttempts += 1;
        const token = getCsrfToken();
        if (token || titleBootAttempts >= 20) {
          if (window.__AG_TITLE_BOOT_TIMER__) {
            window.clearInterval(window.__AG_TITLE_BOOT_TIMER__);
            window.__AG_TITLE_BOOT_TIMER__ = null;
          }
          if (token) scanSidebar();
        }
      }, 300);
    }
    if (window.__AG_TITLE_TIMER__) window.clearInterval(window.__AG_TITLE_TIMER__);
    window.__AG_TITLE_TIMER__ = window.setInterval(scanSidebar, 4000);
  }
}

module.exports = localize;



