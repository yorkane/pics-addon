/// <reference types="chrome" />

// Simple UUID generator
function uuid() {
  return Math.random().toString(36).substring(2) + Date.now().toString(36);
}

const workerMessageTypes = {
  PICS_FETCH_IMAGE: 'pics-fetch-image',
  PICS_APPLY: 'pics-apply',
  PICS_UPLOAD_IMAGE: 'pics-upload-image',
  PICS_AUTO_UPLOAD: 'pics-auto-upload',
};

// PICS fetch image (for CORS bypass)
interface WorkerRequestPicsFetchImage {
  url: string;
}

// PICS apply to Davinci
interface WorkerRequestPicsApply {
  prompt: string;
  imageUrl: string;
  settings?: any;
}

// PICS upload image (for CORS bypass)
interface WorkerRequestPicsUploadImage {
  fileData: string; // base64
  filename: string;
  mimeType: string;
}

// PICS auto upload from content script
interface WorkerRequestPicsAutoUpload {
  imageUrl: string; // URL of the image to fetch and upload
  filename: string;
  mimeType: string;
  prompt: string;
  width: number;
  height: number;
}

// console-browserify won't work in worker, so we need to use globalThis.console
const console = globalThis.console;

chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch((error) => console.error(error));

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  // Debug: log all incoming messages
  console.log('[ServiceWorker] Received message:', {
    action: request.action,
    actionType: typeof request.action,
    hasImageUrl: !!request.imageUrl,
    hasFilename: !!request.filename,
  });

  // Handle PICS auto upload request (from content script)
  if (request.action === workerMessageTypes.PICS_AUTO_UPLOAD) {
    const payload = request as WorkerRequestPicsAutoUpload;
    console.log('%c[ServiceWorker] PICS auto upload request', 'color: #1890ff; font-weight: bold;', {
      imageUrl: payload.imageUrl,
      filename: payload.filename,
      mimeType: payload.mimeType,
      prompt: payload.prompt,
      width: payload.width,
      height: payload.height,
    });

    // Fetch the image from URL (service worker can bypass CORS)
    console.log('[ServiceWorker] Step 1: Fetching image from:', payload.imageUrl);

    fetch(payload.imageUrl)
      .then(async (response) => {
        console.log('[ServiceWorker] Step 1: Fetch response:', {
          status: response.status,
          statusText: response.statusText,
          ok: response.ok,
          headers: Object.fromEntries(response.headers.entries()),
        });

        if (!response.ok) {
          throw new Error(`Failed to fetch image: ${response.status} ${response.statusText}`);
        }

        const blob = await response.blob();
        console.log('[ServiceWorker] Step 2: Image fetched successfully, size:', blob.size, 'bytes, type:', blob.type);

        // Ensure filename has proper extension
        let filename = payload.filename;
        if (!filename.includes('.')) {
          const extMap: Record<string, string> = {
            'image/jpeg': '.jpg',
            'image/png': '.png',
            'image/webp': '.webp',
            'image/gif': '.gif',
          };
          const ext = extMap[blob.type] || '.jpg';
          filename = filename.replace(/[^a-zA-Z0-9_-]/g, '_') + ext;
        }

        const file = new File([blob], filename, { type: blob.type || payload.mimeType });

        console.log('[ServiceWorker] Step 3: File details:', {
          name: file.name,
          type: file.type,
          size: file.size,
        });

        // Upload to S3 webhook
        const uploadUrl = 'https://s30.ai-r.wtvdev.com/webhook/noco-s30file';
        console.log('[ServiceWorker] Step 4: Uploading to:', uploadUrl);

        // Get catalog from build-time constant
        const catalog = __PICS_UPLOAD_CATALOG__ || 'upload';
        const uploader = __PICS_UPLOADER_NAME__ || 'auto-upload';
        console.log('[ServiceWorker] Using catalog:', catalog, 'uploader:', uploader);

        // Use FormData instead of manual multipart construction
        // This is more reliable and matches the working manual upload
        const formData = new FormData();
        formData.append('files', file);

        return fetch(uploadUrl, {
          method: 'POST',
          headers: {
            'x-notrans': '0',
            'catalog': catalog,
            'uploader': uploader,
          },
          body: formData,
        });
      })
      .then(async (response) => {
        console.log('[ServiceWorker] Step 5: Upload response:', {
          status: response.status,
          statusText: response.statusText,
          ok: response.ok,
        });

        // Log response headers for debugging
        console.log('[ServiceWorker] Response headers:');
        response.headers.forEach((value, key) => {
          console.log(`  ${key}: ${value}`);
        });

        if (!response.ok) {
          const errorText = await response.text().catch(() => 'Unknown error');
          console.error('[ServiceWorker] Upload failed with status:', response.status, errorText);
          throw new Error(`Upload failed: ${response.status} ${response.statusText} - ${errorText}`);
        }

        // Clone response to log text before parsing JSON
        const responseText = await response.text();
        console.log('[ServiceWorker] Step 6: Response body length:', responseText.length);
        console.log('[ServiceWorker] Response body:', responseText);

        if (!responseText || responseText.trim() === '') {
          throw new Error('Upload returned empty response');
        }

        try {
          return JSON.parse(responseText);
        } catch (e) {
          throw new Error(`Invalid JSON response: ${responseText.substring(0, 200)}`);
        }
      })
      .then((result) => {
        console.log('%c[ServiceWorker] Step 7: Upload success!', 'color: #52c41a; font-weight: bold;', result);

        // Construct full URLs
        const host = result.host || 'https://s30.ai-r.wtvdev.com';
        const imageUrl = result.url ? `${host}${result.url}` : undefined;
        const thumbUrl = result.thumb ? `${host}${result.thumb}` : undefined;

        console.log('[ServiceWorker] Final URLs:', { imageUrl, thumbUrl });

        sendResponse({
          success: true,
          imageUrl,
          thumbUrl,
          raw: result,
        });
      })
      .catch((error) => {
        console.error('%c[ServiceWorker] Auto upload failed:', 'color: #ff4d4f; font-weight: bold;', error);
        sendResponse({
          success: false,
          error: error.message,
        });
      });

    return true; // Async response
  }

  // Handle PICS upload image request (for CORS bypass)
  if (request.action === workerMessageTypes.PICS_UPLOAD_IMAGE) {
    const payload = request as WorkerRequestPicsUploadImage;
    console.log('[ServiceWorker] PICS upload request:', {
      filename: payload.filename,
      mimeType: payload.mimeType,
      dataLength: payload.fileData.length,
    });

    // Convert base64 to Blob
    fetch(payload.fileData)
      .then((res) => res.blob())
      .then((blob) => {
        // Create FormData
        const formData = new FormData();
        const file = new File([blob], payload.filename, { type: payload.mimeType });
        formData.append('files', file);

        // Upload to S3 webhook
        const uploadUrl = 'https://s30.ai-r.wtvdev.com/webhook/noco-s30file';
        console.log('[ServiceWorker] Uploading to:', uploadUrl);

        // Get catalog from build-time constant
        const catalog = __PICS_UPLOAD_CATALOG__ || 'upload';

        return fetch(uploadUrl, {
          method: 'POST',
          headers: {
            'x-notrans': '0',
            'catalog': catalog,
          },
          body: formData,
        });
      })
      .then(async (response) => {
        console.log('[ServiceWorker] Upload response:', {
          status: response.status,
          statusText: response.statusText,
          ok: response.ok,
        });

        if (!response.ok) {
          const errorText = await response.text().catch(() => 'Unknown error');
          throw new Error(`Upload failed: ${response.status} ${response.statusText} - ${errorText}`);
        }

        return response.json();
      })
      .then(async (jsonResult) => {
        const result = jsonResult;
        console.log('[ServiceWorker] Upload success, result:', result);

        // Construct full URLs
        const host = result.host || 'https://s30.ai-r.wtvdev.com';
        const imageUrl = result.url ? `${host}${result.url}` : undefined;
        const thumbUrl = result.thumb ? `${host}${result.thumb}` : undefined;

        sendResponse({
          success: true,
          imageUrl,
          thumbUrl,
          raw: result,
        });
      })
      .catch((error) => {
        console.error('[ServiceWorker] Upload failed:', error);
        sendResponse({
          success: false,
          error: error.message,
        });
      });

    return true; // Async response
  }

  // Handle screenshot capture request
  if (request.action === 'captureScreenshot') {
    if (sender.tab && sender.tab.id !== undefined) {
      chrome.tabs.captureVisibleTab(
        sender.tab.windowId,
        { format: 'png' },
        (dataUrl) => {
          if (chrome.runtime.lastError) {
            console.error(
              '[ServiceWorker] Failed to capture screenshot:',
              chrome.runtime.lastError,
            );
            sendResponse(null);
          } else {
            sendResponse(dataUrl);
          }
        },
      );
      return true; // Keep the message channel open for async response
    } else {
      console.error('[ServiceWorker] No valid tab for screenshot capture');
      sendResponse(null);
      return true;
    }
  }

  // Handle PICS fetch image request (for CORS bypass)
  if (request.action === workerMessageTypes.PICS_FETCH_IMAGE) {
    const payload = request as WorkerRequestPicsFetchImage;
    fetch(payload.url)
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }
        const buffer = await response.arrayBuffer();
        // Convert ArrayBuffer to base64
        const binaryString = Array.from(new Uint8Array(buffer))
          .map((byte) => String.fromCharCode(byte))
          .join('');
        const base64 = btoa(binaryString);
        sendResponse({ data: base64 });
      })
      .catch((error) => {
        console.error('[ServiceWorker] Failed to fetch PICS image:', error);
        sendResponse({ error: error.message });
      });
    return true; // Async response
  }

  // Handle PICS apply to Davinci request
  if (request.action === workerMessageTypes.PICS_APPLY) {
    const payload = request as WorkerRequestPicsApply;
    // This would be handled by content script on Davinci page
    // For now, just forward to the active tab
    if (sender.tab && sender.tab.id !== undefined) {
      chrome.tabs.sendMessage(sender.tab.id, request, (response) => {
        if (chrome.runtime.lastError) {
          sendResponse({ success: false, error: chrome.runtime.lastError.message });
        } else {
          sendResponse(response);
        }
      });
      return true; // Async response
    } else {
      sendResponse({ success: false, error: 'No active tab' });
      return true;
    }
  }

  sendResponse({ error: 'Unknown message type' });
  return true;
});

// Reload all tabs after extension is installed or updated (development only)
// This ensures content scripts are properly injected during development
chrome.runtime.onInstalled.addListener(async (details) => {
  const isDevelopment = process.env.NODE_ENV === 'development';
  if (
    isDevelopment &&
    (details.reason === 'install' || details.reason === 'update')
  ) {
    try {
      const tabs = await chrome.tabs.query({});
      const restrictedProtocols = [
        'chrome:',
        'chrome-extension:',
        'about:',
        'edge:',
        'devtools:',
      ];

      for (const tab of tabs) {
        if (
          tab.id &&
          tab.url &&
          !restrictedProtocols.some((protocol) => tab.url?.startsWith(protocol))
        ) {
          try {
            await chrome.tabs.reload(tab.id);
            console.log('[ServiceWorker] Reloaded tab:', tab.id);
          } catch (error) {
            console.error(
              '[ServiceWorker] Failed to reload tab:',
              tab.id,
              error,
            );
          }
        }
      }
    } catch (error) {
      console.error(
        '[ServiceWorker] Error reloading tabs after extension update:',
        error,
      );
    }
  }
});
