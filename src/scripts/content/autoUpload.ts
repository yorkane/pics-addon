/**
 * Content Script: Auto Upload Large Images to PICS
 * Runs on web pages to automatically detect and upload NEW images to PICS
 */

// Debug logging
const DEBUG_STORAGE_KEY = 'wwauto-auto-upload-debug';
let debugMode = true; // 默认开启调试模式，方便排查问题

// Global flag to control auto upload feature
let autoUploadEnabled = true;

// Side panel state - when closed, auto upload is paused
let sidePanelOpen = true;

// Size filter configuration (default values, will be loaded from storage)
let minImageWidth = 1024;
let minImageHeight = 1024;

function debugLog(...args: any[]): void {
  if (debugMode) {
    console.log('[Auto Upload Debug]', ...args);
  }
}

// Load debug mode from storage
function loadDebugMode(): void {
  try {
    const stored = localStorage.getItem(DEBUG_STORAGE_KEY);
    // 只有当存储的值存在时才覆盖，否则保持默认值 (true)
    if (stored !== null) {
      debugMode = stored === 'true';
    }
    // 否则保持默认值 debugMode = true
    console.log('[Auto Upload] Debug mode:', debugMode ? 'ENABLED' : 'DISABLED');
    debugLog('Debug mode loaded:', debugMode);
  } catch (e) {
    // 出错时保持默认值
    console.log('[Auto Upload] Error loading debug mode, using default:', debugMode);
  }
}

// Configuration
const CHECK_INTERVAL = 1000; // 1 second
const DEBOUNCE_DELAY = 2000; // Wait 2 seconds after detecting a new image before uploading

// Track all images seen so far (including existing ones at page load)
const seenImages = new Set<string>();
// Track images that are pending upload (debounced)
const pendingUploads = new Map<string, NodeJS.Timeout>();
// Track if initial scan is complete
let initialScanComplete = false;

/**
 * Generate a unique identifier for an image element
 */
function getImageId(img: HTMLImageElement): string {
  // Use src as unique identifier
  return img.src;
}

/**
 * Check if an image is large enough to upload
 */
function isLargeImage(img: HTMLImageElement): boolean {
  return img.naturalWidth >= minImageWidth && img.naturalHeight >= minImageHeight;
}

/**
 * Check if image has already been seen
 */
function isSeen(img: HTMLImageElement): boolean {
  const id = getImageId(img);
  return seenImages.has(id);
}

/**
 * Mark image as seen
 */
function markAsSeen(img: HTMLImageElement): void {
  const id = getImageId(img);
  seenImages.add(id);
}

/**
 * Mark image as processed
 */
function markAsProcessed(img: HTMLImageElement): void {
  const id = getImageId(img);
  // Remove from pending uploads
  const timeout = pendingUploads.get(id);
  if (timeout) {
    clearTimeout(timeout);
    pendingUploads.delete(id);
  }
}

/**
 * Convert image blob to base64
 */
async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

/**
 * Upload image to PICS via service worker
 * Note: We need to send the image URL to service worker because of CORS restrictions
 * The service worker will fetch and upload the image
 */
async function uploadToPics(img: HTMLImageElement): Promise<void> {
  // Check if auto upload is enabled
  if (!autoUploadEnabled) {
    debugLog('Auto upload is disabled, skipping upload');
    return;
  }

  // Check if side panel is open (pause auto upload when panel is closed)
  if (!sidePanelOpen) {
    debugLog('Side panel is closed, skipping upload');
    return;
  }

  try {
    debugLog('Uploading image:', img.src);

    // Get filename from URL
    const url = new URL(img.src);
    const filename = url.pathname.split('/').pop() || `image_${Date.now()}.png`;

    // Get prompt from page context or use default
    const prompt = extractPromptFromPage() || 'Auto uploaded image';

    debugLog('Sending upload request to service worker:', {
      imageUrl: img.src,
      filename,
      prompt,
      width: img.naturalWidth,
      height: img.naturalHeight
    });

    // Send image URL to service worker for fetch and upload
    // Service worker can bypass CORS restrictions
    chrome.runtime.sendMessage(
      {
        action: 'pics-auto-upload',
        imageUrl: img.src,
        filename,
        mimeType: 'image/png', // Will be updated by service worker after fetch
        prompt,
        width: img.naturalWidth,
        height: img.naturalHeight,
      },
      (response) => {
        debugLog('Upload response:', response);
        if (chrome.runtime.lastError) {
          const errorMsg = chrome.runtime.lastError.message;
          // Check for extension context invalidation
          if (errorMsg.includes('Extension context invalidated')) {
            console.error('[Auto Upload] Extension was reloaded. Please refresh the page to continue auto-upload.');
          } else {
            console.error('[Auto Upload] Upload failed:', errorMsg);
          }
        } else if (response?.success) {
          console.log('[Auto Upload] Upload successful:', response.imageUrl);
          // Show notification to user
          showUploadNotification(img, response.imageUrl);

          // 通知侧边栏刷新图片列表
          chrome.runtime.sendMessage({
            action: 'pics-auto-upload-success',
            imageUrl: response.imageUrl,
            thumbUrl: response.thumbUrl,
          }, () => {
            if (chrome.runtime.lastError) {
              // 侧边栏可能未打开，忽略错误
              debugLog('Failed to notify side panel:', chrome.runtime.lastError.message);
            }
          });
        } else {
          console.error('[Auto Upload] Upload failed:', response?.error);
        }
      },
    );
  } catch (error) {
    // Check if this is an extension context error
    if (error instanceof Error && error.message.includes('Extension context invalidated')) {
      console.error('[Auto Upload] Extension was reloaded. Please refresh the page.');
    } else {
      console.error('[Auto Upload] Error uploading image:', error);
    }
    debugLog('Upload error details:', error);
  }
}

/**
 * Extract prompt from page context
 */
function extractPromptFromPage(): string | null {
  // Try to get prompt from common AI art generation platforms
  const promptTextarea = document.querySelector('textarea[placeholder*="prompt" i], textarea[placeholder*="describe" i]') as HTMLTextAreaElement;
  if (promptTextarea?.value) {
    return promptTextarea.value;
  }

  // Try to get from page title
  if (document.title && document.title.length > 5 && document.title.length < 200) {
    return document.title;
  }

  return null;
}

/**
 * Show a visual notification that an image was uploaded
 */
function showUploadNotification(img: HTMLImageElement, url: string): void {
  const notification = document.createElement('div');
  notification.style.cssText = `
    position: fixed;
    bottom: 20px;
    right: 20px;
    background: #52c41a;
    color: white;
    padding: 12px 20px;
    border-radius: 8px;
    box-shadow: 0 4px 12px rgba(0,0,0,0.15);
    z-index: 999999;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    font-size: 14px;
    display: flex;
    align-items: center;
    gap: 8px;
    animation: slideIn 0.3s ease-out;
    max-width: 400px;
  `;

  notification.innerHTML = `
    <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
      <path d="M8 0a8 8 0 100 16A8 8 0 008 0zm3.78 5.28a.75.75 0 00-1.06-1.06L6.75 8.19 5.28 6.72a.75.75 0 00-1.06 1.06l2 2a.75.75 0 001.06 0l4.5-4.5z"/>
    </svg>
    <span>Image uploaded to PICS (${img.naturalWidth}x${img.naturalHeight})</span>
  `;

  const style = document.createElement('style');
  style.textContent = `
    @keyframes slideIn {
      from { transform: translateX(100%); opacity: 0; }
      to { transform: translateX(0); opacity: 1; }
    }
  `;
  document.head.appendChild(style);

  document.body.appendChild(notification);

  setTimeout(() => {
    notification.style.animation = 'slideIn 0.3s ease-out reverse';
    setTimeout(() => {
      notification.remove();
      style.remove();
    }, 300);
  }, 3000);
}

/**
 * Schedule image upload with debouncing
 */
function scheduleUpload(img: HTMLImageElement): void {
  const id = getImageId(img);

  // Clear existing timeout if any
  const existingTimeout = pendingUploads.get(id);
  if (existingTimeout) {
    clearTimeout(existingTimeout);
    debugLog('Cleared existing timeout for:', id);
  }

  debugLog('Scheduling upload for:', id, 'in', DEBOUNCE_DELAY, 'ms');

  // Schedule new upload
  const timeout = setTimeout(async () => {
    debugLog('Executing upload for:', id);
    await uploadToPics(img);
    markAsProcessed(img);
    pendingUploads.delete(id);
  }, DEBOUNCE_DELAY);

  pendingUploads.set(id, timeout);
}

/**
 * Perform initial scan to mark all existing images
 * These images will NOT be uploaded
 */
function performInitialScan(): void {
  const images = document.querySelectorAll('img');
  let markedCount = 0;
  images.forEach((img) => {
    if (img.complete && img.src) {
      const id = getImageId(img);
      seenImages.add(id);
      markedCount++;
    }
  });

  initialScanComplete = true;
  console.log(`[Auto Upload] 📸 Tracking ${markedCount} existing images (won't upload)`);
  debugLog('Initial scan complete, tracking', seenImages.size, 'images');
}

/**
 * Check for NEW images (added after initial scan)
 */
function checkForNewImages(): void {
  if (!initialScanComplete) {
    debugLog('Initial scan not complete, skipping check');
    return;
  }

  const images = document.querySelectorAll('img');

  // 只在图片数量变化时输出日志
  const totalImages = images.length;
  if (totalImages !== (checkForNewImages as any)._lastTotalImages) {
    console.log(`[Auto Upload] 📊 Page images: ${totalImages} | Tracked: ${seenImages.size}`);
    (checkForNewImages as any)._lastTotalImages = totalImages;
  }
  debugLog('Checking for new images, total images:', totalImages, 'tracked:', seenImages.size);

  let newImagesFound = 0;
  let skippedImages = 0;
  let tooSmallImages = 0;
  let noSrcImages = 0;

  images.forEach((img) => {
    // Skip if image doesn't have src
    if (!img.src) {
      noSrcImages++;
      return;
    }

    const id = getImageId(img);

    // Check if this is a NEW image (not seen before)
    if (!seenImages.has(id)) {
      console.log(`[Auto Upload] ✨ Found NEW image: ${id.substring(0, 60)}... (${img.naturalWidth}x${img.naturalHeight})`);
      debugLog('Found NEW image:', id);

      // Mark as seen immediately to avoid duplicate detection
      seenImages.add(id);

      // Wait for image to be complete before checking size
      if (!img.complete) {
        debugLog('Image not yet complete, will check on load:', id);
        img.addEventListener('load', () => {
          debugLog('Image loaded:', id, 'size:', img.naturalWidth, 'x', img.naturalHeight);
          if (isLargeImage(img)) {
            console.log(`[Auto Upload] 📏 Image ready for upload: ${img.naturalWidth}x${img.naturalHeight}`);
            debugLog('Image is large enough after load:', img.naturalWidth, 'x', img.naturalHeight);
            scheduleUpload(img);
          } else {
            debugLog('Image too small after load:', img.naturalWidth, 'x', img.naturalHeight);
          }
        }, { once: true });
        skippedImages++;
        return;
      }

      // Check if image is large enough
      if (isLargeImage(img)) {
        console.log(`[Auto Upload] 📏 Image ready for upload: ${img.naturalWidth}x${img.naturalHeight}`);
        debugLog('Image is large enough:', img.naturalWidth, 'x', img.naturalHeight);
        newImagesFound++;
        scheduleUpload(img);
      } else {
        debugLog('Image too small, skipping:', img.naturalWidth, 'x', img.naturalHeight);
        tooSmallImages++;
      }
    }
  });

  if (newImagesFound > 0) {
    console.log(`%c[Auto Upload] 🎯 Found ${newImagesFound} new large image(s) to upload`, 'color: #1890ff; font-weight: bold;');
  }
  if (skippedImages > 0 || tooSmallImages > 0 || noSrcImages > 0) {
    debugLog('Scan summary - skipped:', skippedImages, 'tooSmall:', tooSmallImages, 'noSrc:', noSrcImages);
  }
}

/**
 * Start monitoring the page for new images
 */
function startMonitoring(): void {
  console.log('[Auto Upload] 🚀 Starting image monitoring...');

  // First, perform initial scan to mark all existing images
  performInitialScan();

  // Then, start periodic checks for NEW images
  setInterval(checkForNewImages, CHECK_INTERVAL);
  debugLog('Started periodic check interval:', CHECK_INTERVAL, 'ms');

  // Observe DOM changes for new images
  const observer = new MutationObserver((mutations) => {
    let hasNewNodes = false;

    mutations.forEach((mutation) => {
      mutation.addedNodes.forEach((node) => {
        if (node.nodeType === Node.ELEMENT_NODE) {
          const element = node as Element;
          if (element.tagName === 'IMG' || element.querySelectorAll('img').length > 0) {
            hasNewNodes = true;
            debugLog('DOM changed: new image nodes detected');
          }
        }
      });
    });

    if (hasNewNodes) {
      // Debounce DOM changes slightly
      setTimeout(() => {
        debugLog('Checking for new images after DOM change');
        checkForNewImages();
      }, 500);
    }
  });

  // Start observing the document
  if (document.body) {
    observer.observe(document.body, {
      childList: true,
      subtree: true,
    });
    debugLog('MutationObserver started');
  }

  console.log('[Auto Upload] Monitoring started for NEW images only');
}

/**
 * Initialize the auto-upload feature
 */
function init(): void {
  // Always log that script is loaded
  console.log('%c[Auto Upload] 🟢 Content script loaded', 'color: #52c41a; font-weight: bold;');

  // Load debug mode
  loadDebugMode();

  // Load initial auto upload enabled state, size filter config, and side panel state from chrome.storage
  // 使用 Promise 确保配置加载完成后再启动监控
  chrome.storage.local.get(['autoUploadEnabled', 'minImageWidth', 'minImageHeight', 'sidePanelOpen'], (result) => {
    if (chrome.runtime.lastError) {
      console.error('[Auto Upload] Failed to load config:', chrome.runtime.lastError);
    }

    if (result.autoUploadEnabled !== undefined) {
      autoUploadEnabled = result.autoUploadEnabled;
    }
    if (result.minImageWidth !== undefined) {
      minImageWidth = result.minImageWidth;
    }
    if (result.minImageHeight !== undefined) {
      minImageHeight = result.minImageHeight;
    }
    if (result.sidePanelOpen !== undefined) {
      sidePanelOpen = result.sidePanelOpen;
    }

    // 配置加载完成后启动监控
    console.log(`[Auto Upload] ⚙️ Config: ${autoUploadEnabled ? 'ON' : 'OFF'} | Min: ${minImageWidth}x${minImageHeight}`);
    startMonitoringAfterConfig();
  });

  // Listen for storage changes (side panel state changes)
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === 'local' && changes.sidePanelOpen) {
      sidePanelOpen = changes.sidePanelOpen.newValue;
      console.log('[Auto Upload] Side panel', sidePanelOpen ? 'opened' : 'closed', '- auto upload', sidePanelOpen ? 'resumed' : 'paused');
    }
  });

  // Listen for debug mode changes from extension popup
  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    debugLog('Received message:', request.action, request);
    if (request.action === 'set-auto-upload-debug') {
      debugMode = request.enabled;
      localStorage.setItem(DEBUG_STORAGE_KEY, String(debugMode));
      console.log('[Auto Upload] Debug mode:', debugMode ? 'ENABLED' : 'DISABLED');
      sendResponse({ success: true });
    } else if (request.action === 'set-auto-upload-enabled') {
      autoUploadEnabled = request.enabled;
      // Also save to storage for persistence across page loads
      chrome.storage.local.set({ autoUploadEnabled: request.enabled });
      console.log('[Auto Upload] Auto upload:', autoUploadEnabled ? 'ENABLED' : 'DISABLED');
      sendResponse({ success: true });
    } else if (request.action === 'set-auto-upload-config') {
      // Update size filter config
      if (request.minImageWidth !== undefined) {
        minImageWidth = request.minImageWidth;
        console.log('[Auto Upload] Min width updated:', minImageWidth);
      }
      if (request.minImageHeight !== undefined) {
        minImageHeight = request.minImageHeight;
        console.log('[Auto Upload] Min height updated:', minImageHeight);
      }
      sendResponse({ success: true });
    }
    return true;
  });
}

/**
 * Start monitoring after configuration is loaded
 */
function startMonitoringAfterConfig(): void {
  // Wait for page to be fully loaded
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startMonitoring);
  } else {
    startMonitoring();
  }
}

// Start the auto-upload feature
init();

export {};
