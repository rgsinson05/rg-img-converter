/**
 * FLUX·IMG — Client-Side Image Conversion Engine
 * Uses HTML5 Canvas + Blob APIs (AVIF, WebP, JPG, PNG) — 100% browser local.
 */
(function (global) {
  'use strict';

  const FORMAT_META = {
    avif: { mime: 'image/avif', ext: 'avif', label: 'AVIF', lossy: true },
    webp: { mime: 'image/webp', ext: 'webp', label: 'WEBP', lossy: true },
    jpeg: { mime: 'image/jpeg', ext: 'jpg', label: 'JPG', lossy: true },
    png:  { mime: 'image/png',  ext: 'png',  label: 'PNG', lossy: false }
  };

  let cachedAvifSupport = null;

  /**
   * Detects whether the user's browser supports native Canvas AVIF encoding.
   */
  async function supportsAvifEncoding() {
    if (cachedAvifSupport !== null) return cachedAvifSupport;
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 2;
      canvas.height = 2;
      const blob = await new Promise((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/avif', 0.8)
      );
      cachedAvifSupport = Boolean(blob && blob.type === 'image/avif');
    } catch {
      cachedAvifSupport = false;
    }
    return cachedAvifSupport;
  }

  /**
   * Loads an image File into an HTMLImageElement to inspect dimensions & draw to canvas.
   */
  function loadImageFromFile(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        resolve({ img, objectUrl: url, width: img.naturalWidth, height: img.naturalHeight });
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error(`Unable to decode "${file.name}".`));
      };
      img.src = url;
    });
  }

  /**
   * Converts a single image file according to user configuration.
   */
  async function convertImageFile(file, options) {
    const formatKey = FORMAT_META[options.format] ? options.format : 'webp';
    const meta = FORMAT_META[formatKey];
    const quality = Math.min(1, Math.max(0.1, (options.quality || 82) / 100));

    const { img, objectUrl, width, height } = await loadImageFromFile(file);

    try {
      let targetW = width;
      let targetH = height;

      // Smart Downscale Only (preserves aspect ratio, never distorts or upscales)
      if (options.resizeEnabled && options.maxWidth > 0 && width > options.maxWidth) {
        const ratio = options.maxWidth / width;
        targetW = Math.round(options.maxWidth);
        targetH = Math.max(1, Math.round(height * ratio));
      }

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;

      const ctx = canvas.getContext('2d', { alpha: formatKey !== 'jpeg' });
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      // Fill white background for JPG so transparent PNG/WebP areas stay clean
      if (formatKey === 'jpeg') {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, targetW, targetH);
      }

      ctx.drawImage(img, 0, 0, targetW, targetH);

      const blob = await new Promise((resolve, reject) => {
        canvas.toBlob(
          (result) => {
            if (!result) {
              reject(new Error(`Browser failed to encode ${meta.label}.`));
              return;
            }
            resolve(result);
          },
          meta.mime,
          meta.lossy ? quality : undefined
        );
      });

      // Verify browser did not silently fall back to PNG when AVIF was requested
      if (formatKey === 'avif' && blob.type !== 'image/avif') {
        throw new Error(
          'Your current browser does not natively encode AVIF via Canvas. Try Chrome/Edge/Firefox or choose WEBP.'
        );
      }

      const baseName = file.name.replace(/\.[^/.]+$/, '');
      const outputName = `${baseName}.${meta.ext}`;

      return {
        blob,
        outputUrl: URL.createObjectURL(blob),
        outputName,
        outputSize: blob.size,
        outputFormat: meta.label,
        outputWidth: targetW,
        outputHeight: targetH,
        originalWidth: width,
        originalHeight: height
      };
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  /**
   * Formats byte counts into crisp human-readable strings (e.g., 2.4 MB, 310 KB).
   */
  function formatBytes(bytes) {
    if (!bytes || bytes <= 0) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
    const value = bytes / Math.pow(1024, i);
    return `${value >= 100 || i === 0 ? Math.round(value) : value.toFixed(value >= 10 ? 1 : 2)} ${units[i]}`;
  }

  /**
   * Infers a clean uppercase source format label from MIME type or filename.
   */
  function detectSourceFormat(file) {
    const extMatch = file.name.match(/\.([a-z0-9]+)$/i);
    if (extMatch) {
      const ext = extMatch[1].toUpperCase();
      return ext === 'JPEG' ? 'JPG' : ext;
    }
    if (file.type && file.type.includes('/')) {
      const sub = file.type.split('/')[1].toUpperCase();
      return sub === 'JPEG' ? 'JPG' : sub;
    }
    return 'IMG';
  }

  global.FluxConverter = {
    FORMAT_META,
    supportsAvifEncoding,
    convertImageFile,
    formatBytes,
    detectSourceFormat
  };
})(window);
