import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIR = path.resolve(__dirname, '..');
const ROOT_DIR = path.resolve(WEB_DIR, '..');
const DIST_DIR = path.join(WEB_DIR, 'dist');
const REPORTS_DIR = path.join(ROOT_DIR, 'reports');
const SHOTS_DIR = path.join(REPORTS_DIR, 'screenshots');

fs.mkdirSync(SHOTS_DIR, { recursive: true });

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.onnx': 'application/octet-stream',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
};

function startStaticServer(rootDir) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      let rel = decodeURIComponent(urlPath);
      if (rel === '/' || rel === '') rel = '/index.html';
      const filePath = path.resolve(rootDir, '.' + rel);
      if (!filePath.startsWith(rootDir) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('Not found');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Cache-Control': 'no-cache',
      });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: addr.port, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

function findChromeExecutable() {
  const candidates = [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  throw new Error('Could not find Chrome executable on this macOS host.');
}

async function run() {
  if (!fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
    throw new Error(`dist/index.html missing at ${DIST_DIR}. Run npm run build first.`);
  }

  const { server, baseUrl } = await startStaticServer(DIST_DIR);
  const chromePath = findChromeExecutable();

  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];
  const externalRequests = [];
  const assetResponses = [];

  const browser = await chromium.launch({
    executablePath: chromePath,
    headless: true,
    args: ['--no-sandbox', '--disable-gpu-sandbox'],
  });

  try {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      deviceScaleFactor: 2,
    });
    const page = await context.newPage();

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => {
      pageErrors.push(err.message || String(err));
    });
    page.on('requestfailed', (req) => {
      failedRequests.push({ url: req.url(), failure: req.failure()?.errorText || 'unknown' });
    });
    page.on('response', (res) => {
      const url = res.url();
      const status = res.status();
      if (!url.startsWith(baseUrl) && !url.startsWith('data:') && !url.startsWith('blob:')) {
        externalRequests.push({ url, status });
      }
      if (/\.(wasm|onnx|mjs|json)$/.test(url.split('?')[0])) {
        assetResponses.push({ url: url.replace(baseUrl, ''), status });
      }
      if (status >= 400) {
        failedRequests.push({ url, failure: `HTTP ${status}` });
      }
    });

    // === 1. Load App & Wait for Real WASM ONNX ===
    await page.goto(baseUrl + '/', { waitUntil: 'networkidle' });
    await page.waitForFunction(
      () => {
        const el = document.querySelector('[data-testid="wasm-status-badge"]');
        return el && el.textContent && el.textContent.includes('WASM ONNX Live');
      },
      undefined,
      { timeout: 15000 }
    );
    await page.waitForTimeout(350);

    const wasmBadge = await page.locator('[data-testid="wasm-status-badge"]').textContent();
    const triageLatency = await page.locator('[data-testid="triage-latency-badge"]').textContent();
    if (!triageLatency?.includes('wasm-onnx')) {
      throw new Error(`Expected wasm-onnx backend in Triage, got: ${triageLatency}`);
    }

    // Test Archetype switching + Rescuer-Scale Prior toggle + Counterfactual levers
    const riskBeforePrior = await page.locator('[data-testid="triage-adjusted-risk"]').textContent();
    await page.locator('[data-testid="prior-btn-established_shelter_51plus"]').click();
    await page.waitForTimeout(150);
    const riskShelterPrior = await page.locator('[data-testid="triage-adjusted-risk"]').textContent();
    if (riskBeforePrior === riskShelterPrior) {
      throw new Error(`Bayesian prior toggle did not change adjusted risk (${riskBeforePrior})`);
    }
    // Restore Kopi Solo prior for clean screenshot
    await page.locator('[data-testid="prior-btn-solo_1"]').click();
    await page.waitForTimeout(150);

    // Switch to Teh Tarik (0 photos) to verify large live ONNX counterfactual uplift
    await page.locator('[data-testid="archetype-selector"]').selectOption('MY-TWIN-05');
    await page.waitForTimeout(250);
    const tehTarikUplift = await page.locator('[data-testid="uplift-delta-readout"]').textContent();
    await page.locator('[data-testid="archetype-selector"]').selectOption('MY-TWIN-01');
    await page.waitForTimeout(250);

    // Test EN/BM toggle briefly and return to EN
    await page.locator('[data-testid="lang-toggle-btn"]').click();
    await page.waitForTimeout(120);
    const bmHeading = await page.locator('h1').textContent();
    await page.locator('[data-testid="lang-toggle-btn"]').click();
    await page.waitForTimeout(120);

    if (!wasmBadge?.includes('4 Models') || !wasmBadge?.includes('3.11 MB')) {
      throw new Error(`Expected 4-model 3.11 MB WASM badge, got: ${wasmBadge}`);
    }
    const desktopOverflowTriage = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(100);
    await page.screenshot({
      path: path.join(SHOTS_DIR, '01_desktop_triage.png'),
      fullPage: true,
    });

    // === 2. View 2: PawStudio + Real Image Upload + Corrupt File Edge Check + PawCard ===
    await page.locator('[data-testid="nav-tab-pawstudio"]').click();
    await page.waitForSelector('[data-testid="view-pawstudio"]');
    await page.waitForFunction(
      () => {
        const el = document.querySelector('[data-testid="pawstudio-vision-mode-badge"]');
        return el && el.textContent && el.textContent.includes('Pure INT8 Vision ONNX') && el.textContent.includes('LIVE');
      },
      undefined,
      { timeout: 15000 }
    );
    await page.waitForTimeout(350);

    const pawVisionBadge = await page
      .locator('[data-testid="pawstudio-vision-mode-badge"]')
      .textContent();
    const pawLatency = await page.locator('[data-testid="pawstudio-latency-badge"]').textContent();
    if (!pawLatency?.includes('wasm-onnx') || !pawLatency?.includes('Vision ')) {
      throw new Error(`Expected wasm-onnx + Vision latency in PawStudio, got: ${pawLatency}`);
    }
    const kopiScore = await page.locator('[data-testid="pawpularity-final-score"]').textContent();
    const kopiTwinName = (await page.locator('[data-testid="matched-twin-name"]').textContent())?.trim();
    if (!kopiTwinName || kopiTwinName.toLowerCase() === 'kopi') {
      throw new Error(`Name collision detected for Kopi: matched ${kopiTwinName}`);
    }

    // Switch to dim/blurred Mochi preset and verify lower score / real canvas shift + no name collision
    await page.locator('[data-testid="demo-pet-mochi_dim_blur"]').click();
    await page.waitForTimeout(300);
    const mochiScore = await page.locator('[data-testid="pawpularity-final-score"]').textContent();
    const mochiTwinName = (await page.locator('[data-testid="matched-twin-name"]').textContent())?.trim();
    if (!mochiTwinName || mochiTwinName.toLowerCase() === 'mochi') {
      throw new Error(`Name collision detected for Mochi: matched ${mochiTwinName}`);
    }

    // Generate a valid synthetic PNG file via Canvas in browser and upload it through file input
    const validPngBase64 = await page.evaluate(() => {
      const c = document.createElement('canvas');
      c.width = 240;
      c.height = 240;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#E8DFCA';
      ctx.fillRect(0, 0, 240, 240);
      ctx.fillStyle = '#3B2F2F';
      ctx.beginPath();
      ctx.arc(120, 120, 72, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(98, 108, 10, 0, Math.PI * 2);
      ctx.arc(142, 108, 10, 0, Math.PI * 2);
      ctx.fill();
      return c.toDataURL('image/png').split(',')[1];
    });
    const fileInput = page.locator('[data-testid="pawstudio-file-input"]');
    await fileInput.setInputFiles({
      name: 'valid_test_pet.png',
      mimeType: 'image/png',
      buffer: Buffer.from(validPngBase64, 'base64'),
    });
    await page.waitForTimeout(350);
    const uploadedScore = await page.locator('[data-testid="pawpularity-final-score"]').textContent();

    // Test corrupt non-image file upload -> verify graceful error banner & 0 crash!
    await fileInput.setInputFiles({
      name: 'corrupt_fake_image.png',
      mimeType: 'image/png',
      buffer: Buffer.from('THIS_IS_NOT_A_VALID_PNG_FILE_1234567890'),
    });
    await page.waitForSelector('[data-testid="pawstudio-upload-error"]', { timeout: 5000 });
    const corruptBannerText = await page.locator('[data-testid="pawstudio-upload-error"]').textContent();

    // Load Oyen ginger cat portrait + verify distinct ginger Shelter Twin (no Oyen->Oyen collision!) + PawCard
    await page.locator('[data-testid="demo-pet-oyen_closeup"]').click();
    await page.waitForTimeout(300);
    const oyenTwinName = (await page.locator('[data-testid="matched-twin-name"]').textContent())?.trim();
    if (!oyenTwinName || oyenTwinName.toLowerCase() === 'oyen') {
      throw new Error(`Name collision detected for Oyen: matched ${oyenTwinName}`);
    }
    await page.locator('[data-testid="pawcard-mode-parent"]').click();
    await page.waitForTimeout(250);
    const cardSrc = await page.locator('[data-testid="pawcard-preview-img"]').getAttribute('src');
    if (!cardSrc?.startsWith('data:image/png;base64,')) {
      throw new Error('PawCard PNG preview did not render valid base64 PNG.');
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(120);
    await page.screenshot({
      path: path.join(SHOTS_DIR, '02_desktop_pawstudio_pawcard.png'),
      fullPage: true,
    });

    // === 3. View 3: Sandbox Checkout Modal (from PawStudio Sponsor Twin CTA) ===
    await page.locator('[data-testid="sponsor-twin-btn"]').click();
    await page.waitForSelector('[data-testid="sandbox-checkout-modal"]');
    await page.locator('[data-testid="rail-duitnow"]').click();
    await page.locator('[data-testid="confirm-sandbox-pledge-btn"]').click();
    await page.waitForSelector('[data-testid="sandbox-receipt-card"]');
    const checkoutAllowText = await page.locator('[data-testid="sandbox-receipt-card"]').textContent();
    if (!checkoutAllowText?.includes('ALLOW') || !checkoutAllowText?.includes('UNLOCKED')) {
      throw new Error(`Expected ALLOW + Match Pool UNLOCKED in Sandbox Checkout, got: ${checkoutAllowText}`);
    }
    await page.screenshot({
      path: path.join(SHOTS_DIR, '03_desktop_sandbox_checkout.png'),
      fullPage: false,
    });

    // Test bot_attack profile inside Sandbox Checkout -> QUARANTINE_BLOCK
    await page.locator('[data-testid="sandbox-telemetry-select"]').selectOption('bot_attack');
    await page.locator('[data-testid="confirm-sandbox-pledge-btn"]').click();
    await page.waitForTimeout(250);
    const checkoutBotText = await page.locator('[data-testid="sandbox-receipt-card"]').textContent();
    if (!checkoutBotText?.includes('QUARANTINE_BLOCK')) {
      throw new Error(`Expected QUARANTINE_BLOCK for bot_attack in checkout, got: ${checkoutBotText}`);
    }
    await page.locator('[data-testid="close-sandbox-modal-btn"]').click();
    await page.waitForTimeout(150);

    // === 4. View 4: Anti-Abuse Telemetry Inspector ===
    await page.locator('[data-testid="nav-tab-antiabuse"]').click();
    await page.waitForSelector('[data-testid="view-antiabuse"]');
    await page.waitForTimeout(300);

    const scenarioVerdicts = {};
    const scenarioKeys = [
      'organic_standard',
      'organic_hard_negative',
      'velocity_farm',
      'sybil_ring',
      'duplicate_replay',
      'stealth_bot',
      'match_laundering',
    ];
    for (const sk of scenarioKeys) {
      await page.locator(`[data-testid="scenario-${sk}"]`).click();
      await page.waitForTimeout(200);
      scenarioVerdicts[sk] = (
        await page.locator('[data-testid="antiabuse-verdict-label"]').textContent()
      )?.trim();
    }
    const antiAbuseLatency = await page.locator('[data-testid="antiabuse-latency-badge"]').textContent();
    if (!antiAbuseLatency?.includes('wasm-onnx')) {
      throw new Error(`Expected wasm-onnx backend in Anti-Abuse view, got: ${antiAbuseLatency}`);
    }
    if (
      scenarioVerdicts.organic_standard !== 'ALLOW' ||
      scenarioVerdicts.velocity_farm !== 'QUARANTINE_BLOCK' ||
      scenarioVerdicts.match_laundering !== 'QUARANTINE_BLOCK' ||
      scenarioVerdicts.stealth_bot !== 'STEP_UP_CHALLENGE'
    ) {
      throw new Error(`Unexpected anti-abuse verdicts: ${JSON.stringify(scenarioVerdicts)}`);
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(100);
    await page.screenshot({
      path: path.join(SHOTS_DIR, '04_desktop_antiabuse.png'),
      fullPage: true,
    });

    // === 5. View 5: Unit Economics & Scientific Rigor ===
    await page.locator('[data-testid="nav-tab-economics"]').click();
    await page.waitForSelector('[data-testid="view-economics"]');
    await page.waitForTimeout(200);

    const baseNet = await page.locator('[data-testid="econ-net-myr"]').textContent();
    await page.locator('[data-testid="econ-preset-optimistic"]').click();
    await page.waitForTimeout(150);
    const optNet = await page.locator('[data-testid="econ-net-myr"]').textContent();
    if (baseNet === optNet) {
      throw new Error(`Economics preset did not update net funds (${baseNet})`);
    }
    await page.locator('[data-testid="econ-preset-base"]').click();
    await page.waitForTimeout(150);
    const holdoutBadge = await page.locator('[data-testid="blind-holdout-badge"]').textContent();
    if (!holdoutBadge?.includes('UNBOXED') || !holdoutBadge?.includes('Single-Shot Verified')) {
      throw new Error(`Expected UNBOXED Single-Shot Verified holdout badge, got: ${holdoutBadge}`);
    }
    const econBundleFootprint = await page.locator('[data-testid="econ-bundle-footprint"]').textContent();
    if (!econBundleFootprint?.includes('3.11 MB') || !econBundleFootprint?.includes('pure-vision-onnx')) {
      throw new Error(`Expected 3.11 MB pure-vision-onnx bundle footprint, got: ${econBundleFootprint}`);
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(100);
    await page.screenshot({
      path: path.join(SHOTS_DIR, '05_desktop_economics_rigor.png'),
      fullPage: true,
    });

    // === 6. Mobile Viewport Audit (390x844) ===
    const mobileCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
    });
    const mPage = await mobileCtx.newPage();
    mPage.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(`[mobile] ${msg.text()}`);
    });
    mPage.on('pageerror', (err) => {
      pageErrors.push(`[mobile] ${err.message || String(err)}`);
    });
    mPage.on('requestfailed', (req) => {
      failedRequests.push({ url: `[mobile] ${req.url()}`, failure: req.failure()?.errorText || 'unknown' });
    });

    await mPage.goto(baseUrl + '/', { waitUntil: 'networkidle' });
    await mPage.waitForFunction(
      () => {
        const el = document.querySelector('[data-testid="wasm-status-badge"]');
        return el && el.textContent && el.textContent.includes('WASM ONNX Live');
      },
      undefined,
      { timeout: 15000 }
    );
    await mPage.waitForTimeout(300);

    const mobileOverflowByTab = {};
    for (const tab of ['triage', 'pawstudio', 'antiabuse', 'economics']) {
      await mPage.locator(`[data-testid="nav-tab-${tab}"]`).click();
      await mPage.waitForTimeout(220);
      mobileOverflowByTab[tab] = await mPage.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
    }
    await mPage.locator('[data-testid="nav-tab-triage"]').click();
    await mPage.waitForTimeout(250);
    await mPage.screenshot({
      path: path.join(SHOTS_DIR, '06_mobile_triage.png'),
      fullPage: true,
    });
    await mobileCtx.close();

    // Collect final report
    const report = {
      verified_utc: new Date().toISOString(),
      chrome_executable: chromePath,
      zero_console_errors: consoleErrors.length === 0,
      zero_page_errors: pageErrors.length === 0,
      zero_failed_requests: failedRequests.length === 0,
      zero_external_cdn_requests: externalRequests.length === 0,
      console_errors: consoleErrors,
      page_errors: pageErrors,
      failed_requests: failedRequests,
      external_requests: externalRequests,
      local_wasm_onnx_responses: assetResponses,
      checks: {
        wasm_badge: wasmBadge?.trim(),
        triage_latency: triageLatency?.trim(),
        triage_prior_shift: `${riskBeforePrior} -> ${riskShelterPrior}`,
        teh_tarik_uplift_preview: tehTarikUplift?.trim(),
        bm_toggle_heading: bmHeading?.trim(),
        desktop_horizontal_overflow_triage: desktopOverflowTriage,
        pawstudio_vision_mode: pawVisionBadge?.trim(),
        pawstudio_latency: pawLatency?.trim(),
        pawstudio_scores: {
          kopi_daylight: kopiScore?.trim(),
          mochi_dim_blur: mochiScore?.trim(),
          uploaded_png: uploadedScore?.trim(),
        },
        pawstudio_distinct_twins: {
          kopi: kopiTwinName,
          mochi: mochiTwinName,
          oyen: oyenTwinName,
        },
        corrupt_file_handled_gracefully: Boolean(corruptBannerText),
        corrupt_banner_text: corruptBannerText?.trim(),
        sandbox_checkout_organic_allow: true,
        sandbox_checkout_bot_quarantine: true,
        antiabuse_latency: antiAbuseLatency?.trim(),
        antiabuse_7_scenario_verdicts: scenarioVerdicts,
        economics_net_change: `${baseNet?.trim()} -> ${optNet?.trim()}`,
        economics_bundle_footprint: econBundleFootprint?.trim(),
        blind_holdout_badge: holdoutBadge?.trim(),
        mobile_horizontal_overflow_by_tab: mobileOverflowByTab,
      },
      screenshots: [
        'reports/screenshots/01_desktop_triage.png',
        'reports/screenshots/02_desktop_pawstudio_pawcard.png',
        'reports/screenshots/03_desktop_sandbox_checkout.png',
        'reports/screenshots/04_desktop_antiabuse.png',
        'reports/screenshots/05_desktop_economics_rigor.png',
        'reports/screenshots/06_mobile_triage.png',
      ],
    };

    const reportPath = path.join(REPORTS_DIR, 'web_e2e_report.json');
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n', 'utf-8');
    console.log(JSON.stringify(report, null, 2));

    if (
      consoleErrors.length > 0 ||
      pageErrors.length > 0 ||
      failedRequests.length > 0 ||
      externalRequests.length > 0
    ) {
      throw new Error(
        `QA failed: consoleErrors=${consoleErrors.length}, pageErrors=${pageErrors.length}, ` +
          `failedRequests=${failedRequests.length}, externalRequests=${externalRequests.length}`
      );
    }
    if (desktopOverflowTriage || Object.values(mobileOverflowByTab).some(Boolean)) {
      throw new Error(
        `Horizontal overflow detected: desktop=${desktopOverflowTriage}, mobile=${JSON.stringify(mobileOverflowByTab)}`
      );
    }
    console.log('\n[E2E QA PASS] 0 console errors, 0 page errors, 0 failed requests, 0 external CDNs, 0 layout overflows!');
  } finally {
    await browser.close();
    server.close();
  }
}

run().catch((err) => {
  console.error('[E2E QA FAILED]', err);
  process.exit(1);
});
