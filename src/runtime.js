'use strict';

// Serialized into the isolated preload world. Keep this function self-contained.
function localize(window, dictionary, mountDashboard) {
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
    if (typeof mountDashboard === 'function') mountDashboard(window, document, readCsrfToken);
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



