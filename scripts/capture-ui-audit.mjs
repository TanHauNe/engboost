import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const OUTPUT_DIR_NAME = process.argv[2] || process.env.AUDIT_OUT_DIR || 'tmp-ui-audit';
const OUTPUT_DIR = path.isAbsolute(OUTPUT_DIR_NAME) ? OUTPUT_DIR_NAME : path.join(ROOT_DIR, OUTPUT_DIR_NAME);
const PORT = 4179;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const FULL_PAGE_MAX_HEIGHT = 2200;

function formatLocalDate(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function buildSampleGuestState() {
  const today = formatLocalDate(0);
  const yesterday = formatLocalDate(-1);
  const twoDaysAgo = formatLocalDate(-2);
  const nowIso = new Date().toISOString();

  return {
    darkMode: true,
    speechRate: 1.0,
    statusMap: {
      c1: 'mastered',
      c2: 'review',
      c3: 'mastered',
      c4: 'review',
      'custom-audit-1': 'review',
      'custom-audit-2': 'mastered'
    },
    customVocab: [
      {
        id: 'custom-audit-1',
        term: 'touch base',
        ipa: '/tʌtʃ beɪs/',
        type: 'phr',
        category: 'Công việc & IT hằng ngày',
        meaning: 'liên lạc nhanh để cập nhật tình hình với đồng nghiệp',
        example: "Let's touch base after stand-up to align on the API changes.",
        note: 'Nhập từ Gemini',
        createdAt: nowIso
      },
      {
        id: 'custom-audit-2',
        term: 'heads-up',
        ipa: '/ˌhedz ˈʌp/',
        type: 'n',
        category: 'Công việc & IT hằng ngày',
        meaning: 'lời báo trước ngắn gọn để người khác kịp chuẩn bị',
        example: 'Just a quick heads-up: the staging server will reboot at 3 PM.',
        note: 'Hay dùng đầu câu trong Slack/Teams: "Just a quick heads-up..."',
        createdAt: nowIso
      }
    ],
    customGrammar: [],
    customMistakes: [],
    importLogs: [],
    bestScores: {
      spotFix: '9/10',
      gapFill: '17/20',
      reflex: '8/10'
    },
    quizSessions: 4,
    quizTotalRight: 34,
    quizTotalQ: 40,
    dailyTargetMinutes: 12,
    dailyReminderTime: '21:00',
    dailyHistory: {
      [twoDaysAgo]: {
        steps: { vocab: true, quiz: true, grammar: true, speaking: true },
        seconds: 760,
        completed: true,
        note: 'Ôn cụm từ giao tiếp hằng ngày trong họp sprint.',
        vocabIds: ['c1', 'c2', 'c3'],
        vocabDoneIds: ['c1', 'c2', 'c3'],
        quizScore: 5,
        quizTotal: 5,
        speakingSeconds: 90,
        speakingChecked: { '0': true, '1': true }
      },
      [yesterday]: {
        steps: { vocab: true, quiz: true, grammar: true, speaking: true },
        seconds: 735,
        completed: true,
        note: 'Tập phản xạ sửa lỗi Việt–Anh và nói chủ đề công việc.',
        vocabIds: ['c1', 'c3', 'c4'],
        vocabDoneIds: ['c1', 'c3', 'c4'],
        quizScore: 4,
        quizTotal: 5,
        speakingSeconds: 75,
        speakingChecked: { '0': true, '2': true }
      },
      [today]: {
        steps: { vocab: true, quiz: true, grammar: false, speaking: false },
        seconds: 342,
        completed: false,
        note: 'Đã ôn từ vựng và làm bài phản xạ nhanh.',
        vocabIds: ['c1', 'c2', 'c3'],
        vocabDoneIds: ['c1', 'c2', 'c3'],
        quizScore: 5,
        quizTotal: 5,
        speakingSeconds: 0,
        speakingChecked: {}
      }
    },
    updatedAt: nowIso
  };
}

function checkUrlReady(url) {
  return new Promise((resolve) => {
    const req = http.get(url, (res) => {
      res.resume();
      resolve(res.statusCode >= 200 && res.statusCode < 400);
    });
    req.on('error', () => resolve(false));
    req.setTimeout(1500, () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function waitForServer(url, timeoutMs = 45_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await checkUrlReady(url)) return;
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Dev server did not become ready at ${url} within ${timeoutMs}ms`);
}

function startDevServer() {
  const viteBin = path.join(ROOT_DIR, 'node_modules', 'vite', 'bin', 'vite.js');
  const child = spawn(
    process.execPath,
    [viteBin, '--mode', 'test', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'],
    {
      cwd: ROOT_DIR,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        ...process.env,
        VITE_BACKEND_MODE: 'http',
        VITE_FIREBASE_API_KEY: '',
        VITE_FIREBASE_AUTH_DOMAIN: '',
        VITE_FIREBASE_PROJECT_ID: '',
        VITE_FIREBASE_STORAGE_BUCKET: '',
        VITE_FIREBASE_MESSAGING_SENDER_ID: '',
        VITE_FIREBASE_APP_ID: ''
      }
    }
  );
  return child;
}

async function waitForPageReady(page) {
  await page.waitForLoadState('networkidle').catch(() => undefined);
  await page.evaluate(async () => {
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  });
}

async function switchTab(page, tabId) {
  const btn = page.locator(`button[role="tab"][data-tab="${tabId}"]`);
  await btn.waitFor({ state: 'visible' });
  await btn.click();
  await page.waitForFunction(
    (id) => {
      const el = document.querySelector(`button[role="tab"][data-tab="${id}"]`);
      return el?.getAttribute('aria-selected') === 'true';
    },
    tabId
  );
  await page.evaluate(() => window.scrollTo(0, 0));
  await waitForPageReady(page);
}

async function captureScreen(page, results, consoleErrors, pageErrors, options) {
  const { filename, label, allowFullPage = false } = options;
  await page.evaluate(() => window.scrollTo(0, 0));
  await waitForPageReady(page);

  const metrics = await page.evaluate(() => {
    const doc = document.documentElement;
    return {
      clientWidth: doc.clientWidth,
      scrollWidth: doc.scrollWidth,
      clientHeight: doc.clientHeight,
      scrollHeight: doc.scrollHeight,
      isDark: doc.classList.contains('dark')
    };
  });

  const useFullPage = Boolean(allowFullPage && metrics.scrollHeight < FULL_PAGE_MAX_HEIGHT);
  const overflow = metrics.scrollWidth > metrics.clientWidth + 1;
  const outPath = path.join(OUTPUT_DIR, filename);

  await page.screenshot({
    path: outPath,
    fullPage: useFullPage,
    animations: 'disabled'
  });

  results.push({
    filename,
    label,
    viewport: `${metrics.clientWidth}x${metrics.clientHeight}`,
    scrollHeight: metrics.scrollHeight,
    fullPage: useFullPage,
    theme: metrics.isDark ? 'dark' : 'light',
    overflow,
    scrollWidth: metrics.scrollWidth,
    clientWidth: metrics.clientWidth,
    consoleErrorsCount: consoleErrors.length,
    pageErrorsCount: pageErrors.length
  });
}

async function createPreparedContext(browser, viewportOptions) {
  const sampleState = buildSampleGuestState();
  const context = await browser.newContext(viewportOptions);
  await context.addInitScript((stateJson) => {
    if (!window.localStorage.getItem('engboost_audit_seeded')) {
      window.localStorage.setItem('engboost_theme_mode', 'dark');
      window.localStorage.setItem('engboost_vocab_density', 'full');
      window.localStorage.setItem('engboost_v2_state_guest', stateJson);
      window.localStorage.setItem('engboost_audit_seeded', '1');
    }
  }, JSON.stringify(sampleState));

  const page = await context.newPage();
  const consoleErrors = [];
  const pageErrors = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });
  page.on('pageerror', (err) => {
    pageErrors.push(err.message);
  });

  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  await page.waitForSelector('#dashboard-content', { state: 'visible' });
  // Load full starter curriculum pack (132 vocab, 6 grammar topics, 16 mistakes, 10 speaking topics)
  await page.evaluate(async () => {
    if (typeof window.handleImportPersonalPack === 'function') {
      await window.handleImportPersonalPack();
    }
  });
  // Reload cleanly so no import toast obscures screenshots and full pack is hydrated cleanly
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('#dashboard-content', { state: 'visible' });
  await waitForPageReady(page);

  return { context, page, consoleErrors, pageErrors };
}

async function main() {
  await fs.mkdir(OUTPUT_DIR, { recursive: true });

  const serverAlreadyRunning = await checkUrlReady(BASE_URL);
  let serverProc = null;
  let serverStderr = '';

  if (!serverAlreadyRunning) {
    serverProc = startDevServer();
    serverProc.stderr?.on('data', (chunk) => {
      serverStderr += chunk.toString();
    });
    await waitForServer(BASE_URL);
  }

  const results = [];
  const allConsoleErrors = [];
  const allPageErrors = [];
  let browser = null;

  try {
    browser = await chromium.launch({ headless: true });

    // =========================================================================
    // 1. Desktop Dark Mode (1440x900) + 2. Modals + 3. Desktop Light Mode
    // =========================================================================
    {
      const { context, page, consoleErrors, pageErrors } = await createPreparedContext(browser, {
        viewport: { width: 1440, height: 900 },
        deviceScaleFactor: 1
      });

      // Ensure dark mode is active
      const darkBtn = page.locator('#theme-toggle-desktop button[aria-label="Giao diện Tối"]');
      if (await darkBtn.isVisible()) {
        await darkBtn.click();
      }
      await waitForPageReady(page);

      // 01: Tổng quan (Dark)
      await switchTab(page, 'dashboard');
      await captureScreen(page, results, consoleErrors, pageErrors, {
        filename: '01-desktop-dark-tong-quan.png',
        label: 'Desktop Dark — Tổng quan',
        allowFullPage: true
      });

      // 02: Kỷ luật hôm nay (Dark)
      await switchTab(page, 'daily');
      await captureScreen(page, results, consoleErrors, pageErrors, {
        filename: '02-desktop-dark-ky-luat.png',
        label: 'Desktop Dark — Kỷ luật hôm nay',
        allowFullPage: true
      });

      // 03: Từ vựng — Đầy đủ (Dark)
      await switchTab(page, 'vocab');
      await page.locator('#mode-list-btn').click();
      await page.locator('#density-full-btn').click();
      await captureScreen(page, results, consoleErrors, pageErrors, {
        filename: '03-desktop-dark-tu-vung-day-du.png',
        label: 'Desktop Dark — Từ vựng (Đầy đủ)',
        allowFullPage: false
      });

      // 04: Từ vựng — Gọn (Dark)
      await page.locator('#density-compact-btn').click();
      await captureScreen(page, results, consoleErrors, pageErrors, {
        filename: '04-desktop-dark-tu-vung-gon.png',
        label: 'Desktop Dark — Từ vựng (Gọn)',
        allowFullPage: false
      });

      // 05: Từ vựng — Flashcard 3D (Dark)
      await page.locator('#mode-flashcard-btn').click();
      await page.locator('#vocab-flashcard-view').waitFor({ state: 'visible' });
      await captureScreen(page, results, consoleErrors, pageErrors, {
        filename: '05-desktop-dark-flashcard-3d.png',
        label: 'Desktop Dark — Flashcard 3D',
        allowFullPage: false
      });

      // 06: Ngữ pháp & Sửa lỗi (Dark)
      await switchTab(page, 'grammar');
      await captureScreen(page, results, consoleErrors, pageErrors, {
        filename: '06-desktop-dark-ngu-phap.png',
        label: 'Desktop Dark — Ngữ pháp & Sửa lỗi',
        allowFullPage: false
      });

      // 07: Luyện tập (Dark)
      await switchTab(page, 'quiz');
      await captureScreen(page, results, consoleErrors, pageErrors, {
        filename: '07-desktop-dark-luyen-tap.png',
        label: 'Desktop Dark — Luyện tập',
        allowFullPage: false
      });

      // 08: Luyện nói (Dark)
      await switchTab(page, 'speaking');
      await captureScreen(page, results, consoleErrors, pageErrors, {
        filename: '08-desktop-dark-luyen-noi.png',
        label: 'Desktop Dark — Luyện nói',
        allowFullPage: false
      });

      // Switch to Dashboard cleanly before opening Desktop Modals
      await switchTab(page, 'dashboard');

      // 09: Modal Nhập từ Gemini
      await page.locator('header button:visible', { hasText: 'Nhập từ Gemini' }).first().click();
      await page.locator('#gemini-modal').waitFor({ state: 'visible' });
      await captureScreen(page, results, consoleErrors, pageErrors, {
        filename: '09-modal-nhap-gemini.png',
        label: 'Desktop Dark — Modal Nhập từ Gemini',
        allowFullPage: false
      });
      await page.keyboard.press('Escape');
      await page.locator('#gemini-modal').waitFor({ state: 'hidden' });

      // 10: Modal Thêm từ
      await page.locator('header button:visible', { hasText: 'Thêm từ' }).first().click();
      await page.locator('#import-modal').waitFor({ state: 'visible' });
      await captureScreen(page, results, consoleErrors, pageErrors, {
        filename: '10-modal-them-tu.png',
        label: 'Desktop Dark — Modal Thêm từ',
        allowFullPage: false
      });
      await page.keyboard.press('Escape');
      await page.locator('#import-modal').waitFor({ state: 'hidden' });

      // 11: Modal Cloud Sync (open via streamlined Settings & Sync dropdown)
      const settingsTrigger = page.locator('#header-menu-trigger-desktop');
      if (await settingsTrigger.isVisible()) {
        await settingsTrigger.click();
        await page.locator('#header-menu-panel-desktop').waitFor({ state: 'visible' });
      }
      await page.locator('#cloud-sync-header-btn').click();
      await page.locator('#cloud-sync-modal').waitFor({ state: 'visible' });
      await captureScreen(page, results, consoleErrors, pageErrors, {
        filename: '11-modal-sao-luu-hoac-sync.png',
        label: 'Desktop Dark — Modal GitHub Gist Sync',
        allowFullPage: false
      });
      await page.keyboard.press('Escape');
      await page.locator('#cloud-sync-modal').waitFor({ state: 'hidden' });

      // 12: Desktop Light Mode — Tổng quan
      const lightBtn = page.locator('#theme-toggle-desktop button[aria-label="Giao diện Sáng"]');
      await lightBtn.click();
      await page.waitForFunction(() => !document.documentElement.classList.contains('dark'));
      await switchTab(page, 'dashboard');
      await captureScreen(page, results, consoleErrors, pageErrors, {
        filename: '12-desktop-light-tong-quan.png',
        label: 'Desktop Light — Tổng quan',
        allowFullPage: true
      });

      // 13: Desktop Light Mode — Từ vựng (Đầy đủ)
      await switchTab(page, 'vocab');
      await page.locator('#mode-list-btn').click();
      await page.locator('#density-full-btn').click();
      await captureScreen(page, results, consoleErrors, pageErrors, {
        filename: '13-desktop-light-tu-vung.png',
        label: 'Desktop Light — Từ vựng (Đầy đủ)',
        allowFullPage: false
      });

      allConsoleErrors.push(...consoleErrors.map((e) => `[Desktop] ${e}`));
      allPageErrors.push(...pageErrors.map((e) => `[Desktop] ${e}`));
      await context.close();
    }

    // =========================================================================
    // 4. Mobile Dark Mode (390x844)
    // =========================================================================
    {
      const { context, page, consoleErrors, pageErrors } = await createPreparedContext(browser, {
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true,
        deviceScaleFactor: 2
      });

      // 14: Mobile Dark — Tổng quan
      await switchTab(page, 'dashboard');
      await captureScreen(page, results, consoleErrors, pageErrors, {
        filename: '14-mobile-tong-quan.png',
        label: 'Mobile Dark — Tổng quan',
        allowFullPage: true
      });

      // 15: Mobile Dark — Từ vựng
      await switchTab(page, 'vocab');
      await page.locator('#mode-list-btn').click();
      await page.locator('#density-full-btn').click();
      await captureScreen(page, results, consoleErrors, pageErrors, {
        filename: '15-mobile-tu-vung.png',
        label: 'Mobile Dark — Từ vựng',
        allowFullPage: false
      });

      // 16: Mobile Dark — Luyện tập
      await switchTab(page, 'quiz');
      await captureScreen(page, results, consoleErrors, pageErrors, {
        filename: '16-mobile-luyen-tap.png',
        label: 'Mobile Dark — Luyện tập',
        allowFullPage: false
      });

      // 17: Mobile Dark — Modal Thêm từ
      await page.locator('header button:visible', { hasText: 'Thêm từ' }).first().click();
      await page.locator('#import-modal').waitFor({ state: 'visible' });
      await captureScreen(page, results, consoleErrors, pageErrors, {
        filename: '17-mobile-modal-them-tu.png',
        label: 'Mobile Dark — Modal Thêm từ',
        allowFullPage: false
      });
      await page.keyboard.press('Escape');

      allConsoleErrors.push(...consoleErrors.map((e) => `[Mobile] ${e}`));
      allPageErrors.push(...pageErrors.map((e) => `[Mobile] ${e}`));
      await context.close();
    }

    console.log(
      JSON.stringify(
        {
          outputDir: OUTPUT_DIR,
          totalCaptured: results.length,
          results,
          consoleErrors: allConsoleErrors,
          pageErrors: allPageErrors
        },
        null,
        2
      )
    );
  } finally {
    if (browser) {
      await browser.close().catch(() => undefined);
    }
    if (serverProc) {
      serverProc.kill('SIGTERM');
    }
    if (serverStderr.trim()) {
      console.error('[Vite stderr]', serverStderr.trim());
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
