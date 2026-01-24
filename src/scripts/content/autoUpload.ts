/**
 * Content Script: Auto Upload Large Images to PICS
 * Runs on web pages to automatically detect and upload NEW images to PICS
 */

const DEBUG_STORAGE_KEY = 'wwauto-auto-upload-debug';
let debugMode = true;
let autoUploadEnabled = true;
let sidePanelOpen = false;
let minImageWidth = 2160;
let minImageHeight = 1440;
let urlWhitelist: string[] = [];

function debugLog(...args: any[]): void {
  if (debugMode) {
    console.log('[Auto Upload Debug]', ...args);
  }
}

function loadDebugMode(): void {
  try {
    const stored = localStorage.getItem(DEBUG_STORAGE_KEY);
    if (stored !== null) {
      debugMode = stored === 'true';
    }
  } catch (e) {
    // Ignore error
  }
}

const DEBOUNCE_DELAY = 2000;
const seenImages = new Set<string>();
const pendingUploads = new Map<string, ReturnType<typeof setTimeout>>();
let initialScanComplete = false;

function getImageId(img: HTMLImageElement): string {
  return img.src;
}

function isLargeImage(img: HTMLImageElement): boolean {
  return img.naturalWidth >= minImageWidth && img.naturalHeight >= minImageHeight;
}

function markAsProcessed(img: HTMLImageElement): void {
  const id = getImageId(img);
  const timeout = pendingUploads.get(id);
  if (timeout) {
    clearTimeout(timeout);
    pendingUploads.delete(id);
  }
}

function getMatchedWhitelistDomain(): string | null {
  if (!urlWhitelist || urlWhitelist.length === 0) return 'ALL';
  const hostname = window.location.hostname;
  const matched = urlWhitelist.find(domain => {
    const d = domain.trim();
    return d && (hostname === d || hostname.endsWith(`.${d}`));
  });
  return matched || null;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

async function notifyDetectedImage(img: HTMLImageElement): Promise<void> {
  if (!autoUploadEnabled) return; // We use this flag for "Monitoring Enabled" now

  const matchedDomain = getMatchedWhitelistDomain();
  if (!matchedDomain) {
    debugLog(`[Detection] Skipped - Domain not in whitelist: ${window.location.hostname}`);
    return;
  }

  // Send detection log
  chrome.runtime.sendMessage({
    action: 'pics-log',
    message: `🔎 Detected on [${matchedDomain === 'ALL' ? window.location.hostname : matchedDomain}]: ${img.src.substring(0, 50)}...`
  }).catch(() => { });

  try {
    console.log(`[Detection] 📸 Found: ${img.naturalWidth}x${img.naturalHeight} - ${img.src.substring(0, 50)}...`);

    let base64 = '';
    try {
      // Try to fetch to get base64 (this handles some CORS cases better than canvas if headers allow)
      // Note: For some protected images, this fail. We can also try canvas.
      const response = await fetch(img.src);
      const blob = await response.blob();
      base64 = await blobToBase64(blob);
    } catch (e) {
      console.warn('[Detection] Failed to convert to base64', e);
      // Fallback or leave empty? 
      // If empty, side panel will try to load via URL (which might fail as seen).
    }

    chrome.runtime.sendMessage({
      action: 'pics-image-detected',
      image: {
        url: img.src,
        width: img.naturalWidth,
        height: img.naturalHeight,
        source: document.title || window.location.href,
        lastDetected: Date.now(),
        base64: base64
      }
    }).catch(() => { });
  } catch (error) {
    console.error('[Detection] Error:', error);
  }
}

function scheduleDetection(img: HTMLImageElement): void {
  const id = getImageId(img);
  if (pendingUploads.has(id)) clearTimeout(pendingUploads.get(id));

  const timeout = setTimeout(async () => {
    await notifyDetectedImage(img);
    markAsProcessed(img);
  }, DEBOUNCE_DELAY);

  pendingUploads.set(id, timeout);
}

function performInitialScan(): void {
  const images = document.querySelectorAll('img');
  images.forEach((img) => {
    if (img.complete && img.src) seenImages.add(getImageId(img));
  });
  initialScanComplete = true;
  console.log(`[Auto Upload] Initial scan: ${seenImages.size} existing images tracked.`);
}

function processImage(img: HTMLImageElement): void {
  if (!img.src) return;
  const id = getImageId(img);

  if (!seenImages.has(id)) {
    seenImages.add(id);

    const checkProcess = () => {
      if (isLargeImage(img)) {
        console.log(`[Auto Upload] Found NEW large image: ${id}`);
        scheduleDetection(img);
      }
    };

    if (img.complete) {
      checkProcess();
    } else {
      img.addEventListener('load', checkProcess, { once: true });
    }
  }
}

function checkForNewImages(): void {
  if (!initialScanComplete) return;

  const images = document.querySelectorAll('img');
  images.forEach(processImage);
}

function startMonitoring(): void {
  console.log('[Auto Upload] Starting monitoring...');
  performInitialScan();

  // Capture load events for dynamic images
  window.addEventListener('load', (event) => {
    if (event.target instanceof HTMLImageElement) {
      processImage(event.target);
    }
  }, true);

  let timeout: ReturnType<typeof setTimeout>;
  const observer = new MutationObserver(() => {
    clearTimeout(timeout);
    timeout = setTimeout(checkForNewImages, 500);
  });

  if (document.body) {
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['src'],
    });
  }
}

function init(): void {
  loadDebugMode();
  chrome.storage.local.get(['autoUploadEnabled', 'minImageWidth', 'minImageHeight', 'urlWhitelist', 'sidePanelOpen'], (result) => {
    if (result.autoUploadEnabled !== undefined) autoUploadEnabled = result.autoUploadEnabled;
    if (result.minImageWidth !== undefined) minImageWidth = result.minImageWidth;
    if (result.minImageHeight !== undefined) minImageHeight = result.minImageHeight;
    if (result.urlWhitelist !== undefined) urlWhitelist = result.urlWhitelist;
    if (result.sidePanelOpen !== undefined) sidePanelOpen = result.sidePanelOpen;

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', startMonitoring);
    } else {
      startMonitoring();
    }
  });

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === 'local') {
      if (changes.sidePanelOpen) sidePanelOpen = changes.sidePanelOpen.newValue;
      if (changes.autoUploadEnabled) autoUploadEnabled = changes.autoUploadEnabled.newValue;
    }
  });

  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'set-auto-upload-debug') {
      debugMode = request.enabled;
      localStorage.setItem(DEBUG_STORAGE_KEY, String(debugMode));
      sendResponse({ success: true });
    } else if (request.action === 'set-auto-upload-enabled') {
      autoUploadEnabled = request.enabled;
      chrome.storage.local.set({ autoUploadEnabled: request.enabled });
      sendResponse({ success: true });
    } else if (request.action === 'set-auto-upload-config') {
      if (request.minImageWidth !== undefined) minImageWidth = request.minImageWidth;
      if (request.minImageHeight !== undefined) minImageHeight = request.minImageHeight;
      if (request.urlWhitelist !== undefined) urlWhitelist = request.urlWhitelist;
      sendResponse({ success: true });
    }
    return true;
  });
}

init();

export { };
