'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const dashboard = require('../src/dashboard');
const runtime = require('../src/runtime');

const helpers = dashboard(null, null, null, { exportHelpersOnly: true });
const delay = (ms = 20) => new Promise(resolve => setTimeout(resolve, ms));

async function waitFor(predicate, { timeout = 2000, interval = 10, message = 'condition timed out' } = {}) {
  const deadline = Date.now() + timeout;
  while (true) {
    const result = predicate();
    if (result) return result;
    if (Date.now() >= deadline) throw new Error(message);
    await delay(interval);
  }
}

test('parses protobuf duration strings/objects and normalizes model names across Antigravity tiers', () => {
  assert.equal(helpers.parseDurationSec('2.5s'), 2.5);
  assert.equal(helpers.parseDurationSec({ seconds: 1, nanos: 500000000 }), 1.5);
  assert.equal(helpers.parseDurationSec(-1), null);
  assert.equal(helpers.parseDurationSec('bad'), null);

  assert.equal(helpers.normalizeModelName('Gemini Neon (Extra High)'), 'Gemini 4 Neon');
  assert.equal(helpers.normalizeModelName('Orchestrator (Carbon)'), 'Gemini 4 Carbon');
  assert.equal(helpers.normalizeModelName('MODEL_PLACEHOLDER_M528'), 'Gemini 4 Hydrogen');
  assert.equal(helpers.normalizeModelName('MODEL_PLACEHOLDER_M670'), 'Gemini 4 Carbon');
  assert.equal(helpers.normalizeModelName('claude-5-5-opus-thinking'), 'Claude Opus 5.5');
  assert.equal(helpers.normalizeModelName('gpt-5.4-high'), 'GPT 5.4');
  assert.equal(helpers.normalizeModelName('gpt-oss-120b'), 'GPT-OSS 120B');
});

test('estimates USD API cost, cache savings, and long-context pricing tiers', () => {
  const neon = helpers.estimateUsageCost({
    uncached: 100000,
    cacheRead: 900000,
    cacheWrite: 0,
    output: 50000,
    requests: 1
  }, 'Gemini Neon (High)', '2026-12-21');
  // input $3/1M * 0.1 = 0.30, cacheRead $0.15/1M * 0.9 = 0.135, output $15/1M * 0.05 = 0.75 => 1.185
  assert.ok(Math.abs(neon.costUsd - 1.185) < 1e-6);
  // saved = 0.9M * (3 - 0.15) = 2.565
  assert.ok(Math.abs(neon.savedUsd - 2.565) < 1e-6);

  const proShort = helpers.estimateUsageCost({ uncached: 100000, cacheRead: 0, cacheWrite: 0, output: 10000, requests: 1 }, 'gemini-3-pro');
  const proLong = helpers.estimateUsageCost({ uncached: 250000, cacheRead: 0, cacheWrite: 0, output: 10000, requests: 1 }, 'gemini-3-pro');
  assert.equal(proShort.rate[0], 2);
  assert.equal(proLong.rate[0], 4);

  const unknown = helpers.estimateUsageCost({ uncached: 1000, cacheRead: 0, cacheWrite: 0, output: 100, requests: 1 }, 'mystery-model-x');
  assert.equal(unknown.costUsd, null);
  assert.equal(unknown.savedUsd, null);
});

test('computes weighted/last/peak TPS, filters buffered spikes, deduplicates responses, and unions tool intervals', () => {
  const generators = [
    {
      chatModel: {
        modelDisplayName: 'Gemini Neon (Extra High)',
        streamingDuration: '2.0s',
        timeToFirstToken: '0.8s',
        usage: {
          responseId: 'resp-1',
          inputTokens: '10000',
          cacheReadTokens: '90000',
          outputTokens: '300',
          responseOutputTokens: '200',
          thinkingOutputTokens: '100'
        },
        chatStartMetadata: {
          contextWindowMetadata: { maxContextTokens: 256000, estimatedTokensUsed: 100000 }
        }
      }
    },
    // Duplicate responseId must be ignored
    {
      chatModel: {
        modelDisplayName: 'Gemini Neon (Extra High)',
        streamingDuration: '2.0s',
        timeToFirstToken: '0.8s',
        usage: {
          responseId: 'resp-1',
          inputTokens: '10000',
          cacheReadTokens: '90000',
          outputTokens: '300',
          responseOutputTokens: '200',
          thinkingOutputTokens: '100'
        }
      }
    },
    // Buffered sub-second outlier (dur=0.05s, ttft=5s => 100x) must be ignored for TPS
    {
      chatModel: {
        modelDisplayName: 'Gemini Neon (Extra High)',
        streamingDuration: '0.05s',
        timeToFirstToken: '5.0s',
        usage: {
          responseId: 'resp-outlier',
          inputTokens: '1000',
          cacheReadTokens: '99000',
          outputTokens: '250',
          responseOutputTokens: '250'
        }
      }
    },
    {
      chatModel: {
        modelDisplayName: 'Gemini Neon (Extra High)',
        streamingDuration: { seconds: 4, nanos: 0 },
        timeToFirstToken: '1.2s',
        usage: {
          responseId: 'resp-2',
          inputTokens: '2000',
          cacheReadTokens: '98000',
          outputTokens: '600',
          responseOutputTokens: '400',
          thinkingOutputTokens: '200'
        }
      }
    }
  ];

  // Overlapping tool intervals: [0..5s] and [3..9s] => union is 9s (not 11s)
  const steps = [
    { type: 'CORTEX_STEP_TYPE_RUN_COMMAND', metadata: { startedAt: '2026-12-21T01:00:00.000Z', completedAt: '2026-12-21T01:00:05.000Z' } },
    { type: 'CORTEX_STEP_TYPE_READ_FILE', metadata: { startedAt: '2026-12-21T01:00:03.000Z', completedAt: '2026-12-21T01:00:09.000Z' } },
    { type: 'CORTEX_STEP_TYPE_USER_INPUT', metadata: { startedAt: '2026-12-21T01:00:10.000Z', completedAt: '2026-12-21T01:00:25.000Z' } }
  ];

  const m = helpers.parseSessionMetrics(generators, steps);
  assert.equal(m.totalRequests, 3);
  assert.equal(m.modelName, 'Gemini 4 Neon');
  // Valid TPS samples: resp-1 (200 / 2s = 100), resp-2 (400 / 4s = 100) => weighted = 600 / 6 = 100
  assert.ok(Math.abs(m.weightedTps - 100) < 1e-6);
  assert.ok(Math.abs(m.lastTps - 100) < 1e-6);
  assert.ok(Math.abs(m.peakTps - 100) < 1e-6);
  assert.deepEqual(m.recentTps, [100, 100]);
  assert.equal(m.toolSeconds, 9);
  assert.equal(m.sessionCacheRate, 96);
  assert.ok(m.costUsd > 0 && m.savedUsd > 0);
});

test('computes quota pace forecast across calm, safe, tight, fast, and depleted states', () => {
  const now = Date.parse('2026-12-21T10:00:00Z');
  // Depleted
  const depleted = helpers.computeQuotaPace(0, new Date(now + 3600000).toISOString(), '5h', now);
  assert.equal(depleted.status, 'depleted');
  assert.match(depleted.label, /已耗尽/);

  // Calm (very little used)
  const calm = helpers.computeQuotaPace(0.99, new Date(now + 4 * 3600000).toISOString(), '5h', now);
  assert.equal(calm.status, 'calm');
  assert.match(calm.label, /消耗平缓/);

  // Safe: 2.5h elapsed out of 5h, 80% remaining (only 20% used => will end with 60%)
  const safe = helpers.computeQuotaPace(0.80, new Date(now + 2.5 * 3600000).toISOString(), '5h', now);
  assert.equal(safe.status, 'safe');
  assert.match(safe.label, /稳撑到重置/);

  // Tight: 2.5h elapsed, 50% remaining (eta = 2.5h == remMs)
  const tight = helpers.computeQuotaPace(0.50, new Date(now + 2.5 * 3600000).toISOString(), '5h', now);
  assert.equal(tight.status, 'tight');
  assert.match(tight.label, /节奏偏紧/);

  // Fast: 1h elapsed out of 5h, only 20% remaining (used 80% in 1h => eta = 15m)
  const fast = helpers.computeQuotaPace(0.20, new Date(now + 4 * 3600000).toISOString(), '5h', now);
  assert.equal(fast.status, 'fast');
  assert.match(fast.label, /偏快 · 约 15m 后耗尽/);

  // Daily window (2.43.0+): 12h elapsed out of 24h, 80% remaining => safe
  const dailySafe = helpers.computeQuotaPace(0.80, new Date(now + 12 * 3600000).toISOString(), 'daily', now);
  assert.equal(dailySafe.status, 'safe');
  assert.match(dailySafe.label, /稳撑到重置/);
});

test('aggregates multi-conversation usage history by UTC+8 day and model with range filtering', () => {
  const nowMs = Date.parse('2026-12-21T12:00:00Z');
  const convs = [
    {
      cid: 'c1',
      timestampMs: nowMs - 2 * 86400000,
      generators: [{
        chatModel: {
          modelDisplayName: 'Gemini Neon High',
          usage: { responseId: 'r1', inputTokens: 10000, cacheReadTokens: 90000, outputTokens: 2000 }
        }
      }]
    },
    {
      cid: 'c2',
      timestampMs: nowMs - 20 * 86400000,
      generators: [{
        chatModel: {
          modelDisplayName: 'Claude Opus 5.5 Max',
          usage: { responseId: 'r2', inputTokens: 50000, cacheReadTokens: 50000, outputTokens: 10000 }
        }
      }]
    }
  ];

  const all = helpers.aggregateUsageHistory(convs, { rangeDays: 0, nowMs });
  assert.equal(all.conversationCount, 2);
  assert.equal(all.totalRequests, 2);
  assert.equal(all.models.length, 2);
  assert.equal(all.models[0].model, 'Claude Opus 5.5'); // higher cost sorted first
  assert.equal(all.models[1].model, 'Gemini 4 Neon');

  const recent7 = helpers.aggregateUsageHistory(convs, { rangeDays: 7, nowMs });
  assert.equal(recent7.conversationCount, 1);
  assert.equal(recent7.models.length, 1);
  assert.equal(recent7.models[0].model, 'Gemini 4 Neon');
});

test('renders interactive top titlebar pulse bar, downward tabbed popover cards, and on-demand history usage modal', async t => {
  const dom = new JSDOM(`
    <html>
      <body>
        <div data-testid="conversation-row-sidebar" data-selected="true" data-cascade-id="cid-live-1"></div>
        <header>
          <div class="header-actions">
            <button data-testid="titlebar-more-actions">More</button>
          </div>
        </header>
        <div data-testid="agent-input-box">
          <div contenteditable="true"></div>
          <button data-testid="model-selector-trigger">Gemini Neon 超高</button>
        </div>
      </body>
    </html>
  `, { url: 'http://127.0.0.1:12290/c/cid-live-1' });
  t.after(() => dom.window.close());

  dom.window.__APP_CONFIG__ = { csrfToken: 'tok-pulse-e2e' };
  const metadataPayloads = [];
  const nowIso = new Date(Date.now() - 3600000).toISOString();
  const oldIso = new Date(Date.now() - 15 * 86400000).toISOString();

  dom.window.fetch = async (url, init = {}) => {
    const s = String(url);
    const body = init.body ? JSON.parse(init.body) : {};
    if (s.includes('GetAllCascadeTrajectories')) {
      return {
        ok: true,
        json: async () => ({
          trajectorySummaries: {
            'cid-live-1': { summary: 'Live Chat', stepCount: 6, lastModifiedTime: nowIso },
            'cid-old-2': { summary: 'Old Chat', stepCount: 4, lastModifiedTime: oldIso }
          }
        })
      };
    }
    if (s.includes('GetCascadeTrajectoryGeneratorMetadata')) {
      metadataPayloads.push(body);
      if (body.cascadeId === 'cid-old-2') {
        return {
          ok: true,
          json: async () => ({
            generatorMetadata: [{
              chatModel: {
                modelDisplayName: 'Claude Opus 5.5',
                streamingDuration: '3.0s',
                timeToFirstToken: '1.1s',
                usage: { responseId: 'old-r1', inputTokens: 40000, cacheReadTokens: 60000, outputTokens: 8000 }
              }
            }]
          })
        };
      }
      return {
        ok: true,
        json: async () => ({
          generatorMetadata: [
            {
              chatModel: {
                modelDisplayName: 'Gemini Neon (Extra High)',
                streamingDuration: '2.0s',
                timeToFirstToken: '0.6s',
                usage: {
                  responseId: 'live-r1',
                  inputTokens: 10000,
                  cacheReadTokens: 90000,
                  outputTokens: 250,
                  responseOutputTokens: 160,
                  thinkingOutputTokens: 90
                }
              }
            },
            {
              chatModel: {
                modelDisplayName: 'Gemini Neon (Extra High)',
                streamingDuration: '2.5s',
                timeToFirstToken: '0.9s',
                usage: {
                  responseId: 'live-r2',
                  inputTokens: 5000,
                  cacheReadTokens: 95000,
                  outputTokens: 300,
                  responseOutputTokens: 200,
                  thinkingOutputTokens: 100
                },
                chatStartMetadata: {
                  contextWindowMetadata: { maxContextTokens: 256000, estimatedTokensUsed: 100000 }
                }
              }
            }
          ]
        })
      };
    }
    if (s.includes('GetCascadeTrajectorySteps')) {
      return {
        ok: true,
        json: async () => ({
          steps: [
            { type: 'CORTEX_STEP_TYPE_RUN_COMMAND', metadata: { startedAt: '2026-12-21T01:00:00.000Z', completedAt: '2026-12-21T01:00:06.000Z' } }
          ]
        })
      };
    }
    if (s.includes('RetrieveUserQuotaSummary')) {
      return {
        ok: true,
        json: async () => ({
          response: {
            groups: [{
              displayName: 'Gemini Models',
              buckets: [
                { bucketId: 'gemini-5h', displayName: 'Five Hour Limit Remaining', window: '5h', remainingFraction: 0.72, resetTime: new Date(Date.now() + 3 * 3600000).toISOString() },
                { bucketId: 'gemini-weekly', displayName: 'Weekly Limit Remaining', window: 'weekly', remainingFraction: 0.85, resetTime: new Date(Date.now() + 5 * 86400000).toISOString() }
              ]
            }]
          }
        })
      };
    }
    return { ok: true, json: async () => ({}) };
  };

  runtime(dom.window, dashboard);
  const doc = dom.window.document;

  const bar = await waitFor(
    () => {
      const el = doc.getElementById('ag-pulse-bar');
      return el && /80\.0 t\/s/.test(el.textContent) && /缓存 93%/.test(el.textContent) && /5h额度 72%/.test(el.textContent) ? el : null;
    },
    { message: 'inline pulse bar should render speed, cache+cost, and quota pills' }
  );

  // Confirm clean top titlebar placement, no-drag opt-out, & zero Unicode emoji
  assert.equal(bar.parentElement.className, 'header-actions');
  assert.equal(bar.nextElementSibling.getAttribute('data-testid'), 'titlebar-more-actions');
  assert.equal(bar.getAttribute('data-no-drag'), '');
  assert.doesNotMatch(bar.innerHTML, /[\u2600-\u27BF]|[\uD83C-\uDBFF]/);
  assert.ok(metadataPayloads.every(p => p.includeMessages === false), 'must request includeMessages: false');

  // 1. Open Speed popover tab (opens downward from top titlebar)
  bar.querySelector('[data-ag-pill="speed"]').click();
  const pop = await waitFor(() => doc.getElementById('ag-pulse-popover'), { message: 'speed popover should open' });
  assert.equal(pop.style.bottom, 'auto');
  assert.notEqual(pop.style.top, 'auto');
  assert.match(pop.textContent, /会话加权 TPS/);
  assert.match(pop.textContent, /80\.0/);
  assert.match(pop.textContent, /平均首字延迟 \(TTFT\)/);
  assert.match(pop.textContent, /模型生成耗时 \/ 工具耗时/);
  assert.match(pop.textContent, /6\.0s/);

  // 2. Switch to Cache & Cost tab
  pop.querySelector('[data-ag-tab="cache"]').click();
  await waitFor(() => /本会话估算费用/.test(pop.textContent), { message: 'cache & cost tab should render' });
  assert.match(pop.textContent, /缓存累计节省/);
  assert.match(pop.textContent, /参考单价 \(Gemini 4 Neon\)/);

  // 3. Switch to Quota & Context tab and verify pace forecast
  pop.querySelector('[data-ag-tab="quota"]').click();
  await waitFor(() => /模型额度与消耗预测/.test(pop.textContent), { message: 'quota & context tab should render' });
  assert.match(pop.textContent, /节奏预测：/);
  assert.match(pop.textContent, /上下文窗口拆解/);

  // 4. Open History Usage Modal from popover CTA
  pop.querySelector('[data-ag-action="open-usage-modal"]').click();
  const modal = await waitFor(
    () => {
      const m = doc.getElementById('ag-usage-modal');
      return m && /已汇总 2 个对话/.test(m.textContent) ? m : null;
    },
    { message: 'history usage modal should scan and aggregate 2 conversations' }
  );
  assert.equal(doc.getElementById('ag-pulse-popover'), null, 'opening modal should close popover');
  assert.equal(modal.querySelectorAll('.ag-heatmap-cell').length, 84, 'should render 12-week (84-day) heatmap');
  assert.equal(modal.querySelectorAll('.ag-iceberg-col').length, 14, 'should render 14-day iceberg chart');
  assert.match(modal.textContent, /Gemini 4 Neon/);
  assert.match(modal.textContent, /Claude Opus 5\.5/);

  // 5. Switch to 7-day range and verify KPI/table filters while 84-day heatmap remains intact
  modal.querySelector('[data-ag-range="7"]').click();
  await waitFor(() => /已汇总 1 个对话/.test(modal.textContent), { message: '7-day range should filter out 15-day-old chat' });
  assert.equal(modal.querySelectorAll('.ag-heatmap-cell').length, 84);

  // 6. Switch back to All range, click model row to filter, and switch iceberg to weekly
  modal.querySelector('[data-ag-range="0"]').click();
  await waitFor(() => /已汇总 2 个对话/.test(modal.textContent), { message: 'all range should show both conversations' });
  modal.querySelector('tr[data-ag-model="Claude Opus 5.5"]').click();
  await waitFor(() => /筛选: Claude Opus 5\.5/.test(modal.textContent), { message: 'clicking model row should filter modal' });
  modal.querySelector('[data-ag-iceberg="week"]').click();
  await waitFor(() => modal.querySelector('[data-ag-iceberg="week"]').getAttribute('data-active') === 'true', { message: 'should toggle iceberg to weekly' });

  // 7. Escape closes modal cleanly
  doc.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape' }));
  await waitFor(() => !doc.getElementById('ag-usage-modal-backdrop'), { message: 'Escape should close usage modal' });
});
