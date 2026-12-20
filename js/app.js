/**
 * FLUX·IMG — Main UI Controller
 * Manages drag-and-drop, responsive file picker, queue rendering,
 * Neon Progress Ring animation, batch ZIP export, and LocalStorage sync.
 */
(function () {
  'use strict';

  const { getPrefs, savePrefs, getHistory, addHistoryEntries, clearHistory } = window.FluxStorage;
  const { FORMAT_META, supportsAvifEncoding, convertImageFile, formatBytes, detectSourceFormat } = window.FluxConverter;

  // DOM References
  const els = {
    dropZone: document.getElementById('dropZone'),
    fileInput: document.getElementById('fileInput'),
    browseBtn: document.getElementById('browseBtn'),
    formatBtns: Array.from(document.querySelectorAll('.format-option')),
    avifSupportBadge: document.getElementById('avifSupportBadge'),
    qualityBlock: document.getElementById('qualityControlBlock'),
    qualityFormatNote: document.getElementById('qualityFormatNote'),
    qualitySlider: document.getElementById('qualitySlider'),
    qualityValue: document.getElementById('qualityValue'),
    resizeToggle: document.getElementById('resizeToggle'),
    resizeInputs: document.getElementById('resizeInputs'),
    maxWidthInput: document.getElementById('maxWidthInput'),
    presetChips: Array.from(document.querySelectorAll('.preset-chip')),
    prefsSavedHint: document.getElementById('prefsSavedHint'),

    queueSection: document.getElementById('queueSection'),
    queueList: document.getElementById('queueList'),
    queueCountPill: document.getElementById('queueCountPill'),
    queueSummaryMeta: document.getElementById('queueSummaryMeta'),
    addMoreBtn: document.getElementById('addMoreBtn'),
    clearQueueBtn: document.getElementById('clearQueueBtn'),
    convertBtn: document.getElementById('convertBtn'),
    convertBtnLabel: document.getElementById('convertBtnLabel'),
    downloadZipBtn: document.getElementById('downloadZipBtn'),
    savingsOverview: document.getElementById('savingsOverview'),
    savingsOverviewText: document.getElementById('savingsOverviewText'),
    actionSubtext: document.getElementById('actionSubtext'),

    // Neon Progress Ring
    progressOverlay: document.getElementById('progressOverlay'),
    progressRingShell: document.getElementById('progressRingShell'),
    progressArc: document.getElementById('progressArc'),
    progressPercent: document.getElementById('progressPercent'),
    progressStep: document.getElementById('progressStep'),
    progressTitle: document.getElementById('progressTitle'),
    progressFilename: document.getElementById('progressFilename'),

    // History Drawer
    openHistoryBtn: document.getElementById('openHistoryBtn'),
    closeHistoryBtn: document.getElementById('closeHistoryBtn'),
    historyDrawer: document.getElementById('historyDrawer'),
    drawerBackdrop: document.getElementById('drawerBackdrop'),
    historyCountBadge: document.getElementById('historyCountBadge'),
    historyList: document.getElementById('historyList'),
    lifetimeCount: document.getElementById('lifetimeCount'),
    lifetimeSaved: document.getElementById('lifetimeSaved'),
    clearHistoryBtn: document.getElementById('clearHistoryBtn'),

    // Preview Lightbox
    previewModal: document.getElementById('previewModal'),
    previewTitle: document.getElementById('previewTitle'),
    previewImg: document.getElementById('previewImg'),
    previewMeta: document.getElementById('previewMeta'),
    closePreviewBtn: document.getElementById('closePreviewBtn'),

    toastStack: document.getElementById('toastStack')
  };

  // State
  let prefs = getPrefs();
  let queue = [];
  let isConverting = false;
  let avifNativeSupported = true;
  let idCounter = 1;

  // Ring geometry: r = 92 => circumference = 2 * PI * 92
  const RING_CIRCUMFERENCE = 2 * Math.PI * 92;
  let displayedProgress = 0;

  /* ========================================================================
     INITIALIZATION
     ======================================================================== */
  async function init() {
    applyPrefsToUI();
    renderHistory();
    bindEvents();
    refreshLucide();

    avifNativeSupported = await supportsAvifEncoding();
    updateAvifBadge();
  }

  function refreshLucide() {
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  }

  /* ========================================================================
     SETTINGS & LOCALSTORAGE SYNC
     ======================================================================== */
  function applyPrefsToUI() {
    // Format pills
    els.formatBtns.forEach((btn) => {
      const active = btn.dataset.format === prefs.format;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-checked', String(active));
    });

    // Quality slider
    const meta = FORMAT_META[prefs.format] || FORMAT_META.webp;
    els.qualitySlider.value = String(prefs.quality);
    updateSliderTrack(prefs.quality);

    if (meta.lossy) {
      els.qualityBlock.classList.remove('is-lossless');
      els.qualitySlider.disabled = false;
      els.qualityValue.textContent = `${prefs.quality}%`;
      els.qualityFormatNote.textContent = `(${meta.label})`;
    } else {
      els.qualityBlock.classList.add('is-lossless');
      els.qualitySlider.disabled = true;
      els.qualityValue.textContent = 'LOSSLESS';
      els.qualityFormatNote.textContent = '(PNG)';
    }

    // Resize controls
    els.resizeToggle.checked = Boolean(prefs.resizeEnabled);
    els.maxWidthInput.value = String(prefs.maxWidth || 1920);
    els.resizeInputs.classList.toggle('disabled', !prefs.resizeEnabled);
    els.maxWidthInput.disabled = !prefs.resizeEnabled;

    els.presetChips.forEach((chip) => {
      chip.disabled = !prefs.resizeEnabled;
      chip.classList.toggle('active', Number(chip.dataset.width) === Number(prefs.maxWidth));
    });

    updateAvifBadge();
  }

  function updateAvifBadge() {
    if (prefs.format !== 'avif') {
      els.avifSupportBadge.hidden = true;
      return;
    }
    els.avifSupportBadge.hidden = false;
    if (avifNativeSupported) {
      els.avifSupportBadge.textContent = 'BROWSER READY';
      els.avifSupportBadge.classList.add('ok');
    } else {
      els.avifSupportBadge.textContent = 'NO NATIVE AVIF';
      els.avifSupportBadge.classList.remove('ok');
    }
  }

  function updateSliderTrack(val) {
    const min = Number(els.qualitySlider.min);
    const max = Number(els.qualitySlider.max);
    const pct = ((val - min) / (max - min)) * 100;
    els.qualitySlider.style.setProperty('--slider-pct', `${pct}%`);
  }

  let flashTimer = null;
  function persistPrefs() {
    savePrefs(prefs);
    els.prefsSavedHint.classList.add('flash');
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => els.prefsSavedHint.classList.remove('flash'), 900);
    // Re-render target format route badges on pending cards
    renderQueue();
  }

  /* ========================================================================
     EVENT BINDING
     ======================================================================== */
  function bindEvents() {
    // Dropzone click & keyboard
    els.browseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      els.fileInput.click();
    });

    els.dropZone.addEventListener('click', () => els.fileInput.click());
    els.dropZone.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        els.fileInput.click();
      }
    });

    els.fileInput.addEventListener('change', (e) => {
      if (e.target.files && e.target.files.length > 0) {
        addFiles(Array.from(e.target.files));
        e.target.value = '';
      }
    });

    // Drag & Drop events
    ['dragenter', 'dragover'].forEach((evt) => {
      els.dropZone.addEventListener(evt, (e) => {
        e.preventDefault();
        e.stopPropagation();
        els.dropZone.classList.add('drag-over');
      });
    });

    ['dragleave', 'drop'].forEach((evt) => {
      els.dropZone.addEventListener(evt, (e) => {
        e.preventDefault();
        e.stopPropagation();
        els.dropZone.classList.remove('drag-over');
      });
    });

    els.dropZone.addEventListener('drop', (e) => {
      const files = Array.from(e.dataTransfer.files || []);
      addFiles(files);
    });

    // Global paste support (Ctrl+V screenshots/images)
    window.addEventListener('paste', (e) => {
      if (!e.clipboardData || !e.clipboardData.files.length) return;
      const imageFiles = Array.from(e.clipboardData.files).filter((f) => f.type.startsWith('image/'));
      if (imageFiles.length) {
        addFiles(imageFiles);
        showToast(`Pasted ${imageFiles.length} image${imageFiles.length > 1 ? 's' : ''} from clipboard.`);
      }
    });

    // Format buttons
    els.formatBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        prefs.format = btn.dataset.format;
        applyPrefsToUI();
        persistPrefs();
      });
    });

    // Quality slider
    els.qualitySlider.addEventListener('input', () => {
      prefs.quality = Number(els.qualitySlider.value);
      els.qualityValue.textContent = `${prefs.quality}%`;
      updateSliderTrack(prefs.quality);
    });
    els.qualitySlider.addEventListener('change', persistPrefs);

    // Resize toggle & inputs
    els.resizeToggle.addEventListener('change', () => {
      prefs.resizeEnabled = els.resizeToggle.checked;
      applyPrefsToUI();
      persistPrefs();
    });

    els.maxWidthInput.addEventListener('input', () => {
      const val = parseInt(els.maxWidthInput.value, 10);
      if (!Number.isNaN(val) && val >= 64) {
        prefs.maxWidth = Math.min(16000, val);
        els.presetChips.forEach((c) => c.classList.toggle('active', Number(c.dataset.width) === prefs.maxWidth));
      }
    });
    els.maxWidthInput.addEventListener('change', () => {
      if (!prefs.maxWidth || prefs.maxWidth < 64) prefs.maxWidth = 1920;
      els.maxWidthInput.value = String(prefs.maxWidth);
      persistPrefs();
    });

    els.presetChips.forEach((chip) => {
      chip.addEventListener('click', () => {
        prefs.maxWidth = Number(chip.dataset.width);
        applyPrefsToUI();
        persistPrefs();
      });
    });

    // Queue actions
    els.addMoreBtn.addEventListener('click', () => els.fileInput.click());
    els.clearQueueBtn.addEventListener('click', clearQueue);
    els.convertBtn.addEventListener('click', runBatchConversion);
    els.downloadZipBtn.addEventListener('click', downloadAllAsZip);

    // Queue delegated card actions
    els.queueList.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const id = Number(btn.dataset.id);
      const item = queue.find((q) => q.id === id);
      if (!item) return;

      const action = btn.dataset.action;
      if (action === 'remove') removeItem(id);
      if (action === 'download') downloadSingle(item);
      if (action === 'preview') openPreview(item);
    });

    // History Drawer
    els.openHistoryBtn.addEventListener('click', () => toggleDrawer(true));
    els.closeHistoryBtn.addEventListener('click', () => toggleDrawer(false));
    els.drawerBackdrop.addEventListener('click', () => toggleDrawer(false));
    els.clearHistoryBtn.addEventListener('click', () => {
      clearHistory();
      renderHistory();
      showToast('Conversion history cleared.');
    });

    // Preview Modal
    els.closePreviewBtn.addEventListener('click', closePreview);
    els.previewModal.addEventListener('click', (e) => {
      if (e.target === els.previewModal) closePreview();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        toggleDrawer(false);
        closePreview();
      }
    });
  }

  /* ========================================================================
     QUEUE MANAGEMENT
     ======================================================================== */
  function addFiles(files) {
    const valid = files.filter((f) => f.type.startsWith('image/') || /\.(png|jpe?g|webp|avif|gif|bmp)$/i.test(f.name));
    const skipped = files.length - valid.length;

    if (skipped > 0) {
      showToast(`Skipped ${skipped} non-image file${skipped > 1 ? 's' : ''}.`, 'warn');
    }

    if (!valid.length) return;

    valid.forEach((file) => {
      const previewUrl = URL.createObjectURL(file);
      const item = {
        id: idCounter++,
        file,
        name: file.name,
        sourceFormat: detectSourceFormat(file),
        originalSize: file.size,
        previewUrl,
        dimensions: null,
        status: 'ready', // ready | done | error
        errorMessage: '',
        result: null
      };

      // Probe natural dimensions asynchronously for card metadata
      const probe = new Image();
      probe.onload = () => {
        item.dimensions = `${probe.naturalWidth}×${probe.naturalHeight}`;
        const dimEl = document.querySelector(`[data-dim-id="${item.id}"]`);
        if (dimEl) dimEl.textContent = item.dimensions;
      };
      probe.src = previewUrl;

      queue.push(item);
    });

    renderQueue();
    els.queueSection.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function removeItem(id) {
    const idx = queue.findIndex((q) => q.id === id);
    if (idx === -1) return;
    const [removed] = queue.splice(idx, 1);
    revokeItemUrls(removed);
    renderQueue();
  }

  function clearQueue() {
    queue.forEach(revokeItemUrls);
    queue = [];
    renderQueue();
  }

  function revokeItemUrls(item) {
    if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
    if (item.result && item.result.outputUrl) URL.revokeObjectURL(item.result.outputUrl);
  }

  /* ========================================================================
     RENDER QUEUE CARDS
     ======================================================================== */
  function renderQueue() {
    if (queue.length === 0) {
      els.queueSection.hidden = true;
      return;
    }

    els.queueSection.hidden = false;
    els.queueCountPill.textContent = String(queue.length);

    const targetMeta = FORMAT_META[prefs.format] || FORMAT_META.webp;
    const totalInputBytes = queue.reduce((sum, q) => sum + q.originalSize, 0);
    const doneItems = queue.filter((q) => q.status === 'done' && q.result);

    els.queueSummaryMeta.textContent = `Total input: ${formatBytes(totalInputBytes)}`;

    els.queueList.innerHTML = queue
      .map((item) => {
        const displayTarget = item.result ? item.result.outputFormat : targetMeta.label;
        const sizeBlock = renderSizeComparison(item);
        const statusBlock = renderStatusPill(item);

        const dimText = item.result
          ? `${item.result.outputWidth}×${item.result.outputHeight}`
          : item.dimensions || 'Reading...';

        return `
          <article class="queue-card status-${item.status}">
            <div class="thumb-wrap" data-action="preview" data-id="${item.id}" title="Preview image">
              <img src="${item.result ? item.result.outputUrl : item.previewUrl}" alt="${escapeHtml(item.name)}" loading="lazy" />
              <div class="thumb-overlay"><i data-lucide="eye"></i></div>
            </div>

            <div class="card-main">
              <div class="card-title-row">
                <span class="card-filename" title="${escapeHtml(item.name)}">${escapeHtml(item.name)}</span>
                <span class="format-route mono">
                  <span>${escapeHtml(item.sourceFormat)}</span>
                  <i data-lucide="arrow-right"></i>
                  <span class="target-fmt">${escapeHtml(displayTarget)}</span>
                </span>
                ${statusBlock}
              </div>

              <div class="card-metrics-row mono">
                ${sizeBlock}
                <span class="dim-meta" data-dim-id="${item.id}">${escapeHtml(dimText)}</span>
              </div>
            </div>

            <div class="card-actions">
              ${
                item.status === 'done' && item.result
                  ? `<button type="button" class="btn-card-download" data-action="download" data-id="${item.id}">
                      <i data-lucide="download"></i>
                      <span>Download</span>
                    </button>`
                  : ''
              }
              <button type="button" class="icon-only-btn neo-btn danger-hover" data-action="remove" data-id="${item.id}" aria-label="Remove ${escapeHtml(item.name)}">
                <i data-lucide="x"></i>
              </button>
            </div>
          </article>
        `;
      })
      .join('');

    // Update Action Bar
    const count = queue.length;
    const allConverted = doneItems.length === count;
    els.convertBtnLabel.textContent = allConverted
      ? `Re-Convert ${count > 1 ? `All (${count})` : 'Image'}`
      : `Convert ${count > 1 ? `All (${count})` : 'Image'} → ${targetMeta.label}`;

    // Batch ZIP button visibility
    if (doneItems.length >= 2) {
      els.downloadZipBtn.hidden = false;
    } else if (doneItems.length === 1) {
      els.downloadZipBtn.hidden = true;
    } else {
      els.downloadZipBtn.hidden = true;
    }

    // Total savings banner
    if (doneItems.length > 0) {
      const origSum = doneItems.reduce((s, q) => s + q.originalSize, 0);
      const outSum = doneItems.reduce((s, q) => s + q.result.outputSize, 0);
      const diff = origSum - outSum;
      const pct = origSum > 0 ? Math.round((Math.abs(diff) / origSum) * 100) : 0;

      els.savingsOverview.hidden = false;
      if (diff >= 0) {
        els.savingsOverviewText.textContent = `${formatBytes(origSum)} → ${formatBytes(outSum)} (-${pct}% saved)`;
        els.savingsOverview.style.color = 'var(--success)';
      } else {
        els.savingsOverviewText.textContent = `${formatBytes(origSum)} → ${formatBytes(outSum)} (+${pct}% larger)`;
        els.savingsOverview.style.color = 'var(--warning)';
      }
      els.actionSubtext.textContent =
        doneItems.length >= 2
          ? `${doneItems.length} files ready — download individually or grab the ZIP bundle.`
          : 'Converted and ready to download.';
    } else {
      els.savingsOverview.hidden = true;
      els.actionSubtext.textContent = `Output: ${targetMeta.label}${targetMeta.lossy ? ` @ ${prefs.quality}% quality` : ' (Lossless)'}${prefs.resizeEnabled ? ` · Max ${prefs.maxWidth}px` : ''}`;
    }

    refreshLucide();
  }

  function renderSizeComparison(item) {
    if (item.status === 'error') {
      return `<span style="color:var(--danger)">${escapeHtml(item.errorMessage || 'Conversion failed')}</span>`;
    }
    if (item.status === 'done' && item.result) {
      const orig = item.originalSize;
      const out = item.result.outputSize;
      const delta = ((out - orig) / Math.max(1, orig)) * 100;
      const rounded = Math.round(Math.abs(delta));
      const isSmaller = out <= orig;
      const sign = isSmaller ? '-' : '+';

      return `
        <span class="size-compare">
          <span>${formatBytes(orig)}</span>
          <span class="size-arrow">→</span>
          <strong>${formatBytes(out)}</strong>
        </span>
        <span class="delta-badge ${isSmaller ? 'saved' : 'larger'}">${sign}${rounded}%</span>
      `;
    }
    return `
      <span class="size-compare">
        <span>${formatBytes(item.originalSize)}</span>
        <span class="size-arrow">→</span>
        <span style="color:var(--text-muted)">pending</span>
      </span>
    `;
  }

  function renderStatusPill(item) {
    if (item.status === 'done') {
      return `<span class="status-pill done mono"><i class="ph-fill ph-check-circle"></i>DONE</span>`;
    }
    if (item.status === 'error') {
      return `<span class="status-pill error mono">ERROR</span>`;
    }
    return `<span class="status-pill ready mono">READY</span>`;
  }

  /* ========================================================================
     NEON PROGRESS RING + % ENGINE
     ======================================================================== */
  function openProgressRing(totalFiles) {
    displayedProgress = 0;
    setRingVisual(0);
    els.progressStep.textContent = `0 / ${totalFiles} FILES`;
    els.progressTitle.textContent = 'Charging Local Engine...';
    els.progressFilename.textContent = 'Initializing canvas pipeline';
    els.progressOverlay.hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function closeProgressRing() {
    els.progressOverlay.hidden = true;
    document.body.style.overflow = '';
  }

  function setRingVisual(percent) {
    const clamped = Math.max(0, Math.min(100, percent));
    const offset = RING_CIRCUMFERENCE * (1 - clamped / 100);
    els.progressArc.style.strokeDashoffset = String(offset);
    els.progressPercent.textContent = `${Math.round(clamped)}%`;
    // Intensify neon glow smoothly as percentage increases
    const glowLevel = (0.15 + (clamped / 100) * 0.85).toFixed(3);
    els.progressRingShell.style.setProperty('--ring-glow-level', glowLevel);
  }

  function animateProgressTo(targetPercent, durationMs = 240) {
    return new Promise((resolve) => {
      const startVal = displayedProgress;
      const startTime = performance.now();

      function tick(now) {
        const elapsed = now - startTime;
        const t = Math.min(1, elapsed / durationMs);
        // Ease-out cubic
        const eased = 1 - Math.pow(1 - t, 3);
        displayedProgress = startVal + (targetPercent - startVal) * eased;
        setRingVisual(displayedProgress);
        if (t < 1) {
          requestAnimationFrame(tick);
        } else {
          displayedProgress = targetPercent;
          setRingVisual(targetPercent);
          resolve();
        }
      }
      requestAnimationFrame(tick);
    });
  }

  /* ========================================================================
     BATCH CONVERSION EXECUTION
     ======================================================================== */
  async function runBatchConversion() {
    if (isConverting || queue.length === 0) return;

    isConverting = true;
    els.convertBtn.disabled = true;

    const total = queue.length;
    const newHistoryEntries = [];
    let successCount = 0;
    let failCount = 0;

    openProgressRing(total);
    await animateProgressTo(8, 180);

    for (let i = 0; i < total; i++) {
      const item = queue[i];
      els.progressTitle.textContent = `Converting to ${(FORMAT_META[prefs.format] || FORMAT_META.webp).label}...`;
      els.progressStep.textContent = `${i + 1} / ${total} FILES`;
      els.progressFilename.textContent = item.name;

      // Smooth mid-file progress bump so single-file conversions also show charging animation
      const midTarget = ((i + 0.45) / total) * 100;
      await animateProgressTo(Math.max(displayedProgress, midTarget), 160);

      try {
        if (item.result && item.result.outputUrl) {
          URL.revokeObjectURL(item.result.outputUrl);
        }

        const result = await convertImageFile(item.file, {
          format: prefs.format,
          quality: prefs.quality,
          resizeEnabled: prefs.resizeEnabled,
          maxWidth: prefs.maxWidth
        });

        item.result = result;
        item.status = 'done';
        item.errorMessage = '';
        successCount++;

        newHistoryEntries.push({
          id: `${Date.now()}-${i}`,
          filename: result.outputName,
          fromFormat: item.sourceFormat,
          toFormat: result.outputFormat,
          originalSize: item.originalSize,
          convertedSize: result.outputSize,
          dimensions: `${result.outputWidth}×${result.outputHeight}`,
          timestamp: Date.now()
        });
      } catch (err) {
        item.status = 'error';
        item.errorMessage = err.message || 'Conversion failed';
        failCount++;
      }

      const doneTarget = ((i + 1) / total) * 100;
      await animateProgressTo(doneTarget, 200);
    }

    els.progressTitle.textContent = failCount === 0 ? 'Conversion Complete!' : 'Finished with Warnings';
    await new Promise((r) => setTimeout(r, 340));

    closeProgressRing();
    isConverting = false;
    els.convertBtn.disabled = false;

    if (newHistoryEntries.length > 0) {
      addHistoryEntries(newHistoryEntries);
      renderHistory();
    }

    renderQueue();

    if (successCount > 0 && failCount === 0) {
      showToast(`Converted ${successCount} image${successCount > 1 ? 's' : ''} successfully!`);
    } else if (failCount > 0) {
      showToast(`${successCount} converted, ${failCount} failed.`, 'error');
    }
  }

  /* ========================================================================
     DOWNLOADS (INDIVIDUAL & BATCH ZIP)
     ======================================================================== */
  function downloadSingle(item) {
    if (!item.result) return;
    const link = document.createElement('a');
    link.href = item.result.outputUrl;
    link.download = item.result.outputName;
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  async function downloadAllAsZip() {
    const doneItems = queue.filter((q) => q.status === 'done' && q.result);
    if (!doneItems.length) return;

    if (typeof window.JSZip === 'undefined') {
      showToast('JSZip library failed to load. Check internet connection.', 'error');
      return;
    }

    const originalText = els.downloadZipBtn.innerHTML;
    els.downloadZipBtn.disabled = true;
    els.downloadZipBtn.innerHTML = `<i class="ph-duotone ph-spinner-gap"></i><span>Bundling ZIP...</span>`;

    try {
      const zip = new window.JSZip();
      const usedNames = new Map();

      doneItems.forEach((item) => {
        let name = item.result.outputName;
        if (usedNames.has(name)) {
          const count = usedNames.get(name) + 1;
          usedNames.set(name, count);
          const dotIdx = name.lastIndexOf('.');
          name = dotIdx > 0 ? `${name.slice(0, dotIdx)}_${count}${name.slice(dotIdx)}` : `${name}_${count}`;
        } else {
          usedNames.set(name, 1);
        }
        zip.file(name, item.result.blob);
      });

      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const url = URL.createObjectURL(zipBlob);

      const link = document.createElement('a');
      link.href = url;
      link.download = `fluximg-converted-${stamp}.zip`;
      document.body.appendChild(link);
      link.click();
      link.remove();

      setTimeout(() => URL.revokeObjectURL(url), 5000);
      showToast(`Downloaded ZIP with ${doneItems.length} images!`);
    } catch (err) {
      showToast(`ZIP export error: ${err.message}`, 'error');
    } finally {
      els.downloadZipBtn.disabled = false;
      els.downloadZipBtn.innerHTML = originalText;
    }
  }

  /* ========================================================================
     HISTORY DRAWER (LOCALSTORAGE)
     ======================================================================== */
  function toggleDrawer(open) {
    els.historyDrawer.classList.toggle('open', open);
    els.historyDrawer.setAttribute('aria-hidden', String(!open));
    els.drawerBackdrop.hidden = !open;
  }

  function renderHistory() {
    const history = getHistory();
    els.historyCountBadge.hidden = history.length === 0;
    els.historyCountBadge.textContent = String(history.length);
    els.lifetimeCount.textContent = String(history.length);

    const totalSavedBytes = history.reduce((acc, h) => acc + Math.max(0, (h.originalSize || 0) - (h.convertedSize || 0)), 0);
    els.lifetimeSaved.textContent = formatBytes(totalSavedBytes);

    if (history.length === 0) {
      els.historyList.innerHTML = `
        <div class="history-empty">
          <i class="ph-duotone ph-clock-counter-clockwise"></i>
          <p>No conversions logged yet.</p>
          <span class="mono" style="font-size:0.72rem;">Metadata is stored locally in your browser.</span>
        </div>
      `;
      return;
    }

    els.historyList.innerHTML = history
      .map((entry) => {
        const diff = entry.originalSize - entry.convertedSize;
        const pct = entry.originalSize > 0 ? Math.round((Math.abs(diff) / entry.originalSize) * 100) : 0;
        const isSaved = diff >= 0;
        const timeStr = new Date(entry.timestamp).toLocaleString([], {
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit'
        });

        return `
          <div class="history-item">
            <div class="history-item-top">
              <span class="history-name" title="${escapeHtml(entry.filename)}">${escapeHtml(entry.filename)}</span>
              <span class="delta-badge mono ${isSaved ? 'saved' : 'larger'}">${isSaved ? '-' : '+'}${pct}%</span>
            </div>
            <div class="history-item-meta mono">
              <span>${escapeHtml(entry.fromFormat)} → <strong style="color:var(--cyan)">${escapeHtml(entry.toFormat)}</strong></span>
              <span>${formatBytes(entry.originalSize)} → ${formatBytes(entry.convertedSize)}</span>
            </div>
            <div class="history-time mono">${timeStr} · ${escapeHtml(entry.dimensions || '')}</div>
          </div>
        `;
      })
      .join('');
  }

  /* ========================================================================
     PREVIEW MODAL & TOASTS
     ======================================================================== */
  function openPreview(item) {
    const isDone = item.status === 'done' && item.result;
    els.previewTitle.textContent = isDone ? item.result.outputName : item.name;
    els.previewImg.src = isDone ? item.result.outputUrl : item.previewUrl;
    els.previewMeta.textContent = isDone
      ? `${item.result.outputFormat} · ${item.result.outputWidth}×${item.result.outputHeight} · ${formatBytes(item.result.outputSize)}`
      : `${item.sourceFormat} · ${item.dimensions || ''} · ${formatBytes(item.originalSize)}`;
    els.previewModal.hidden = false;
  }

  function closePreview() {
    els.previewModal.hidden = true;
    els.previewImg.src = '';
  }

  function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast ${type === 'warn' ? 'toast-warn' : type === 'error' ? 'toast-error' : ''}`;
    toast.textContent = message;
    els.toastStack.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(8px)';
      toast.style.transition = 'all 0.25s ease';
      setTimeout(() => toast.remove(), 260);
    }, 3200);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  document.addEventListener('DOMContentLoaded', init);
})();
