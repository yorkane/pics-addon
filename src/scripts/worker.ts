/// <reference types="chrome" />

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

// Helper to handle S3 upload
async function uploadToS3(blob: Blob, filename: string, mimeType: string) {
  const uploadUrl = 'https://s30.ai-r.wtvdev.com/webhook/noco-s30file';
  const catalog = __PICS_UPLOAD_CATALOG__ || 'upload';
  const uploader = __PICS_UPLOADER_NAME__ || 'auto-upload';

  const formData = new FormData();
  const file = new File([blob], filename, { type: mimeType });
  formData.append('files', file);

  const response = await fetch(uploadUrl, {
    method: 'POST',
    headers: {
      'x-notrans': '0',
      'catalog': catalog,
      'uploader': uploader,
    },
    body: formData,
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => 'Unknown error');
    throw new Error(`Upload failed: ${response.status} ${response.statusText} - ${errorText}`);
  }

  const responseText = await response.text();
  if (!responseText || responseText.trim() === '') {
    throw new Error('Upload returned empty response');
  }

  try {
    return JSON.parse(responseText);
  } catch (e) {
    throw new Error(`Invalid JSON response: ${responseText.substring(0, 200)}`);
  }
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  // Handle PICS auto upload request (from content script)
  if (request.action === workerMessageTypes.PICS_AUTO_UPLOAD) {
    const payload = request as WorkerRequestPicsAutoUpload;
    
    // Fetch the image from URL (service worker can bypass CORS)
    fetch(payload.imageUrl)
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(`Failed to fetch image: ${response.status} ${response.statusText}`);
        }
        const blob = await response.blob();
        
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

        return uploadToS3(blob, filename, blob.type || payload.mimeType);
      })
      .then((result) => {
        console.log('[ServiceWorker] Auto upload success');
        const host = result.host || 'https://s30.ai-r.wtvdev.com';
        sendResponse({
          success: true,
          imageUrl: result.url ? `${host}${result.url}` : undefined,
          thumbUrl: result.thumb ? `${host}${result.thumb}` : undefined,
          raw: result,
        });
      })
      .catch((error) => {
        console.error('[ServiceWorker] Auto upload failed:', error);
        sendResponse({ success: false, error: error.message });
      });

    return true; // Async response
  }

  // Handle PICS upload image request (for CORS bypass)
  if (request.action === workerMessageTypes.PICS_UPLOAD_IMAGE) {
    const payload = request as WorkerRequestPicsUploadImage;

    // Convert base64 to Blob
    fetch(payload.fileData)
      .then((res) => res.blob())
      .then((blob) => uploadToS3(blob, payload.filename, payload.mimeType))
      .then((result) => {
        console.log('[ServiceWorker] Manual upload success');
        const host = result.host || 'https://s30.ai-r.wtvdev.com';
        sendResponse({
          success: true,
          imageUrl: result.url ? `${host}${result.url}` : undefined,
          thumbUrl: result.thumb ? `${host}${result.thumb}` : undefined,
          raw: result,
        });
      })
      .catch((error) => {
        console.error('[ServiceWorker] Manual upload failed:', error);
        sendResponse({ success: false, error: error.message });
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
            console.error('[ServiceWorker] Failed to capture screenshot:', chrome.runtime.lastError);
            sendResponse(null);
          } else {
            sendResponse(dataUrl);
          }
        },
      );
      return true;
    } else {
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
        const binaryString = Array.from(new Uint8Array(buffer))
          .map((byte) => String.fromCharCode(byte))
          .join('');
        sendResponse({ data: btoa(binaryString) });
      })
      .catch((error) => {
        console.error('[ServiceWorker] Failed to fetch PICS image:', error);
        sendResponse({ error: error.message });
      });
    return true;
  }

  // Handle PICS apply to Davinci request
  if (request.action === workerMessageTypes.PICS_APPLY) {
    if (sender.tab && sender.tab.id !== undefined) {
      chrome.tabs.sendMessage(sender.tab.id, request, (response) => {
        if (chrome.runtime.lastError) {
          sendResponse({ success: false, error: chrome.runtime.lastError.message });
        } else {
          sendResponse(response);
        }
      });
      return true;
    } else {
      sendResponse({ success: false, error: 'No active tab' });
      return true;
    }
  }
});

// Reload all tabs after extension is installed or updated (development only)
chrome.runtime.onInstalled.addListener(async (details) => {
  const isDevelopment = process.env.NODE_ENV === 'development';
  if (isDevelopment && (details.reason === 'install' || details.reason === 'update')) {
    try {
      const tabs = await chrome.tabs.query({});
      const restrictedProtocols = ['chrome:', 'chrome-extension:', 'about:', 'edge:', 'devtools:'];
      for (const tab of tabs) {
        if (tab.id && tab.url && !restrictedProtocols.some((p) => tab.url?.startsWith(p))) {
          chrome.tabs.reload(tab.id).catch(() => {});
        }
      }
    } catch (e) {
      // Ignore errors
    }
  }
});
