'use strict';

/**
 * Antigravity Pulse Dashboard — Top Titlebar Metrics Bar & History Usage Modal
 * Self-contained function serialized into Electron's isolated preload world.
 * Features inspired by MIT-licensed Antigrative Dashboard (TPS/TTFT/tool time,
 * model USD pricing & cache savings, quota pace forecast, and on-demand history
 * heatmap / iceberg / model breakdown dashboard), built zero-sidecar over local RPC.
 */
function installPulseDashboard(window, document, readCsrfTokenFn, options = {}) {
  const escHtml = s => String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

  const parseDurationSec = val => {
    if (typeof val === 'number') return Number.isFinite(val) && val >= 0 ? val : null;
    if (typeof val === 'string') {
      const m = val.trim().match(/^(\d+(?:\.\d+)?)s$/);
      if (m) {
        const n = Number(m[1]);
        return Number.isFinite(n) && n >= 0 ? n : null;
      }
      return null;
    }
    if (val && typeof val === 'object') {
      if (val.seconds === undefined && val.nanos === undefined) return null;
      const whole = Number(val.seconds ?? 0);
      const nanos = Number(val.nanos ?? 0);
      if (!Number.isFinite(whole) || whole < 0 || !Number.isFinite(nanos) || nanos < 0 || nanos >= 1e9) return null;
      return whole + nanos / 1e9;
    }
    return null;
  };

  const tokenCount = val => {
    if (typeof val === 'number') return Number.isFinite(val) && val >= 0 ? Math.floor(val) : null;
    if (typeof val === 'string' && /^\d+$/.test(val.trim())) {
      const n = Number(val.trim());
      return Number.isSafeInteger(n) && n >= 0 ? n : null;
    }
    return null;
  };

  const formatCompactTokens = n => {
    const num = Number(n) || 0;
    if (num >= 1e9) return (num / 1e9).toFixed(2) + 'B';
    if (num >= 1e6) return (num / 1e6).toFixed(2) + 'M';
    if (num >= 1e5) return (num / 1e3).toFixed(0) + 'k';
    if (num >= 1e3) return (num / 1e3).toFixed(1) + 'k';
    return String(Math.round(num));
  };

  const formatUsd = usd => {
    if (usd === null || usd === undefined || !Number.isFinite(usd)) return '—';
    if (usd === 0) return '$0.00';
    if (usd < 0.01) return '<$0.01';
    if (usd < 10) return '$' + usd.toFixed(2);
    if (usd < 100) return '$' + usd.toFixed(1);
    return '$' + Math.round(usd).toLocaleString();
  };

  const formatDurationMs = ms => {
    if (!Number.isFinite(ms) || ms <= 0) return '不足 1m';
    const totalMins = Math.floor(ms / 60000);
    const days = Math.floor(totalMins / 1440);
    const hours = Math.floor((totalMins % 1440) / 60);
    const mins = totalMins % 60;
    if (days > 0) return `${days}d${hours}h`;
    if (hours > 0) return `${hours}h${mins}m`;
    return `${Math.max(1, mins)}m`;
  };

  const formatSec = sec => {
    if (!Number.isFinite(sec) || sec < 0) return '—';
    if (sec < 1) return `${Math.round(sec * 1000)}ms`;
    if (sec < 60) return `${sec.toFixed(1)}s`;
    const mins = Math.floor(sec / 60);
    const rem = Math.round(sec % 60);
    return `${mins}m${rem}s`;
  };

  const toLocalDateKey = (tsMs, tzOffsetMinutes = 480) => {
    const d = new Date(tsMs + tzOffsetMinutes * 60000);
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const resolvePlaceholderModel = m => {
    if (!m) return '';
    const s = String(m).toLowerCase();
    if (s.includes('m525') || s.includes('m526') || s.includes('m527') || s.includes('m528')) return 'Gemini 4 Hydrogen';
    if (s.includes('m417') || s.includes('m418') || s.includes('m419')) return 'Gemini 4 Argon';
    if (s.includes('m668')) return 'Orchestrator (Argon)';
    if (s.includes('m670')) return 'Gemini 4 Carbon';
    if (s.includes('m318') || s.includes('m319') || s.includes('m320')) return 'Gemini 3.8 Flash';
    if (s.includes('m400') || s.includes('m401') || s.includes('m402')) return 'Claude Opus 5.5';
    if (s.includes('m403') || s.includes('m404') || s.includes('m405')) return 'Claude Sonnet 5.5';
    return String(m);
  };

  const TIER_PAREN_RE = /\s*\((extra[\s-]+high|xhigh|high|medium|med|low|minimal|thinking|max|tiered|orchestrator)\)\s*$/i;
  const TIER_SUFFIX_RE = /[\s-]+(extra[\s-]+high|xhigh|high|medium|med|low|minimal|thinking|max|tiered|orchestrator)$/i;
  const ORCH_PAREN_RE = /^orchestrator\s*\((.+)\)$/i;
  const ORCH_PREFIX_RE = /^orchestrator[\s-]+(.+)$/i;
  const GEMINI_CODENAME_MAP = {
    argon: 'Gemini 4 Argon',
    'argon trial': 'Gemini 4 Argon Trial',
    carbon: 'Gemini 4 Carbon',
    helium: 'Gemini Helium',
    hydrogen: 'Gemini 4 Hydrogen',
    neon: 'Gemini 4 Neon'
  };

  const normalizeModelName = raw => {
    const resolved = resolvePlaceholderModel(raw);
    let base = String(resolved || '').trim().replace(/(?:-20\d{6}|-n)+$/i, '').trim();
    if (!base) return 'Unknown';
    for (let i = 0; i < 3; i++) {
      let m = base.match(TIER_PAREN_RE) || base.match(TIER_SUFFIX_RE);
      if (m) {
        const rest = base.slice(0, m.index).trim();
        if (!rest) break;
        base = rest.replace(/-20\d{6}$/, '').trim();
        continue;
      }
      m = base.match(ORCH_PAREN_RE) || base.match(ORCH_PREFIX_RE);
      if (m && m[1].trim()) {
        base = m[1].trim();
        continue;
      }
      break;
    }
    base = base.replace(/\s+/g, ' ');
    if (!/[A-Z\s]/.test(base) && base.includes('-')) {
      base = base.replace(/(^|-)(\d+)-(\d)(?=$|-)/g, '$1$2.$3').replace(/-/g, ' ');
      base = base.split(' ').map(tok => (tok === 'gpt' ? 'GPT' : /^o\d/.test(tok) ? tok : /^[a-z]/.test(tok) ? tok[0].toUpperCase() + tok.slice(1) : tok)).join(' ');
    } else if (!/[A-Z\s]/.test(base) && !/^o\d/.test(base) && /^[a-z]/.test(base)) {
      base = base[0].toUpperCase() + base.slice(1);
    } else {
      base = base.replace(/(^|[\s-])(\d+)-(\d)(?=$|[\s-])/g, '$1$2.$3');
    }
    base = base
      .replace(/^gpt[\s-]+oss\b/i, 'GPT-OSS')
      .replace(/^(GPT-OSS\s+\d+)b\b/i, '$1B')
      .replace(/^gpt-(\d)/i, 'GPT $1')
      .replace(/^(o\d+)-(pro|mini|nano)\b/i, (_, o, suf) => `${o.toLowerCase()} ${suf[0].toUpperCase()}${suf.slice(1).toLowerCase()}`)
      .replace(/^claude\s+(\d+(?:\.\d+)?)\s+(opus|sonnet|haiku)\b/i, (_, v, f) => `Claude ${f[0].toUpperCase()}${f.slice(1).toLowerCase()} ${v}`)
      .replace(/\bflash[\s-]+lite\b/gi, 'Flash-Lite');
    const bareKey = base.replace(/^gemini\s+(?:\d+(?:\.\d+)?\s+)?/i, '').toLowerCase();
    if (Object.hasOwn(GEMINI_CODENAME_MAP, bareKey) && /^(?:gemini\b|argon|carbon|helium|hydrogen|neon)/i.test(base)) {
      return GEMINI_CODENAME_MAP[bareKey];
    }
    return base;
  };

  // Rates in USD per 1M tokens: [input, cacheRead, cacheWrite, output]
  const getModelPrice = (rawModel, dateStr = '') => {
    const k = normalizeModelName(rawModel).toLowerCase();
    const d = String(dateStr || '');
    const afterDec26 = !d || d >= '2026-12-01';
    const afterJan27 = Boolean(d && d >= '2027-01-01');
    if (/^gemini (?:4 )?neon\b/.test(k)) return { base: [3, 0.15, 0, 15] };
    if (/^gemini (?:4 )?helium\b/.test(k)) return { base: [1.5, 0.075, 0, 7.5] };
    if (/^gemini (?:4 )?hydrogen\b/.test(k)) return { base: [1.5, 0.075, 0, 7.5] };
    if (/^gemini (?:4 )?(carbon|argon)\b/.test(k)) return afterDec26 ? { base: [4, 0.2, 0, 20] } : { base: [2, 0.1, 0, 10] };
    if (/^gemini 3\.[678] flash\b/.test(k)) return afterJan27 ? { base: [1.5, 0.15, 0, 7.5] } : { base: [0.75, 0.075, 0, 3.75] };
    if (/^gemini 3\.5 flash[\s-]lite\b/.test(k)) return { base: [0.3, 0.03, 0, 2.5] };
    if (/^gemini 3\.1 flash[\s-]lite\b/.test(k)) return { base: [0.25, 0.025, 0, 1.5] };
    if (/^gemini 2\.5 flash[\s-]lite\b/.test(k)) return { base: [0.1, 0.01, 0, 0.4] };
    if (/^gemini 2\.5 flash\b/.test(k)) return { base: [0.3, 0.03, 0, 2.5] };
    if (/^gemini 2\.0 flash\b/.test(k)) return { base: [0.1, 0.025, 0, 0.4] };
    if (/^gemini (?:3(?:\.\d+)? )?flash\b/.test(k)) return { base: [0.5, 0.05, 0, 3] };
    if (/^gemini 2\.5 pro\b/.test(k)) return { base: [1.25, 0.125, 0, 10], longAt: 200000, long: [2.5, 0.25, 0, 15] };
    if (/^gemini (?:3(?:\.\d+)? )?pro\b/.test(k)) return { base: [2, 0.2, 0, 12], longAt: 200000, long: [4, 0.4, 0, 18] };
    if (/^claude (?:opus 5\.5|5\.5 opus)\b/.test(k)) return { base: [4, 0.2, 5, 20] };
    if (/^claude (?:sonnet 5\.5|5\.5 sonnet)\b/.test(k)) return { base: [2, 0.1, 2.5, 10] };
    if (/^claude (?:haiku 5\.5|5\.5 haiku)\b/.test(k)) return { base: [0.1, 0.01, 0.125, 0.5], longAt: 100000, long: [0.5, 0.05, 0.625, 2.5] };
    if (/^claude (?:opus 4\.[56]|4\.[56] opus)\b/.test(k)) return { base: [5, 0.5, 6.25, 25] };
    if (/^claude (?:opus (?:3|4(?:\.1)?)|(?:3|4(?:\.1)?) opus)\b/.test(k)) return { base: [15, 1.5, 18.75, 75] };
    if (/^claude opus\b/.test(k)) return { base: [5, 0.5, 6.25, 25] };
    if (/^claude (?:sonnet|[\d.]+ sonnet)\b/.test(k)) return { base: [3, 0.3, 3.75, 15] };
    if (/^claude (?:haiku 3\.5|3\.5 haiku)\b/.test(k)) return { base: [0.8, 0.08, 1, 4] };
    if (/^claude (?:haiku|[\d.]+ haiku)\b/.test(k)) return { base: [1, 0.1, 1.25, 5] };
    if (/^gpt 5\.4 nano\b/.test(k)) return { base: [0.2, 0.02, 0.2, 1.25] };
    if (/^gpt 5\.4 mini\b/.test(k)) return { base: [0.75, 0.075, 0.75, 4.5] };
    if (/^gpt 5\.4\b/.test(k)) return { base: [2.5, 0.25, 2.5, 15], longAt: 272000, long: [5, 0.5, 5, 22.5] };
    if (/^gpt 5 mini\b/.test(k)) return { base: [0.25, 0.025, 0.25, 2] };
    if (/^gpt 5\b/.test(k)) return { base: [1.25, 0.125, 1.25, 10] };
    if (/^gpt-oss 120b\b/.test(k)) return { base: [0.15, 0.075, 0.15, 0.6] };
    if (/^gpt 4\.1\b/.test(k)) return { base: [2, 0.5, 2, 8] };
    if (/^gpt 4o\b/.test(k)) return { base: [2.5, 1.25, 2.5, 10] };
    if (/^o3 pro\b/.test(k)) return { base: [20, 5, 20, 80] };
    if (/^o3\b/.test(k)) return { base: [2, 0.5, 2, 8] };
    if (/^o4 mini\b/.test(k)) return { base: [1.1, 0.275, 1.1, 4.4] };
    return null;
  };

  const estimateUsageCost = (stats, rawModel, dateStr = '') => {
    const price = getModelPrice(rawModel, dateStr);
    if (!price) return { costUsd: null, savedUsd: null, rate: null };
    const uncached = Number(stats.uncached) || 0;
    const cacheRead = Number(stats.cacheRead) || 0;
    const cacheWrite = Number(stats.cacheWrite) || 0;
    const output = Number(stats.output) || 0;
    const reqs = Math.max(1, Number(stats.requests) || 1);
    const totalIn = uncached + cacheRead + cacheWrite;
    const avgIn = totalIn / reqs;
    const rate = price.long && price.longAt && avgIn > price.longAt ? price.long : price.base;
    const costUsd = (uncached * rate[0] + cacheRead * rate[1] + cacheWrite * rate[2] + output * rate[3]) / 1e6;
    const savedUsd = (cacheRead * Math.max(0, rate[0] - rate[1])) / 1e6;
    return { costUsd, savedUsd, rate };
  };

  const unionIntervalSeconds = ranges => {
    const valid = [];
    for (const [s, e] of ranges) {
      if (Number.isFinite(s) && Number.isFinite(e) && e > s) valid.push([s, e]);
    }
    if (!valid.length) return 0;
    valid.sort((a, b) => a[0] - b[0]);
    let totalMs = 0;
    let [curS, curE] = valid[0];
    for (let i = 1; i < valid.length; i++) {
      const [s, e] = valid[i];
      if (s <= curE) {
        if (e > curE) curE = e;
      } else {
        totalMs += curE - curS;
        curS = s;
        curE = e;
      }
    }
    totalMs += curE - curS;
    return totalMs / 1000;
  };

  const parseSessionMetrics = (generatorList, stepsList = []) => {
    const list = Array.isArray(generatorList) ? generatorList : [];
    const seenIds = new Set();
    let latestMeta = null;
    let latestModel = '';
    let latestUsage = null;
    let checkpointIdx = -1;

    let totalUncached = 0;
    let totalCacheRead = 0;
    let totalCacheWrite = 0;
    let totalOutput = 0;
    let totalResponseOut = 0;
    let totalThinkingOut = 0;
    let totalRequests = 0;
    let totalCostUsd = 0;
    let totalSavedUsd = 0;
    let hasPricedRequest = false;

    let streamingSecSum = 0;
    let sampledRespTokens = 0;
    let ttftSecSum = 0;
    let ttftCount = 0;
    let lastTtft = null;
    let modelSecSum = 0;
    let peakTps = null;
    let lastTps = null;
    const recentTps = [];

    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      const cm = item?.chatModel;
      const itemModel = cm?.modelDisplayName || cm?.responseModel || item?.plannerConfig?.modelName || cm?.usage?.model || cm?.model || '';
      if (itemModel) latestModel = normalizeModelName(itemModel);

      if (cm) {
        const csm = cm.chatStartMetadata;
        if (csm && typeof csm.checkpointIndex === 'number') checkpointIdx = csm.checkpointIndex;
        if (csm?.contextWindowMetadata) latestMeta = csm.contextWindowMetadata;
      }
      if (!cm?.usage) continue;
      const u = cm.usage;
      const dedupId = u.responseId ? `r:${u.apiProvider || ''}:${u.responseId}` : (u.messageId ? `m:${u.messageId}` : `i:${i}`);
      if (seenIds.has(dedupId)) continue;
      seenIds.add(dedupId);

      latestUsage = u;
      totalRequests++;

      const uncached = tokenCount(u.inputTokens) ?? 0;
      const cacheRead = tokenCount(u.cacheReadTokens) ?? 0;
      const cacheWrite = tokenCount(u.cacheWriteTokens) ?? 0;
      const output = tokenCount(u.outputTokens) ?? 0;
      const visible = tokenCount(u.responseOutputTokens);
      const thinking = tokenCount(u.thinkingOutputTokens);
      const responseTokens = visible !== null
        ? visible
        : (thinking !== null ? Math.max(0, output - thinking) : output);

      totalUncached += uncached;
      totalCacheRead += cacheRead;
      totalCacheWrite += cacheWrite;
      totalOutput += output;
      totalResponseOut += responseTokens;
      totalThinkingOut += thinking ?? 0;

      const reqModel = itemModel || latestModel;
      const costInfo = estimateUsageCost({ uncached, cacheRead, cacheWrite, output, requests: 1 }, reqModel);
      if (costInfo.costUsd !== null) {
        hasPricedRequest = true;
        totalCostUsd += costInfo.costUsd;
        totalSavedUsd += costInfo.savedUsd || 0;
      }

      const dur = parseDurationSec(cm.streamingDuration);
      const ttft = parseDurationSec(cm.timeToFirstToken);
      if (ttft !== null) {
        ttftSecSum += ttft;
        ttftCount++;
        lastTtft = ttft;
      }
      modelSecSum += (ttft ?? 0) + (dur ?? 0);

      // Guard against buffered sub-second spikes (TTFT >> stream duration) and corrupted scopes
      const scopeValid = !(visible !== null && visible > output) && !(thinking !== null && thinking > output);
      const bufferedOutlier = dur !== null && dur < 0.25 && ttft !== null && ttft >= 2 && ttft >= dur * 20;
      if (scopeValid && !bufferedOutlier && dur !== null && dur > 0 && responseTokens > 0) {
        const tps = responseTokens / dur;
        if (Number.isFinite(tps) && tps > 0 && tps < 2000) {
          streamingSecSum += dur;
          sampledRespTokens += responseTokens;
          lastTps = tps;
          if (peakTps === null || tps > peakTps) peakTps = tps;
          if (recentTps.length >= 12) recentTps.shift();
          recentTps.push(Math.round(tps * 10) / 10);
        }
      }
    }

    const toolRanges = [];
    for (const s of (Array.isArray(stepsList) ? stepsList : [])) {
      const isTool = /SEARCH_WEB|BROWSE|RUN_COMMAND|COMMAND|READ|WRITE|EDIT|CODE_ACTION|TOOL|MCP|LIST|GREP|VIEW|FIND|TERMINAL/i.test(String(s?.type || '')) || Boolean(s?.metadata?.toolCall);
      if (!isTool) continue;
      const startMs = Date.parse(s?.metadata?.startedAt || s?.metadata?.createdAt || '');
      const endMs = Date.parse(s?.metadata?.completedAt || '');
      if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs > startMs) {
        toolRanges.push([startMs, endMs]);
      }
    }
    const toolSeconds = unionIntervalSeconds(toolRanges);

    const max = Number(latestMeta?.maxContextTokens) || 256000;
    const latestUncached = tokenCount(latestUsage?.inputTokens) ?? 0;
    const latestCacheRead = tokenCount(latestUsage?.cacheReadTokens) ?? 0;
    const latestCacheWrite = tokenCount(latestUsage?.cacheWriteTokens) ?? 0;
    const latestOut = tokenCount(latestUsage?.outputTokens) ?? 0;
    const latestThink = tokenCount(latestUsage?.thinkingOutputTokens) ?? 0;
    const usedFromUsage = latestUncached + latestCacheRead + latestCacheWrite;
    const used = Number(latestMeta?.estimatedTokensUsed) || usedFromUsage || 0;
    const pct = max > 0 ? Math.min(100, (used / max) * 100) : 0;

    let sysTokens = 0;
    let toolsTokens = 0;
    let msgTokens = 0;
    let topChildren = [];
    const groups = latestMeta?.tokenBreakdown?.groups;
    if (Array.isArray(groups) && groups.length > 0) {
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
    } else if (used > 0) {
      msgTokens = used;
    }

    const totalInput = totalUncached + totalCacheRead + totalCacheWrite;
    const latestInput = latestUncached + latestCacheRead + latestCacheWrite;
    const sessionCacheRate = totalInput > 0 ? Math.round((totalCacheRead / totalInput) * 100) : null;
    const latestCacheRate = latestInput > 0 ? Math.round((latestCacheRead / latestInput) * 100) : null;
    const weightedTps = streamingSecSum > 0 ? sampledRespTokens / streamingSecSum : null;
    const avgTtft = ttftCount > 0 ? ttftSecSum / ttftCount : null;
    const modelPriceInfo = getModelPrice(latestModel);

    return {
      modelName: latestModel || 'Gemini',
      used,
      max,
      pct,
      sysTokens,
      toolsTokens,
      msgTokens,
      topChildren,
      checkpointIdx,
      totalRequests,
      latestUncached,
      latestCacheRead,
      latestCacheWrite,
      latestOut,
      latestThink,
      latestCacheRate,
      totalUncached,
      totalCacheRead,
      totalCacheWrite,
      totalOutput,
      totalResponseOut,
      totalThinkingOut,
      sessionCacheRate,
      costUsd: hasPricedRequest ? totalCostUsd : null,
      savedUsd: hasPricedRequest ? totalSavedUsd : null,
      rate: modelPriceInfo ? modelPriceInfo.base : null,
      weightedTps,
      lastTps,
      peakTps,
      recentTps,
      avgTtft,
      lastTtft,
      modelSeconds: modelSecSum,
      toolSeconds,
      sig: `${used}:${max}:${totalRequests}:${totalCacheRead}:${totalOutput}:${weightedTps ? weightedTps.toFixed(1) : 'x'}:${toolSeconds.toFixed(1)}:${latestModel}`
    };
  };

  const computeQuotaPace = (remainingFraction, resetTimeIso, windowKind = '5h', nowMs = Date.now()) => {
    const frac = Number(remainingFraction);
    if (!Number.isFinite(frac)) return null;
    const clamped = Math.max(0, Math.min(1, frac));
    if (clamped <= 0) {
      return { status: 'depleted', label: '已耗尽 · 等待重置', color: '#f43f5e', projectedEndPct: 0, etaMs: 0 };
    }
    const resetMs = resetTimeIso ? Date.parse(resetTimeIso) : NaN;
    if (!Number.isFinite(resetMs)) return null;
    const remMs = resetMs - nowMs;
    if (remMs <= 0) {
      return { status: 'resetting', label: '即将重置', color: '#34d399', projectedEndPct: Math.round(clamped * 100), etaMs: null };
    }
    const windowMs = windowKind === 'weekly' ? 7 * 24 * 3600000 : (windowKind === 'daily' ? 24 * 3600000 : 5 * 3600000);
    const minWarmupMs = windowKind === 'weekly' ? 60 * 60000 : (windowKind === 'daily' ? 15 * 60000 : 5 * 60000);
    const elapsedMs = Math.max(0, windowMs - remMs);
    const usedFrac = 1 - clamped;
    if (usedFrac < 0.02 || elapsedMs < minWarmupMs) {
      return { status: 'calm', label: '消耗平缓 · 裕量充足', color: '#34d399', projectedEndPct: Math.round(clamped * 100), etaMs: null };
    }
    const burnPerMs = usedFrac / elapsedMs;
    const etaMs = clamped / burnPerMs;
    const projectedEndPct = Math.max(0, Math.round((clamped - burnPerMs * remMs) * 100));
    if (etaMs >= remMs * 1.15) {
      return { status: 'safe', label: `稳撑到重置 (预计余 ${projectedEndPct}%)`, color: '#34d399', projectedEndPct, etaMs };
    }
    if (etaMs >= remMs * 0.92) {
      return { status: 'tight', label: `节奏偏紧 (预计余 ${projectedEndPct}%)`, color: '#fbbf24', projectedEndPct, etaMs };
    }
    return { status: 'fast', label: `偏快 · 约 ${formatDurationMs(etaMs)} 后耗尽`, color: '#f43f5e', projectedEndPct: 0, etaMs };
  };

  const aggregateUsageHistory = (conversations, { rangeDays = 0, nowMs = Date.now(), tzOffsetMinutes = 480 } = {}) => {
    const cutoffMs = rangeDays > 0 ? nowMs - rangeDays * 86400000 : 0;
    const byDay = new Map();
    const byModel = new Map();
    let totalCostUsd = 0;
    let totalSavedUsd = 0;
    let totalUncached = 0;
    let totalCacheRead = 0;
    let totalCacheWrite = 0;
    let totalOutput = 0;
    let totalRequests = 0;
    let conversationCount = 0;

    for (const conv of (Array.isArray(conversations) ? conversations : [])) {
      const tsMs = Number(conv.timestampMs) || nowMs;
      if (cutoffMs > 0 && tsMs < cutoffMs) continue;
      const dayKey = toLocalDateKey(tsMs, tzOffsetMinutes);
      let convHasData = false;
      const seenIds = new Set();

      for (let i = 0; i < (conv.generators || []).length; i++) {
        const item = conv.generators[i];
        const cm = item?.chatModel;
        if (!cm?.usage) continue;
        const u = cm.usage;
        const dedupId = u.responseId ? `r:${u.apiProvider || ''}:${u.responseId}` : (u.messageId ? `m:${u.messageId}` : `i:${i}`);
        if (seenIds.has(dedupId)) continue;
        seenIds.add(dedupId);

        const uncached = tokenCount(u.inputTokens) ?? 0;
        const cacheRead = tokenCount(u.cacheReadTokens) ?? 0;
        const cacheWrite = tokenCount(u.cacheWriteTokens) ?? 0;
        const output = tokenCount(u.outputTokens) ?? 0;
        if (uncached + cacheRead + cacheWrite + output <= 0) continue;

        convHasData = true;
        const rawModel = cm.modelDisplayName || cm.responseModel || item?.plannerConfig?.modelName || u.model || cm.model || 'Unknown';
        const model = normalizeModelName(rawModel);
        const { costUsd, savedUsd } = estimateUsageCost({ uncached, cacheRead, cacheWrite, output, requests: 1 }, model, dayKey);
        const cUsd = costUsd ?? 0;
        const sUsd = savedUsd ?? 0;

        totalRequests++;
        totalUncached += uncached;
        totalCacheRead += cacheRead;
        totalCacheWrite += cacheWrite;
        totalOutput += output;
        totalCostUsd += cUsd;
        totalSavedUsd += sUsd;

        let dRow = byDay.get(dayKey);
        if (!dRow) {
          dRow = { date: dayKey, uncached: 0, cacheRead: 0, cacheWrite: 0, output: 0, total: 0, requests: 0, costUsd: 0, savedUsd: 0 };
          byDay.set(dayKey, dRow);
        }
        dRow.uncached += uncached;
        dRow.cacheRead += cacheRead;
        dRow.cacheWrite += cacheWrite;
        dRow.output += output;
        dRow.total += uncached + cacheRead + cacheWrite + output;
        dRow.requests += 1;
        dRow.costUsd += cUsd;
        dRow.savedUsd += sUsd;

        let mRow = byModel.get(model);
        if (!mRow) {
          mRow = { model, uncached: 0, cacheRead: 0, cacheWrite: 0, output: 0, total: 0, requests: 0, costUsd: 0, savedUsd: 0, priced: false };
          byModel.set(model, mRow);
        }
        mRow.uncached += uncached;
        mRow.cacheRead += cacheRead;
        mRow.cacheWrite += cacheWrite;
        mRow.output += output;
        mRow.total += uncached + cacheRead + cacheWrite + output;
        mRow.requests += 1;
        if (costUsd !== null) {
          mRow.priced = true;
          mRow.costUsd += cUsd;
          mRow.savedUsd += sUsd;
        }
      }
      if (convHasData) conversationCount++;
    }

    const days = Array.from(byDay.values()).sort((a, b) => a.date.localeCompare(b.date));
    const models = Array.from(byModel.values()).sort((a, b) => (b.costUsd - a.costUsd) || (b.total - a.total));
    const totalInput = totalUncached + totalCacheRead + totalCacheWrite;
    const cacheHitRate = totalInput > 0 ? Math.round((totalCacheRead / totalInput) * 100) : 0;

    return {
      conversationCount,
      totalRequests,
      totalUncached,
      totalCacheRead,
      totalCacheWrite,
      totalOutput,
      totalTokens: totalInput + totalOutput,
      cacheHitRate,
      totalCostUsd,
      totalSavedUsd,
      days,
      models
    };
  };

  if (options && options.exportHelpersOnly) {
    return {
      parseDurationSec,
      tokenCount,
      formatCompactTokens,
      formatUsd,
      formatDurationMs,
      formatSec,
      toLocalDateKey,
      normalizeModelName,
      getModelPrice,
      estimateUsageCost,
      parseSessionMetrics,
      computeQuotaPace,
      aggregateUsageHistory
    };
  }

  if (!window || !document) return;
  if (window.__AG_PULSE_DASHBOARD__) return;
  if (typeof window.fetch !== 'function') return;
  window.__AG_PULSE_DASHBOARD__ = true;

  const getCsrfToken = () => {
    if (typeof readCsrfTokenFn === 'function') return readCsrfTokenFn(window, document);
    try {
      const t = window.__APP_CONFIG__?.csrfToken;
      if (typeof t === 'string' && t.trim()) return t.trim();
    } catch {}
    try {
      const s = window.localStorage?.getItem('agy_session_csrf_token');
      if (typeof s === 'string' && s.trim()) return s.trim();
    } catch {}
    return null;
  };

  // Inject clean, theme-aware styles for inline bar, popovers, and usage modal
  const injectDashboardStyles = () => {
    if (document.getElementById('ag-pulse-dashboard-style')) return;
    const style = document.createElement('style');
    style.id = 'ag-pulse-dashboard-style';
    style.setAttribute('data-local-zh', 'off');
    style.textContent = `
      [data-ag-pulse-bar] {
        display: inline-flex;
        align-items: center;
        gap: 2px;
        height: 26px;
        padding: 0 4px;
        margin-right: 4px;
        border-radius: 8px;
        border: 1px solid var(--border, rgba(128, 128, 128, 0.2));
        background: rgba(128, 128, 128, 0.06);
        min-width: 0;
        flex-shrink: 0;
        user-select: none;
        app-region: no-drag;
        -webkit-app-region: no-drag;
        font-variant-numeric: tabular-nums;
      }
      .ag-pulse-pill {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        height: 20px;
        padding: 0 6px;
        border-radius: 6px;
        border: 1px solid transparent;
        background: transparent;
        color: var(--muted-foreground, #6b7280);
        font-size: 11.5px;
        line-height: 1;
        white-space: nowrap;
        flex-shrink: 0;
        cursor: pointer;
        app-region: no-drag;
        -webkit-app-region: no-drag;
        transition: background-color 0.14s ease, color 0.14s ease, border-color 0.14s ease;
        outline: none;
      }
      .ag-pulse-pill:hover,
      .ag-pulse-pill[data-active="true"] {
        background: var(--secondary, rgba(128, 128, 128, 0.14));
        color: var(--foreground, inherit);
        border-color: var(--border, rgba(128, 128, 128, 0.22));
      }
      .ag-pulse-dot {
        width: 6px;
        height: 6px;
        border-radius: 999px;
        flex-shrink: 0;
      }
      #ag-pulse-popover {
        position: fixed;
        z-index: 9999;
        width: 352px;
        max-width: calc(100vw - 24px);
        max-height: min(76vh, 560px);
        overflow-y: auto;
        padding: 12px 14px;
        border-radius: 12px;
        border: 1px solid var(--border, rgba(128, 128, 128, 0.26));
        background: var(--card, var(--background, #ffffff));
        color: var(--foreground, #111827);
        box-shadow: 0 14px 36px rgba(0, 0, 0, 0.22);
        backdrop-filter: blur(16px);
        font-size: 12px;
        line-height: 1.45;
        app-region: no-drag;
        -webkit-app-region: no-drag;
        font-variant-numeric: tabular-nums;
      }
      .ag-pop-tabs {
        display: flex;
        align-items: center;
        gap: 4px;
        margin-bottom: 10px;
        padding-bottom: 8px;
        border-bottom: 1px solid var(--border, rgba(128, 128, 128, 0.18));
      }
      .ag-pop-tab {
        padding: 4px 8px;
        border-radius: 6px;
        border: none;
        background: transparent;
        color: var(--muted-foreground, #6b7280);
        font-size: 11.5px;
        font-weight: 500;
        cursor: pointer;
      }
      .ag-pop-tab[data-active="true"] {
        background: var(--secondary, rgba(128, 128, 128, 0.14));
        color: var(--foreground, inherit);
        font-weight: 600;
      }
      .ag-kv-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 2.5px 0;
        font-size: 11.5px;
      }
      .ag-kv-label {
        color: var(--muted-foreground, #6b7280);
      }
      .ag-kv-val {
        color: var(--foreground, inherit);
        font-weight: 500;
        text-align: right;
      }
      .ag-bar-track {
        width: 100%;
        height: 6px;
        border-radius: 999px;
        background: rgba(128, 128, 128, 0.18);
        overflow: hidden;
        display: flex;
        margin: 5px 0 8px;
      }
      .ag-btn-subtle {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        font-size: 11.5px;
        padding: 4px 10px;
        border-radius: 7px;
        border: 1px solid var(--border, rgba(128, 128, 128, 0.25));
        background: var(--secondary, rgba(128, 128, 128, 0.1));
        color: var(--foreground, inherit);
        cursor: pointer;
        font-weight: 500;
        transition: opacity 0.12s ease;
      }
      .ag-btn-subtle:hover { opacity: 0.85; }
      #ag-usage-modal-backdrop {
        position: fixed;
        inset: 0;
        z-index: 10020;
        background: rgba(0, 0, 0, 0.45);
        backdrop-filter: blur(4px);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 20px;
        app-region: no-drag;
        -webkit-app-region: no-drag;
      }
      #ag-usage-modal {
        width: 100%;
        max-width: 780px;
        max-height: 86vh;
        overflow-y: auto;
        border-radius: 14px;
        border: 1px solid var(--border, rgba(128, 128, 128, 0.26));
        background: var(--card, var(--background, #ffffff));
        color: var(--foreground, #111827);
        box-shadow: 0 22px 56px rgba(0, 0, 0, 0.32);
        padding: 18px 20px;
        font-size: 12px;
        font-variant-numeric: tabular-nums;
      }
      .ag-kpi-grid {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 10px;
        margin: 12px 0 16px;
      }
      .ag-kpi-card {
        padding: 10px 12px;
        border-radius: 10px;
        border: 1px solid var(--border, rgba(128, 128, 128, 0.18));
        background: var(--secondary, rgba(128, 128, 128, 0.06));
      }
      .ag-heatmap-grid {
        display: grid;
        grid-template-rows: repeat(7, 11px);
        grid-auto-flow: column;
        grid-auto-columns: 11px;
        gap: 3px;
        overflow-x: auto;
        padding: 4px 0;
      }
      .ag-heatmap-cell {
        width: 11px;
        height: 11px;
        border-radius: 2.5px;
      }
      .ag-iceberg-wrap {
        display: flex;
        align-items: flex-end;
        gap: 5px;
        height: 112px;
        padding: 8px 4px 2px;
        border-bottom: 1px solid var(--border, rgba(128, 128, 128, 0.18));
      }
      .ag-iceberg-col {
        flex: 1;
        min-width: 12px;
        height: 100%;
        display: flex;
        flex-direction: column;
        justify-content: flex-end;
        align-items: center;
        gap: 1px;
      }
      .ag-usage-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 11.5px;
      }
      .ag-usage-table th {
        text-align: left;
        font-weight: 500;
        color: var(--muted-foreground, #6b7280);
        padding: 6px 8px;
        border-bottom: 1px solid var(--border, rgba(128, 128, 128, 0.2));
        white-space: nowrap;
      }
      .ag-usage-table td {
        padding: 7px 8px;
        border-bottom: 1px solid rgba(128, 128, 128, 0.12);
        white-space: nowrap;
      }
      .ag-usage-table tr:hover td {
        background: rgba(128, 128, 128, 0.06);
      }
    `;
    const target = document.head || document.documentElement;
    if (target) target.appendChild(style);
  };

  const sessionCache = new Map();
  const inflightSession = new Set();
  const historyMetaCache = new Map();
  let cachedQuota = null;
  let lastQuotaFetchTime = 0;

  let activeTab = null; // null | 'speed' | 'cache' | 'quota'
  let modalOpen = false;
  let modalRangeDays = 30;
  let modalIcebergMode = 'day'; // 'day' | 'week'
  let modalSelectedModel = '';
  let historyState = { scanning: false, done: 0, total: 0, data: null, error: '', updatedAt: 0 };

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
      console.error('[ag-pulse]', err);
    }
  };

  const rpcPost = async (method, body) => {
    const token = getCsrfToken();
    if (!token) return null;
    const res = await window.fetch(`/exa.language_server_pb.LanguageServerService/${method}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Connect-Protocol-Version': '1',
        'x-codeium-csrf-token': token
      },
      body: JSON.stringify(body || {})
    });
    if (!res.ok) return null;
    return await res.json();
  };

  const fetchSessionData = async (cid, force = false, includeSteps = false) => {
    if (!cid || cid === '_new' || inflightSession.has(cid)) return;
    const existing = sessionCache.get(cid);
    if (existing && !force && !includeSteps && Date.now() - existing.updatedAt < 12000) return;
    inflightSession.add(cid);
    try {
      const metaRes = await rpcPost('GetCascadeTrajectoryGeneratorMetadata', { cascadeId: cid, includeMessages: false });
      const generators = metaRes?.generatorMetadata || [];
      let steps = existing?.steps || [];
      if (includeSteps || (!existing?.stepsFetchedAt || Date.now() - existing.stepsFetchedAt > 30000)) {
        try {
          const stepRes = await rpcPost('GetCascadeTrajectorySteps', { cascadeId: cid, stepOffset: 0, stepLimit: 300 });
          if (Array.isArray(stepRes?.steps)) steps = stepRes.steps;
        } catch {}
      }
      const metrics = parseSessionMetrics(generators, steps);
      metrics.generators = generators;
      metrics.steps = steps;
      metrics.stepsFetchedAt = Date.now();
      metrics.updatedAt = Date.now();
      sessionCache.set(cid, metrics);
      renderAll();
    } catch {} finally {
      inflightSession.delete(cid);
    }
  };

  const parseQuotaGroups = groups => {
    if (!Array.isArray(groups)) return null;
    const res = { gemini5h: null, geminiDaily: null, geminiWeekly: null, claude5h: null, claudeDaily: null, claudeWeekly: null, argonWeekly: null };
    const nowMs = Date.now();
    for (const g of groups) {
      const dName = (g.displayName || '').toLowerCase();
      for (const b of (g.buckets || [])) {
        const bId = (b.bucketId || '').toLowerCase();
        const bName = (b.displayName || '').toLowerCase();
        const rawFrac = Number(b.remainingFraction);
        const frac = Number.isFinite(rawFrac) ? Math.max(0, Math.min(1, rawFrac)) : 0;
        const pct = Math.round(frac * 100);
        const is5h = b.window === '5h' || bId.includes('5h');
        const isDaily = !is5h && (b.window === 'daily' || bId.includes('daily') || bName.includes('daily'));
        const windowKind = is5h ? '5h' : (isDaily ? 'daily' : 'weekly');
        const resetMs = b.resetTime ? Date.parse(b.resetTime) : NaN;
        const countdown = Number.isFinite(resetMs) ? (resetMs <= nowMs ? '即将重置' : formatDurationMs(resetMs - nowMs)) : '';
        const pace = computeQuotaPace(frac, b.resetTime, windowKind, nowMs);
        const item = { name: b.displayName, pct, countdown, rawFraction: frac, resetTime: b.resetTime || '', pace };
        if (dName.includes('argon') || (dName.includes('gemini 4') && !dName.includes('hydrogen') && !dName.includes('carbon') && !dName.includes('neon') && !dName.includes('helium')) || bId.includes('argon')) {
          res.argonWeekly = item;
        } else if (dName.includes('claude') || dName.includes('gpt') || bId.includes('3p')) {
          if (is5h) res.claude5h = item;
          else if (isDaily) res.claudeDaily = item;
          else res.claudeWeekly = item;
        } else if (dName.includes('gemini')) {
          if (is5h) res.gemini5h = item;
          else if (isDaily) res.geminiDaily = item;
          else res.geminiWeekly = item;
        }
      }
    }
    return res;
  };

  const fetchUserQuotaSummary = async (force = false) => {
    const now = Date.now();
    if (!force && cachedQuota && (now - lastQuotaFetchTime < 15000)) return cachedQuota;
    try {
      const json = await rpcPost('RetrieveUserQuotaSummary', {});
      const groups = json?.response?.groups || [];
      if (groups.length > 0 || !cachedQuota) {
        cachedQuota = parseQuotaGroups(groups);
        lastQuotaFetchTime = now;
        renderAll();
      }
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
    if (candidate.includes('argon') || candidate.includes('m417') || candidate.includes('m418') || candidate.includes('m419') || candidate.includes('m668')) {
      return 'argon';
    }
    if (candidate.includes('claude') || candidate.includes('sonnet') || candidate.includes('opus') || candidate.includes('gpt') ||
        candidate.includes('m400') || candidate.includes('m401') || candidate.includes('m402') ||
        candidate.includes('m403') || candidate.includes('m404') || candidate.includes('m405')) {
      return 'claude';
    }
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
      target = quota.claude5h || quota.claudeDaily || quota.claudeWeekly;
      prefix = quota.claude5h ? '5h额度' : (quota.claudeDaily ? '日额度' : '周额度');
    } else {
      target = quota.gemini5h || quota.geminiDaily || quota.geminiWeekly;
      prefix = quota.gemini5h ? '5h额度' : (quota.geminiDaily ? '日额度' : '周额度');
    }
    if (!target) return null;
    const color = target.pct >= 50 ? '#34d399' : (target.pct >= 20 ? '#fbbf24' : '#f43f5e');
    return { prefix, pct: target.pct, countdown: target.countdown, color, pace: target.pace };
  };

  const scanHistoryUsage = async (forceRefresh = false) => {
    if (historyState.scanning) return;
    historyState.scanning = true;
    historyState.error = '';
    renderModal();
    try {
      const summariesRes = await rpcPost('GetAllCascadeTrajectories', {});
      const rawMap = summariesRes?.trajectorySummaries || {};
      const entries = [];
      for (const [cid, meta] of Object.entries(rawMap)) {
        if (!cid || cid === '_new') continue;
        const mtime = Date.parse(meta?.lastModifiedTime || meta?.createdTime || '') || Date.now();
        entries.push({ cid, mtime, stamp: `${meta?.lastModifiedTime || ''}:${meta?.stepCount || 0}` });
      }
      // Fallback: include active/sidebar conversations if summary map unavailable
      if (entries.length === 0) {
        const seen = new Set();
        const activeCid = getActiveCascadeId();
        if (activeCid) { seen.add(activeCid); entries.push({ cid: activeCid, mtime: Date.now(), stamp: 'live' }); }
        for (const el of document.querySelectorAll('[data-sidebar-row-id], [data-cascade-id]')) {
          const cid = el.getAttribute('data-sidebar-row-id') || el.getAttribute('data-cascade-id');
          if (cid && cid !== '_new' && !seen.has(cid)) {
            seen.add(cid);
            entries.push({ cid, mtime: Date.now(), stamp: 'sidebar' });
          }
        }
      }
      entries.sort((a, b) => b.mtime - a.mtime);
      const targets = entries.slice(0, 120);
      historyState.total = targets.length;
      historyState.done = 0;
      renderModal();

      const results = [];
      let cursor = 0;
      const worker = async () => {
        while (cursor < targets.length) {
          const item = targets[cursor++];
          const cached = historyMetaCache.get(item.cid);
          if (!forceRefresh && cached && cached.stamp === item.stamp) {
            results.push(cached.record);
          } else {
            try {
              const res = await rpcPost('GetCascadeTrajectoryGeneratorMetadata', { cascadeId: item.cid, includeMessages: false });
              const record = { cid: item.cid, timestampMs: item.mtime, generators: res?.generatorMetadata || [] };
              historyMetaCache.set(item.cid, { stamp: item.stamp, record });
              results.push(record);
            } catch {}
          }
          historyState.done++;
          if (historyState.done % 4 === 0 || historyState.done === historyState.total) {
            historyState.rawRecords = results.slice();
            renderModal();
          }
        }
      };
      const concurrency = Math.min(4, Math.max(1, targets.length));
      await Promise.all(Array.from({ length: concurrency }, () => worker()));
      historyState.rawRecords = results;
      historyState.updatedAt = Date.now();
    } catch (err) {
      historyState.error = err?.message || '历史数据读取失败';
    } finally {
      historyState.scanning = false;
      renderModal();
    }
  };

  const hasNativeContextIndicator = () => Boolean(document.querySelector('[data-testid="context-usage-indicator"]'));

  const buildSpeedCardHtml = info => {
    if (!info || info.totalRequests === 0) {
      return `<div style="padding:10px 2px;color:var(--muted-foreground,#6b7280);text-align:center;">发送第一条消息后即可查看生成速度与耗时明细</div>`;
    }
    const maxSpark = info.recentTps.length ? Math.max(...info.recentTps, 1) : 1;
    const totalTime = (info.modelSeconds || 0) + (info.toolSeconds || 0);
    const modelPct = totalTime > 0 ? Math.round((info.modelSeconds / totalTime) * 100) : 100;
    const toolPct = totalTime > 0 ? 100 - modelPct : 0;

    return `
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:10px;">
        <div class="ag-kpi-card" style="padding:7px 9px;">
          <div style="font-size:10px;color:var(--muted-foreground,#6b7280);">会话加权 TPS</div>
          <div style="font-size:15px;font-weight:700;color:#38bdf8;">${info.weightedTps ? info.weightedTps.toFixed(1) : '—'}<small style="font-size:10px;font-weight:400;opacity:0.75;"> t/s</small></div>
        </div>
        <div class="ag-kpi-card" style="padding:7px 9px;">
          <div style="font-size:10px;color:var(--muted-foreground,#6b7280);">最近一轮</div>
          <div style="font-size:15px;font-weight:700;">${info.lastTps ? info.lastTps.toFixed(1) : '—'}<small style="font-size:10px;font-weight:400;opacity:0.75;"> t/s</small></div>
        </div>
        <div class="ag-kpi-card" style="padding:7px 9px;">
          <div style="font-size:10px;color:var(--muted-foreground,#6b7280);">峰值速度</div>
          <div style="font-size:15px;font-weight:700;color:#34d399;">${info.peakTps ? info.peakTps.toFixed(1) : '—'}<small style="font-size:10px;font-weight:400;opacity:0.75;"> t/s</small></div>
        </div>
      </div>
      ${info.recentTps.length > 1 ? `
        <div style="margin-bottom:10px;">
          <div style="font-size:10.5px;color:var(--muted-foreground,#6b7280);margin-bottom:4px;">最近 ${info.recentTps.length} 次请求速度趋势</div>
          <div style="display:flex;align-items:flex-end;gap:3px;height:36px;padding:4px 6px;border-radius:7px;background:rgba(128,128,128,0.08);">
            ${info.recentTps.map(v => `<div title="${v} t/s" style="flex:1;height:${Math.max(12, Math.round((v / maxSpark) * 100))}%;border-radius:2px;background:#38bdf8;opacity:0.82;"></div>`).join('')}
          </div>
        </div>
      ` : ''}
      <div class="ag-kv-row"><span class="ag-kv-label">平均首字延迟 (TTFT)</span><span class="ag-kv-val">${formatSec(info.avgTtft)}${info.lastTtft !== null ? ` <small style="opacity:0.7;">(最近 ${formatSec(info.lastTtft)})</small>` : ''}</span></div>
      <div class="ag-kv-row"><span class="ag-kv-label">模型生成耗时 / 工具耗时</span><span class="ag-kv-val">${formatSec(info.modelSeconds)} / ${formatSec(info.toolSeconds)}</span></div>
      ${totalTime > 0 ? `
        <div class="ag-bar-track" title="模型 ${modelPct}% / 工具 ${toolPct}%">
          <div style="width:${modelPct}%;background:#38bdf8;height:100%;"></div>
          <div style="width:${toolPct}%;background:#f59e0b;height:100%;"></div>
        </div>
      ` : ''}
      <div class="ag-kv-row"><span class="ag-kv-label">累计输出 (回复 / 思考)</span><span class="ag-kv-val">${formatCompactTokens(info.totalResponseOut)} / ${formatCompactTokens(info.totalThinkingOut)}</span></div>
      <div class="ag-kv-row"><span class="ag-kv-label">模型与请求数</span><span class="ag-kv-val">${escHtml(info.modelName)} · ${info.totalRequests} 次</span></div>
    `;
  };

  const buildCacheCostCardHtml = info => {
    const hasData = info && (info.totalRequests > 0 || info.used > 0);
    const hitRate = info?.sessionCacheRate ?? 0;
    const latestHit = info?.latestCacheRate ?? 0;
    const rateNote = info?.rate ? `输入 $${info.rate[0]} · 缓存 $${info.rate[1]} · 输出 $${info.rate[3]} / 1M` : '该模型暂无公开费率';
    return `
      ${hasData ? `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px;">
          <div class="ag-kpi-card" style="padding:7px 10px;">
            <div style="font-size:10px;color:var(--muted-foreground,#6b7280);">本会话估算费用</div>
            <div style="font-size:16px;font-weight:700;">${formatUsd(info.costUsd)}</div>
          </div>
          <div class="ag-kpi-card" style="padding:7px 10px;">
            <div style="font-size:10px;color:var(--muted-foreground,#6b7280);">缓存累计节省</div>
            <div style="font-size:16px;font-weight:700;color:#34d399;">${formatUsd(info.savedUsd)}</div>
          </div>
        </div>
        <div class="ag-kv-row"><span class="ag-kv-label">Prompt 缓存命中率 (会话 / 本轮)</span><span class="ag-kv-val" style="color:#34d399;">${hitRate}% / ${latestHit}%</span></div>
        <div class="ag-bar-track"><div style="width:${hitRate}%;background:#34d399;height:100%;"></div></div>
        <div class="ag-kv-row"><span class="ag-kv-label">缓存读取 (Cache Read)</span><span class="ag-kv-val">${info.totalCacheRead.toLocaleString()}</span></div>
        <div class="ag-kv-row"><span class="ag-kv-label">新输入 (Uncached Input)</span><span class="ag-kv-val">${info.totalUncached.toLocaleString()}</span></div>
        ${info.totalCacheWrite > 0 ? `<div class="ag-kv-row"><span class="ag-kv-label">缓存写入 (Cache Write)</span><span class="ag-kv-val">${info.totalCacheWrite.toLocaleString()}</span></div>` : ''}
        <div class="ag-kv-row"><span class="ag-kv-label">累计输出 (Output)</span><span class="ag-kv-val">${info.totalOutput.toLocaleString()}</span></div>
        <div style="font-size:10px;color:var(--muted-foreground,#6b7280);margin-top:6px;">参考单价 (${escHtml(info.modelName)}): ${rateNote}</div>
      ` : `<div style="padding:8px 2px;color:var(--muted-foreground,#6b7280);text-align:center;">当前新对话尚无 Token 记录</div>`}
      <div style="margin-top:10px;padding-top:8px;border-top:1px solid var(--border,rgba(128,128,128,0.18));display:flex;justify-content:space-between;align-items:center;">
        <span style="font-size:10.5px;color:var(--muted-foreground,#6b7280);">本地按需统计，不产生后台写盘</span>
        <button type="button" class="ag-btn-subtle" data-ag-action="open-usage-modal">查看历史用量大盘 →</button>
      </div>
    `;
  };

  const buildQuotaContextCardHtml = (info, quota) => {
    const qColor = pct => (pct >= 50 ? '#34d399' : (pct >= 20 ? '#fbbf24' : '#f43f5e'));
    const renderQuotaRow = (title, accent, item) => {
      if (!item) return '';
      return `
        <div style="padding:5px 0;border-bottom:1px dashed rgba(128,128,128,0.14);">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <span style="color:${accent};font-weight:500;">${title}</span>
            <span style="color:${qColor(item.pct)};font-weight:600;">${item.pct}%${item.countdown ? ` <small style="font-weight:400;opacity:0.8;">(${item.countdown})</small>` : ''}</span>
          </div>
          ${item.pace ? `<div style="font-size:10.5px;color:${item.pace.color};margin-top:1px;">节奏预测：${escHtml(item.pace.label)}</div>` : ''}
        </div>
      `;
    };
    const hasContext = info && info.used > 0;
    const max = info?.max || 256000;
    const sysPct = hasContext ? Math.min(100, (info.sysTokens / max) * 100) : 0;
    const toolsPct = hasContext ? Math.min(100, (info.toolsTokens / max) * 100) : 0;
    const msgPct = hasContext ? Math.min(100 - sysPct - toolsPct, (info.msgTokens / max) * 100) : 0;
    const msgColor = (info?.pct || 0) >= 75 ? '#f43f5e' : '#f59e0b';

    return `
      ${quota ? `
        <div style="margin-bottom:${hasContext ? '10px' : '4px'};">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
            <span style="font-weight:600;">模型额度与消耗预测</span>
            <button type="button" class="ag-btn-subtle" style="padding:2px 7px;font-size:10.5px;" data-ag-action="refresh-quota">刷新</button>
          </div>
          ${renderQuotaRow('Gemini 4 Argon (周额度)', '#c084fc', quota.argonWeekly)}
          ${renderQuotaRow('Gemini 系列 (5小时)', '#38bdf8', quota.gemini5h)}
          ${renderQuotaRow('Gemini 系列 (日额度)', '#38bdf8', quota.geminiDaily)}
          ${renderQuotaRow('Gemini 系列 (周额度)', '#60a5fa', quota.geminiWeekly)}
          ${renderQuotaRow('Claude & GPT (5小时)', '#fb923c', quota.claude5h)}
          ${renderQuotaRow('Claude & GPT (日额度)', '#fb923c', quota.claudeDaily)}
          ${renderQuotaRow('Claude & GPT (周额度)', '#f59e0b', quota.claudeWeekly)}
        </div>
      ` : ''}
      ${hasContext ? `
        <div style="padding-top:4px;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:3px;gap:8px;">
            <span style="font-weight:600;">上下文窗口拆解 <small style="font-weight:400;opacity:0.75;">(${escHtml(info.modelName)})</small></span>
            <span style="font-size:11px;color:var(--muted-foreground,#6b7280);">${formatCompactTokens(info.used)} / ${formatCompactTokens(max)} (${info.pct.toFixed(1)}%)</span>
          </div>
          <div class="ag-bar-track">
            <div style="width:${sysPct.toFixed(1)}%;background:#6366f1;height:100%;"></div>
            <div style="width:${toolsPct.toFixed(1)}%;background:#06b6d4;height:100%;"></div>
            <div style="width:${msgPct.toFixed(1)}%;background:${msgColor};height:100%;"></div>
          </div>
          <div class="ag-kv-row"><span class="ag-kv-label">系统提示词 / 工具 / 对话</span><span class="ag-kv-val">${formatCompactTokens(info.sysTokens)} / ${formatCompactTokens(info.toolsTokens)} / ${formatCompactTokens(info.msgTokens)}</span></div>
          ${info.topChildren.length > 0 ? `
            <div style="margin-top:5px;padding-top:5px;border-top:1px dashed rgba(128,128,128,0.18);">
              <div style="font-size:10px;color:var(--muted-foreground,#6b7280);margin-bottom:2px;">高占用子项 Top 5</div>
              ${info.topChildren.map(ch => `
                <div style="display:flex;justify-content:space-between;font-size:10.5px;padding:1px 0;">
                  <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:210px;">[${escHtml(ch.group)}] ${escHtml(ch.name)}</span>
                  <span>${ch.tokens.toLocaleString()}</span>
                </div>
              `).join('')}
            </div>
          ` : ''}
        </div>
      ` : ''}
      <div style="margin-top:10px;padding-top:8px;border-top:1px solid var(--border,rgba(128,128,128,0.18));display:flex;justify-content:space-between;gap:8px;">
        <button type="button" class="ag-btn-subtle" data-ag-action="open-usage-modal">历史用量大盘</button>
        <button type="button" class="ag-btn-subtle" data-ag-action="open-debug">官方轨迹分析器</button>
      </div>
    `;
  };

  const buildPopoverHtml = (tab, info, quota) => {
    const body = tab === 'speed'
      ? buildSpeedCardHtml(info)
      : tab === 'cache'
        ? buildCacheCostCardHtml(info)
        : buildQuotaContextCardHtml(info, quota);
    return `
      <div class="ag-pop-tabs">
        <button type="button" class="ag-pop-tab" data-ag-tab="speed" data-active="${tab === 'speed'}">速度 TPS</button>
        <button type="button" class="ag-pop-tab" data-ag-tab="cache" data-active="${tab === 'cache'}">缓存与费用</button>
        <button type="button" class="ag-pop-tab" data-ag-tab="quota" data-active="${tab === 'quota'}">额度与上下文</button>
        <button type="button" data-ag-action="close-popover" style="margin-left:auto;border:none;background:transparent;color:var(--muted-foreground,#6b7280);cursor:pointer;font-size:14px;line-height:1;padding:2px 4px;" aria-label="关闭">×</button>
      </div>
      ${body}
    `;
  };

  const buildUsageModalHtml = () => {
    const records = historyState.rawRecords || [];
    const filteredRecords = modalSelectedModel
      ? records.map(r => ({
          ...r,
          generators: (r.generators || []).filter(g => {
            const m = g?.chatModel?.modelDisplayName || g?.chatModel?.responseModel || g?.plannerConfig?.modelName || g?.chatModel?.usage?.model || g?.chatModel?.model || '';
            return normalizeModelName(m) === modalSelectedModel;
          })
        }))
      : records;
    const summary = aggregateUsageHistory(filteredRecords, { rangeDays: modalRangeDays });
    const fullSummary = modalSelectedModel ? aggregateUsageHistory(records, { rangeDays: modalRangeDays }) : summary;
    const heatSummary = modalRangeDays > 0 && modalRangeDays < 84
      ? aggregateUsageHistory(filteredRecords, { rangeDays: 84 })
      : summary;

    // 12-week (84-day) heatmap
    const dayMap = new Map(summary.days.map(d => [d.date, d]));
    const heatDayMap = new Map(heatSummary.days.map(d => [d.date, d]));
    const nowMs = Date.now();
    const heatCells = [];
    let maxDayTok = 0;
    for (let offset = 83; offset >= 0; offset--) {
      const key = toLocalDateKey(nowMs - offset * 86400000);
      const row = heatDayMap.get(key) || { date: key, total: 0, requests: 0, costUsd: 0 };
      if (row.total > maxDayTok) maxDayTok = row.total;
      heatCells.push(row);
    }
    const heatColor = tot => {
      if (!tot || maxDayTok <= 0) return 'rgba(128,128,128,0.14)';
      const r = tot / maxDayTok;
      if (r < 0.25) return 'rgba(52,211,153,0.32)';
      if (r < 0.55) return 'rgba(52,211,153,0.58)';
      if (r < 0.8) return 'rgba(16,185,129,0.82)';
      return '#059669';
    };

    // Iceberg chart: last 14 days or last 8 weeks
    let buckets = [];
    if (modalIcebergMode === 'week') {
      const weekMap = new Map();
      for (const d of summary.days) {
        const dt = new Date(d.date + 'T00:00:00Z');
        const dow = (dt.getUTCDay() + 6) % 7; // Monday = 0
        dt.setUTCDate(dt.getUTCDate() - dow);
        const wk = dt.toISOString().slice(5, 10);
        let b = weekMap.get(wk);
        if (!b) { b = { label: wk, cacheRead: 0, fresh: 0, total: 0 }; weekMap.set(wk, b); }
        b.cacheRead += d.cacheRead;
        b.fresh += d.uncached + d.cacheWrite + d.output;
        b.total += d.total;
      }
      buckets = Array.from(weekMap.values()).slice(-8);
    } else {
      for (let offset = 13; offset >= 0; offset--) {
        const key = toLocalDateKey(nowMs - offset * 86400000);
        const row = dayMap.get(key);
        buckets.push({
          label: key.slice(5),
          cacheRead: row ? row.cacheRead : 0,
          fresh: row ? (row.uncached + row.cacheWrite + row.output) : 0,
          total: row ? row.total : 0
        });
      }
    }
    const maxIce = Math.max(...buckets.map(b => b.total), 1);

    return `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:10px;">
        <div>
          <div style="font-size:15px;font-weight:700;">本地 Token 用量与费用大盘</div>
          <div style="font-size:11px;color:var(--muted-foreground,#6b7280);">
            ${historyState.scanning
              ? `正在扫描本地历史对话 (${historyState.done} / ${historyState.total || '…'})`
              : `已汇总 ${summary.conversationCount} 个对话 · ${summary.totalRequests.toLocaleString()} 次模型请求${modalSelectedModel ? ` · 筛选: ${escHtml(modalSelectedModel)}` : ''}`}
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:6px;">
          ${[7, 30, 0].map(days => `
            <button type="button" class="ag-pop-tab" data-ag-range="${days}" data-active="${modalRangeDays === days}">
              ${days === 0 ? '全部' : `近 ${days} 天`}
            </button>
          `).join('')}
          <button type="button" class="ag-btn-subtle" data-ag-action="rescan-history"${historyState.scanning ? ' disabled' : ''}>重新扫描</button>
          <button type="button" data-ag-action="close-usage-modal" style="border:none;background:transparent;color:var(--muted-foreground,#6b7280);cursor:pointer;font-size:18px;line-height:1;padding:2px 6px;" aria-label="关闭">×</button>
        </div>
      </div>
      ${historyState.error ? `<div style="padding:8px 10px;border-radius:8px;background:rgba(244,63,94,0.12);color:#f43f5e;margin-bottom:10px;">${escHtml(historyState.error)}</div>` : ''}
      <div class="ag-kpi-grid">
        <div class="ag-kpi-card">
          <div style="font-size:10.5px;color:var(--muted-foreground,#6b7280);">估算总费用 (API 折算)</div>
          <div style="font-size:18px;font-weight:700;margin-top:2px;">${formatUsd(summary.totalCostUsd)}</div>
        </div>
        <div class="ag-kpi-card">
          <div style="font-size:10.5px;color:var(--muted-foreground,#6b7280);">缓存累计节省</div>
          <div style="font-size:18px;font-weight:700;color:#34d399;margin-top:2px;">${formatUsd(summary.totalSavedUsd)}</div>
        </div>
        <div class="ag-kpi-card">
          <div style="font-size:10.5px;color:var(--muted-foreground,#6b7280);">总 Token 吞吐量</div>
          <div style="font-size:18px;font-weight:700;color:#38bdf8;margin-top:2px;">${formatCompactTokens(summary.totalTokens)}</div>
        </div>
        <div class="ag-kpi-card">
          <div style="font-size:10.5px;color:var(--muted-foreground,#6b7280);">全局缓存命中率</div>
          <div style="font-size:18px;font-weight:700;color:#34d399;margin-top:2px;">${summary.cacheHitRate}%</div>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:16px;">
        <div class="ag-kpi-card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
            <span style="font-weight:600;">近 12 周活跃热力图</span>
            <span style="font-size:10px;color:var(--muted-foreground,#6b7280);">UTC+8 每日用量</span>
          </div>
          <div class="ag-heatmap-grid">
            ${heatCells.map(c => `<div class="ag-heatmap-cell" style="background:${heatColor(c.total)};" title="${c.date}: ${formatCompactTokens(c.total)} tokens · ${c.requests} 次请求 · ${formatUsd(c.costUsd)}"></div>`).join('')}
          </div>
        </div>

        <div class="ag-kpi-card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
            <span style="font-weight:600;">新输入 vs 缓存读取冰山图</span>
            <div style="display:inline-flex;gap:3px;">
              <button type="button" class="ag-pop-tab" style="padding:2px 6px;font-size:10.5px;" data-ag-iceberg="day" data-active="${modalIcebergMode === 'day'}">按日</button>
              <button type="button" class="ag-pop-tab" style="padding:2px 6px;font-size:10.5px;" data-ag-iceberg="week" data-active="${modalIcebergMode === 'week'}">按周</button>
            </div>
          </div>
          <div class="ag-iceberg-wrap">
            ${buckets.map(b => {
              const totalH = b.total > 0 ? Math.max(6, Math.round((b.total / maxIce) * 100)) : 2;
              const cacheH = b.total > 0 ? Math.round((b.cacheRead / b.total) * totalH) : 0;
              const freshH = Math.max(0, totalH - cacheH);
              return `
                <div class="ag-iceberg-col" title="${b.label}: 缓存 ${formatCompactTokens(b.cacheRead)} / 新输入与输出 ${formatCompactTokens(b.fresh)}">
                  <div style="width:100%;height:${cacheH}%;background:#34d399;border-radius:2px 2px 0 0;opacity:0.85;"></div>
                  <div style="width:100%;height:${freshH}%;background:#38bdf8;border-radius:0 0 2px 2px;opacity:0.9;"></div>
                </div>
              `;
            }).join('')}
          </div>
          <div style="display:flex;justify-content:space-between;font-size:10px;color:var(--muted-foreground,#6b7280);margin-top:4px;">
            <span><i style="display:inline-block;width:7px;height:7px;border-radius:2px;background:#34d399;margin-right:3px;"></i>缓存读取</span>
            <span><i style="display:inline-block;width:7px;height:7px;border-radius:2px;background:#38bdf8;margin-right:3px;"></i>新输入 + 输出</span>
          </div>
        </div>
      </div>

      <div class="ag-kpi-card" style="padding:10px 12px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
          <span style="font-weight:600;">分模型用量与估算费用</span>
          ${modalSelectedModel ? `<button type="button" class="ag-btn-subtle" style="padding:2px 7px;font-size:10.5px;" data-ag-model="">清除筛选</button>` : `<span style="font-size:10.5px;color:var(--muted-foreground,#6b7280);">点击模型行可筛选热力图与冰山图</span>`}
        </div>
        <div style="overflow-x:auto;">
          <table class="ag-usage-table">
            <thead>
              <tr>
                <th>模型</th>
                <th style="text-align:right;">请求</th>
                <th style="text-align:right;">新输入</th>
                <th style="text-align:right;">缓存读取</th>
                <th style="text-align:right;">输出</th>
                <th>缓存命中</th>
                <th style="text-align:right;">估算费用</th>
              </tr>
            </thead>
            <tbody>
              ${fullSummary.models.length === 0 ? `
                <tr><td colspan="7" style="text-align:center;color:var(--muted-foreground,#6b7280);padding:16px;">暂无统计数据</td></tr>
              ` : fullSummary.models.map(m => {
                const inp = m.uncached + m.cacheRead + m.cacheWrite;
                const hit = inp > 0 ? Math.round((m.cacheRead / inp) * 100) : 0;
                const active = modalSelectedModel === m.model;
                return `
                  <tr data-ag-model="${escHtml(m.model)}" style="cursor:pointer;${active ? 'background:rgba(56,189,248,0.12);' : ''}">
                    <td style="font-weight:600;">${escHtml(m.model)}</td>
                    <td style="text-align:right;">${m.requests.toLocaleString()}</td>
                    <td style="text-align:right;">${formatCompactTokens(m.uncached)}</td>
                    <td style="text-align:right;color:#34d399;">${formatCompactTokens(m.cacheRead)}</td>
                    <td style="text-align:right;">${formatCompactTokens(m.output)}</td>
                    <td>
                      <div style="display:inline-flex;align-items:center;gap:6px;">
                        <div style="width:46px;height:5px;border-radius:999px;background:rgba(128,128,128,0.2);overflow:hidden;">
                          <div style="width:${hit}%;height:100%;background:#34d399;"></div>
                        </div>
                        <span>${hit}%</span>
                      </div>
                    </td>
                    <td style="text-align:right;font-weight:600;">${m.priced ? formatUsd(m.costUsd) : '—'}</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  };

  const renderModal = () => {
    let backdrop = document.getElementById('ag-usage-modal-backdrop');
    if (!modalOpen) {
      if (backdrop) backdrop.remove();
      return;
    }
    if (!backdrop) {
      backdrop = document.createElement('div');
      backdrop.id = 'ag-usage-modal-backdrop';
      backdrop.setAttribute('data-local-zh', 'off');
      backdrop.innerHTML = `<div id="ag-usage-modal" role="dialog" aria-modal="true" data-local-zh="off"></div>`;
      backdrop.addEventListener('click', e => {
        if (e.target === backdrop) {
          modalOpen = false;
          renderModal();
          return;
        }
        const actionEl = e.target.closest('[data-ag-action]');
        if (actionEl) {
          const act = actionEl.getAttribute('data-ag-action');
          if (act === 'close-usage-modal') { modalOpen = false; renderModal(); }
          else if (act === 'rescan-history') { scanHistoryUsage(true); }
          return;
        }
        const rangeEl = e.target.closest('[data-ag-range]');
        if (rangeEl) {
          modalRangeDays = Number(rangeEl.getAttribute('data-ag-range')) || 0;
          renderModal();
          return;
        }
        const iceEl = e.target.closest('[data-ag-iceberg]');
        if (iceEl) {
          modalIcebergMode = iceEl.getAttribute('data-ag-iceberg') === 'week' ? 'week' : 'day';
          renderModal();
          return;
        }
        const modelEl = e.target.closest('[data-ag-model]');
        if (modelEl) {
          const picked = modelEl.getAttribute('data-ag-model') || '';
          modalSelectedModel = modalSelectedModel === picked ? '' : picked;
          renderModal();
        }
      });
      document.body.appendChild(backdrop);
    }
    const modal = backdrop.querySelector('#ag-usage-modal');
    if (modal) modal.innerHTML = buildUsageModalHtml();
  };

  const findTitlebarAnchor = () => (
    document.querySelector('[data-testid="titlebar-more-actions"]') ||
    document.querySelector('[data-testid="install-editor"]') ||
    document.querySelector('[data-testid="feedback-button"]') ||
    document.querySelector('header [data-testid="user-profile-button"]') ||
    document.querySelector('header div[class*="flex"] > button:last-child') ||
    null
  );

  const positionPopover = (pop, anchor) => {
    if (!pop || !anchor || typeof anchor.getBoundingClientRect !== 'function') return;
    const rect = anchor.getBoundingClientRect();
    const vw = window.innerWidth || 1280;
    const popW = Math.min(352, vw - 24);
    const left = Math.max(12, Math.min(rect.right - popW, vw - popW - 12));
    const top = Math.max(12, rect.bottom + 6);
    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${Math.round(top)}px`;
    pop.style.bottom = 'auto';
    pop.style.right = 'auto';
  };

  const buildInlineBarHtml = (info, quota, nativeIndicator) => {
    const qb = getActiveQuotaBadge(quota, info);
    const hasSpeed = info && info.weightedTps !== null;
    const hasCache = info && (info.sessionCacheRate !== null || info.costUsd !== null);
    const hasCtx = info && info.used > 0 && !nativeIndicator;
    const ctxColor = (info?.pct || 0) >= 75 ? '#fb7185' : ((info?.pct || 0) >= 50 ? '#fbbf24' : '#38bdf8');

    const speedPill = hasSpeed ? `
      <button type="button" class="ag-pulse-pill" data-ag-pill="speed" data-active="${activeTab === 'speed'}" title="查看生成速度 TPS、TTFT 与耗时明细">
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#38bdf8" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg>
        <span style="color:#38bdf8;font-weight:600;">${info.weightedTps.toFixed(1)} t/s</span>
      </button>
    ` : '';

    const cachePill = hasCache ? `
      <button type="button" class="ag-pulse-pill" data-ag-pill="cache" data-active="${activeTab === 'cache'}" title="查看缓存命中与估算费用">
        <span style="color:#34d399;font-weight:500;">缓存 ${info.sessionCacheRate ?? 0}%</span>${info.costUsd !== null ? `<span style="opacity:0.75;">· ${formatUsd(info.costUsd)}</span>` : ''}
      </button>
    ` : '';

    let quotaLabel = '';
    if (hasCtx && qb) {
      quotaLabel = `<span class="ag-pulse-dot" style="background:${ctxColor};"></span><span style="color:${ctxColor};font-weight:500;">${formatCompactTokens(info.used)} / ${formatCompactTokens(info.max)}</span><span style="opacity:0.4;">·</span><span style="color:${qb.color};font-weight:500;">${qb.prefix} ${qb.pct}%</span>${qb.countdown ? `<span style="opacity:0.72;font-size:10.5px;">(${qb.countdown})</span>` : ''}`;
    } else if (qb) {
      quotaLabel = `<span class="ag-pulse-dot" style="background:${qb.color};"></span><span style="color:${qb.color};font-weight:500;">${qb.prefix} ${qb.pct}%</span>${qb.countdown ? `<span style="opacity:0.72;font-size:10.5px;">(${qb.countdown})</span>` : ''}`;
    } else if (hasCtx) {
      quotaLabel = `<span class="ag-pulse-dot" style="background:${ctxColor};"></span><span style="color:${ctxColor};font-weight:500;">${formatCompactTokens(info.used)} / ${formatCompactTokens(info.max)}</span>`;
    }

    const quotaPill = quotaLabel ? `
      <button type="button" class="ag-pulse-pill" data-ag-pill="quota" data-active="${activeTab === 'quota'}" title="查看上下文拆解与额度消耗预测">
        ${quotaLabel}
      </button>
    ` : '';

    const usageBtn = `
      <button type="button" class="ag-pulse-pill" data-ag-action="open-usage-modal" title="打开本地历史 Token 用量与费用大盘" aria-label="用量大盘">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"></path><rect x="7" y="10" width="3" height="7" rx="0.5"></rect><rect x="12.5" y="6" width="3" height="11" rx="0.5"></rect><rect x="18" y="13" width="3" height="4" rx="0.5"></rect></svg>
        <span>用量</span>
      </button>
    `;

    return `${speedPill}${cachePill}${quotaPill}${usageBtn}`;
  };

  const renderAll = (force = false) => {
    const cid = getActiveCascadeId();
    const activeInfo = cid ? sessionCache.get(cid) || null : null;
    const anchor = findTitlebarAnchor();

    // Remove legacy top-bar nodes if any stale node exists
    const oldTop = document.getElementById('ag-titlebar-context-bar');
    if (oldTop) oldTop.remove();
    const oldTopPop = document.getElementById('ag-titlebar-context-popover');
    if (oldTopPop) oldTopPop.remove();

    if (!anchor || !anchor.parentElement) return;
    const host = anchor.parentElement;

    let bar = document.getElementById('ag-pulse-bar');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'ag-pulse-bar';
      bar.setAttribute('data-ag-pulse-bar', '');
      bar.setAttribute('data-local-zh', 'off');
      bar.setAttribute('data-no-drag', '');
      bar.addEventListener('click', e => {
        const actEl = e.target.closest('[data-ag-action]');
        if (actEl && actEl.getAttribute('data-ag-action') === 'open-usage-modal') {
          e.preventDefault();
          e.stopPropagation();
          activeTab = null;
          modalOpen = true;
          renderAll(true);
          renderModal();
          if (!historyState.updatedAt || Date.now() - historyState.updatedAt > 60000) {
            scanHistoryUsage(false);
          }
          return;
        }
        const pillEl = e.target.closest('[data-ag-pill]');
        if (!pillEl) return;
        e.preventDefault();
        e.stopPropagation();
        const tab = pillEl.getAttribute('data-ag-pill');
        activeTab = activeTab === tab ? null : tab;
        const curCid = getActiveCascadeId();
        if (activeTab === 'quota') fetchUserQuotaSummary(true);
        if (activeTab === 'speed' && curCid) fetchSessionData(curCid, false, true);
        renderAll(true);
      });
      host.insertBefore(bar, anchor);
    } else if (bar.parentElement !== host || bar.nextElementSibling !== anchor) {
      host.insertBefore(bar, anchor);
    }

    const qb = getActiveQuotaBadge(cachedQuota, activeInfo);
    const nativeInd = hasNativeContextIndicator();
    const sig = `${activeInfo ? activeInfo.sig : 'none'}:${qb ? `${qb.prefix}:${qb.pct}:${qb.countdown}` : 'noq'}:${nativeInd ? '1' : '0'}:${activeTab || ''}`;
    if (force || bar.getAttribute('data-sig') !== sig) {
      bar.setAttribute('data-sig', sig);
      bar.innerHTML = buildInlineBarHtml(activeInfo, cachedQuota, nativeInd);
    }

    let pop = document.getElementById('ag-pulse-popover');
    if (!activeTab) {
      if (pop) pop.remove();
      return;
    }
    if (!pop) {
      pop = document.createElement('div');
      pop.id = 'ag-pulse-popover';
      pop.setAttribute('data-local-zh', 'off');
      pop.addEventListener('click', e => {
        e.stopPropagation();
        const tabEl = e.target.closest('[data-ag-tab]');
        if (tabEl) {
          activeTab = tabEl.getAttribute('data-ag-tab');
          const curCid = getActiveCascadeId();
          if (activeTab === 'quota') fetchUserQuotaSummary(true);
          if (activeTab === 'speed' && curCid) fetchSessionData(curCid, false, true);
          renderAll(true);
          return;
        }
        const actEl = e.target.closest('[data-ag-action]');
        if (!actEl) return;
        const act = actEl.getAttribute('data-ag-action');
        if (act === 'close-popover') { activeTab = null; renderAll(true); }
        else if (act === 'open-debug') { activeTab = null; renderAll(true); openTrajectoryDebugger(e); }
        else if (act === 'refresh-quota') { fetchUserQuotaSummary(true); }
        else if (act === 'open-usage-modal') {
          activeTab = null;
          modalOpen = true;
          renderAll(true);
          renderModal();
          if (!historyState.updatedAt || Date.now() - historyState.updatedAt > 60000) {
            scanHistoryUsage(false);
          }
        }
      });
      document.body.appendChild(pop);
    }
    const popSig = `${activeTab}:${activeInfo ? activeInfo.sig : 'none'}:${qb ? `${qb.pct}:${qb.countdown}` : 'noq'}`;
    if (force || pop.getAttribute('data-sig') !== popSig) {
      pop.setAttribute('data-sig', popSig);
      pop.innerHTML = buildPopoverHtml(activeTab, activeInfo, cachedQuota);
    }
    const activePill = bar.querySelector(`[data-ag-pill="${activeTab}"]`) || bar;
    positionPopover(pop, activePill);
  };

  injectDashboardStyles();

  // Close popovers/modals cleanly on outside click or Escape
  document.addEventListener('click', e => {
    if (!activeTab) return;
    if (e.target.closest('#ag-pulse-bar') || e.target.closest('#ag-pulse-popover')) return;
    activeTab = null;
    renderAll(true);
  });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (modalOpen) { modalOpen = false; renderModal(); }
    else if (activeTab) { activeTab = null; renderAll(true); }
  });

  const tick = (force = false) => {
    const cid = getActiveCascadeId();
    if (cid) fetchSessionData(cid, force, false);
    fetchUserQuotaSummary(force);
    renderAll(force);
  };

  const readSafeHref = () => {
    try {
      return window.location ? String(window.location.href || '') : '';
    } catch {
      return '';
    }
  };

  let lastUrl = readSafeHref();
  let lastCid = getActiveCascadeId();
  let lastModelLabel = '';
  let lastNativeIndicator = hasNativeContextIndicator();
  let navTimer = null;
  const checkNavigation = () => {
    const curUrl = readSafeHref();
    if (!curUrl || !document.documentElement) return;
    const curCid = getActiveCascadeId();
    const btn = document.querySelector('[data-testid="model-selector-trigger"]');
    const curModelLabel = btn ? `${btn.textContent.trim()}|${btn.getAttribute('aria-label') || ''}` : '';
    const curNativeInd = hasNativeContextIndicator();
    if (curUrl !== lastUrl || curCid !== lastCid) {
      lastUrl = curUrl;
      lastCid = curCid;
      lastModelLabel = curModelLabel;
      lastNativeIndicator = curNativeInd;
      activeTab = null;
      tick(true);
    } else if (curModelLabel !== lastModelLabel || curNativeInd !== lastNativeIndicator) {
      lastModelLabel = curModelLabel;
      lastNativeIndicator = curNativeInd;
      renderAll(true);
    } else if (!document.getElementById('ag-pulse-bar') && findTitlebarAnchor()) {
      renderAll(true);
    }
  };

  const scheduleNavigationCheck = () => {
    if (navTimer !== null) return;
    navTimer = window.setTimeout(() => {
      navTimer = null;
      checkNavigation();
    }, 48);
  };

  const navObserver = new window.MutationObserver(scheduleNavigationCheck);
  navObserver.observe(document.documentElement, { childList: true, subtree: true });
  window.addEventListener('popstate', checkNavigation);
  window.addEventListener('storage', e => {
    if (!e || !e.key || e.key === 'agy_session_csrf_token') tick(true);
  });
  window.addEventListener('unload', () => {
    try { navObserver.disconnect(); } catch {}
    if (navTimer !== null) { window.clearTimeout(navTimer); navTimer = null; }
    if (window.__AG_PULSE_BOOT_TIMER__) { window.clearInterval(window.__AG_PULSE_BOOT_TIMER__); window.__AG_PULSE_BOOT_TIMER__ = null; }
    if (window.__AG_PULSE_TIMER__) { window.clearInterval(window.__AG_PULSE_TIMER__); window.__AG_PULSE_TIMER__ = null; }
  });

  tick(true);

  if (window.__AG_PULSE_BOOT_TIMER__) {
    window.clearInterval(window.__AG_PULSE_BOOT_TIMER__);
    window.__AG_PULSE_BOOT_TIMER__ = null;
  }
  if (!getCsrfToken()) {
    let attempts = 0;
    window.__AG_PULSE_BOOT_TIMER__ = window.setInterval(() => {
      attempts += 1;
      const token = getCsrfToken();
      if (token || attempts >= 20) {
        if (window.__AG_PULSE_BOOT_TIMER__) {
          window.clearInterval(window.__AG_PULSE_BOOT_TIMER__);
          window.__AG_PULSE_BOOT_TIMER__ = null;
        }
        if (token) tick(true);
      }
    }, 300);
  }

  if (window.__AG_PULSE_TIMER__) window.clearInterval(window.__AG_PULSE_TIMER__);
  window.__AG_PULSE_TIMER__ = window.setInterval(() => tick(false), 12000);
}

module.exports = installPulseDashboard;
