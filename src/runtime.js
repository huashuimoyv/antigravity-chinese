'use strict';

// Serialized into the isolated preload world. Keep this function self-contained.
function enhance(window, mountDashboardOrLegacyDict, maybeMountDashboard) {
  if (window.top !== window || window.__AG_LOCAL_ZH__) return;
  if ((window.location.protocol !== 'https:' && window.location.protocol !== 'http:') || window.location.hostname !== '127.0.0.1') return;
  window.__AG_LOCAL_ZH__ = true;
  const document = window.document;
  const mountDashboard = typeof mountDashboardOrLegacyDict === 'function'
    ? mountDashboardOrLegacyDict
    : maybeMountDashboard;

  function start() {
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

module.exports = enhance;
