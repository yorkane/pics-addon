/**
 * PICS API Service
 * Handles communication with the PICS NocoDB image system
 */

import type {
  PicsAPIConfig,
  PicsImage,
  PicsImageResponse,
  PicsUploadMetadata,
  NocoImageItem,
  NocoImageResponse,
  PicsSearchParams,
  PicsSearchResponse,
} from '../types/pics';

// Message types for service worker communication
const PICS_MESSAGE_TYPES = {
  FETCH_IMAGE: 'pics-fetch-image',
  UPLOAD_IMAGE: 'pics-upload-image',
} as const;

// Default API URL (can be overridden by environment variables)
const DEFAULT_API_URL = import.meta.env.PICS_API_BASE_URL || 'https://noco.ai-t.wtvdev.com/api/c_s3_images:list';
const DEFAULT_API_KEY = import.meta.env.PICS_API_KEY || 'sk-token';

export class PicsAPI {
  private config: PicsAPIConfig;

  constructor(config: PicsAPIConfig) {
    this.config = config;
  }

  /**
   * Convert NocoDB item to PicsImage format
   */
  private convertNocoItemToPicsImage(item: NocoImageItem): PicsImage {
    // Construct full URLs with host and suffix
    // API returns relative paths like /image/86/b6/12/...webp
    // We need to prepend host and suffix to get full URL
    const defaultHost = 'https://s30.ai-r.wtvdev.com';
    const urlSuffix = this.config?.uploadUrlSuffix || import.meta.env.PICS_UPLOAD_URL_SUFFIX || 'noco';
    const urlSuffixWithPath = urlSuffix ? `/${urlSuffix}` : '';

    // Build full URL for large image: https://s30.ai-r.wtvdev.com/noco/image/86/b6/12/...webp
    const fullUrl = item.path.startsWith('http')
      ? item.path
      : `${defaultHost}${urlSuffixWithPath}${item.path}`;

    // Build full URL for thumbnail: https://s30.ai-r.wtvdev.com/noco/image/thumb/...webp
    const fullPreview = item.preview?.startsWith('http')
      ? item.preview
      : item.preview
        ? `${defaultHost}${urlSuffixWithPath}${item.preview}`
        : fullUrl;

    return {
      id: String(item.id),
      url: fullUrl,
      preview: fullPreview,
      prompt: item.title || item.filename,
      thumbnail: fullPreview,
      createdAt: new Date(item.createdAt).getTime(),
      updatedAt: new Date(item.updatedAt).getTime(),
      tags: item.tags || [],
      width: item.width || undefined,
      height: item.height || undefined,
      filename: item.filename,
      size: item.size,
      mimetype: item.mimetype,
      // Store original meta in settings
      settings: {
        catalog: item.catalog,
        meta: item.meta,
      },
    };
  }

  /**
   * Fetch images from PICS API with pagination
   * Note: This method is deprecated, use searchImages instead
   */
  async getImages(
    page: number = 1,
    pageSize: number = 20,
  ): Promise<PicsImageResponse> {
    // Redirect to searchImages for consistent behavior
    return this.searchImages({ page, pageSize });
  }

  /**
   * Search images with filters and pagination
   * Searches only the title field with partial matching, sorted by id descending
   */
  async searchImages(params: PicsSearchParams = {}): Promise<PicsSearchResponse> {
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };

      const apiKey = this.config.apiKey || DEFAULT_API_KEY;
      headers['Authorization'] = `Bearer ${apiKey}`;

      const apiUrl = this.config.baseUrl || DEFAULT_API_URL;

      // Build query parameters
      const queryParams = new URLSearchParams();
      queryParams.append('page', String(params.page ?? 1));
      queryParams.append('pageSize', String(params.pageSize ?? 20));

      // Build filter object for NocoBase API
      // Only search title field with $includes operator
      // Note: URLSearchParams will auto-encode, so don't use encodeURIComponent
      const searchCatalog = params.catalog || this.config.searchCatalog || import.meta.env.PICS_SEARCH_CATALOG || 'comfyui';
      let filterObj: Record<string, any> = {
        $and: [
          {catalog: {"$eq": searchCatalog}},
        ],
      };
      if (params.title) {
        filterObj["$and"].push({title: { $includes: params.title }});
      }
      queryParams.append('filter', JSON.stringify(filterObj));

      // Add sorting - use sort[] format for NocoBase API
      // Default sort by id descending (not createdAt)
      const sortValue = params.sort || '-id';
      queryParams.append('sort[]', sortValue);

      const url = `${apiUrl}?${queryParams.toString()}`;
      const response = await fetch(url, { headers });

      if (!response.ok) {
        throw new Error(`PICS API error: ${response.status} ${response.statusText}`);
      }

      const nocoResponse: NocoImageResponse = await response.json();

      // Convert NocoBase response to our internal format
      const images: PicsImage[] = nocoResponse.data.map((item) => this.convertNocoItemToPicsImage(item));

      return {
        images,
        total: nocoResponse.meta.count,
        page: nocoResponse.meta.page,
        pageSize: nocoResponse.meta.pageSize,
        totalPage: nocoResponse.meta.totalPage,
        hasMore: nocoResponse.meta.page < nocoResponse.meta.totalPage,
      };
    } catch (error) {
      console.error('[PICS API] Failed to search images:', error);
      return {
        images: [],
        total: 0,
        page: params.page ?? 1,
        pageSize: params.pageSize ?? 20,
        totalPage: 0,
        hasMore: false,
      };
    }
  }

  /**
   * Get a single image by ID
   */
  async getImage(id: string): Promise<PicsImage | null> {
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };

      const apiKey = this.config.apiKey || DEFAULT_API_KEY;
      headers['Authorization'] = `Bearer ${apiKey}`;

      // NocoDB uses a different endpoint for single item
      const apiUrl = this.config.baseUrl || DEFAULT_API_URL;
      // Extract the base API URL
      const baseUrl = apiUrl.split(':list')[0];
      const url = `${baseUrl}/${id}`;

      const response = await fetch(url, { headers });

      if (!response.ok) {
        throw new Error(`PICS API error: ${response.status} ${response.statusText}`);
      }

      const item: NocoImageItem = await response.json();
      return this.convertNocoItemToPicsImage(item);
    } catch (error) {
      console.error('[PICS API] Failed to fetch image:', error);
      return null;
    }
  }

  /**
   * Update an image by ID
   * POST https://noco.ai-t.wtvdev.com/api/c_s3_images:update
   * Query: filterByTk=<id>
   * Body: { title?: string, tags?: string[], meta?: Record<string, any> }
   */
  async updateImage(
    id: string,
    data: {
      title?: string;
      tags?: string[];
      catalog?: string;
      meta?: Record<string, any>;
    },
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };

      const apiKey = this.config.apiKey || DEFAULT_API_KEY;
      headers['Authorization'] = `Bearer ${apiKey}`;

      const apiUrl = this.config.baseUrl || DEFAULT_API_URL;
      const baseUrl = apiUrl.split(':list')[0];
      const url = `${baseUrl}:update?filterByTk=${encodeURIComponent(id)}`;

      const response = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          id: parseInt(id, 10),
          ...data,
        }),
      });

      if (!response.ok) {
        const errorText = await response.text().catch(() => 'Unknown error');
        throw new Error(`Update failed: ${response.status} ${response.statusText} - ${errorText}`);
      }

      console.log('[PICS API] Image updated successfully:', id);
      return { success: true };
    } catch (error) {
      console.error('[PICS API] Failed to update image:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown update error',
      };
    }
  }

  /**
   * Soft delete an image by moving it to trash catalog
   * POST https://noco.ai-t.wtvdev.com/api/c_s3_images:update
   * Query: filterByTk=<id>
   * Body: { catalog: 'trash' }
   */
  async deleteImage(id: string): Promise<{ success: boolean; error?: string }> {
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };

      const apiKey = this.config.apiKey || DEFAULT_API_KEY;
      headers['Authorization'] = `Bearer ${apiKey}`;

      const apiUrl = this.config.baseUrl || DEFAULT_API_URL;
      const baseUrl = apiUrl.split(':list')[0];
      const url = `${baseUrl}:update?filterByTk=${encodeURIComponent(id)}`;

      const response = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          id: parseInt(id, 10),
          catalog: 'trash',
        }),
      });

      if (!response.ok) {
        const errorText = await response.text().catch(() => 'Unknown error');
        throw new Error(`Delete failed: ${response.status} ${response.statusText} - ${errorText}`);
      }

      console.log('[PICS API] Image moved to trash successfully:', id);
      return { success: true };
    } catch (error) {
      console.error('[PICS API] Failed to move image to trash:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown delete error',
      };
    }
  }

  /**
   * Upload an image to PICS
   * Uses the S3 webhook upload endpoint
   *
   * Example curl:
   * curl -X POST -F "files=@d:\1.jpg" https://s30.ai-r.wtvdev.com/webhook/noco-s30file -H "x-notrans: 0"
   *
   * Response:
   * {
   *   "url": "/image/86/b6/12/990b61eee4f9d722025a7f8447.webp",
   *   "thumb": "/image/thumb/86b612990b61eee4f9d722025a7f8447.webp",
   *   "host": "https://s30.ai-r.wtvdev.com"
   * }
   */
  async uploadImage(
    blob: Blob,
    metadata: PicsUploadMetadata,
  ): Promise<{ success: boolean; imageUrl?: string; thumbUrl?: string; error?: string }> {
    console.log('[PICS API] uploadImage called:', {
      blobSize: blob.size,
      blobType: blob.type,
      metadata,
    });

    // Convert blob to File object
    const filename = metadata.filename || `image_${Date.now()}.${this.getFileExtension(blob.type)}`;
    const file = new File([blob], filename, { type: blob.type });

    console.log('[PICS API] File created:', {
      name: file.name,
      size: file.size,
      type: file.type,
    });

    // Create FormData for multipart upload
    const formData = new FormData();
    formData.append('files', file);

    console.log('[PICS API] FormData created, starting upload...');

    // Upload to S3 webhook endpoint
    const uploadUrl = 'https://s30.ai-r.wtvdev.com/webhook/noco-s30file';
    console.log('[PICS API] Upload URL:', uploadUrl);

    // Get catalog from config or use default
    const catalog = metadata.catalog || this.config.uploadCatalog || import.meta.env.PICS_UPLOAD_CATALOG || 'upload';
    const uploaderName = this.config.uploaderName || 'anonymous';
    const urlSuffix = this.config.uploadUrlSuffix || import.meta.env.PICS_UPLOAD_URL_SUFFIX || 'noco';

    try {
      const response = await fetch(uploadUrl, {
        method: 'POST',
        headers: {
          'x-notrans': '0',
          'catalog': catalog,
          'uploader': uploaderName,
        },
        body: formData,
      });

      console.log('[PICS API] Response received:', {
        status: response.status,
        statusText: response.statusText,
        ok: response.ok,
      });

      if (!response.ok) {
        const errorText = await response.text().catch(() => 'Unknown error');
        console.error('[PICS API] Response error body:', errorText);
        throw new Error(`Upload failed: ${response.status} ${response.statusText} - ${errorText}`);
      }

      const result = await response.json();
      console.log('[PICS API] Response body:', result);

      // Construct full URLs with suffix
      const host = result.host || 'https://s30.ai-r.wtvdev.com';
      const urlSuffixWithPath = urlSuffix ? `/${urlSuffix}` : '';

      const imageUrl = result.url ? `${host}${urlSuffixWithPath}${result.url}` : undefined;
      const thumbUrl = result.thumb ? `${host}${urlSuffixWithPath}${result.thumb}` : undefined;

      console.log('[PICS API] Upload successful:', { imageUrl, thumbUrl });

      return {
        success: true,
        imageUrl,
        thumbUrl,
      };
    } catch (error) {
      console.error('[PICS API] Upload failed:', error);

      // Check if it's a CORS error
      if (error instanceof TypeError && error.message.includes('fetch')) {
        return {
          success: false,
          error: 'CORS error - please check server CORS configuration',
        };
      }

      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown upload error',
      };
    }
  }

  /**
   * Get file extension from MIME type
   */
  private getFileExtension(mimeType: string): string {
    const mimeToExt: Record<string, string> = {
      'image/jpeg': 'jpg',
      'image/jpg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
      'image/gif': 'gif',
      'image/svg+xml': 'svg',
    };
    return mimeToExt[mimeType] || 'png';
  }

  /**
   * Fetch a remote image as ArrayBuffer (via service worker for CORS bypass)
   */
  async fetchImageAsArrayBuffer(url: string): Promise<ArrayBuffer> {
    // Try direct fetch first
    try {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`Failed to fetch image: ${response.status}`);
      }
      return await response.arrayBuffer();
    } catch (error) {
      console.error('[PICS API] Direct fetch failed, trying service worker:', error);
    }

    // Fall back to service worker for CORS bypass
    return new Promise((resolve, reject) => {
      chrome.runtime.sendMessage(
        { action: PICS_MESSAGE_TYPES.FETCH_IMAGE, url },
        (response) => {
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
            return;
          }
          if (response?.error) {
            reject(new Error(response.error));
          } else if (response?.data) {
            // Convert base64 back to ArrayBuffer
            const binaryString = atob(response.data);
            const bytes = new Uint8Array(binaryString.length);
            for (let i = 0; i < binaryString.length; i++) {
              bytes[i] = binaryString.charCodeAt(i);
            }
            resolve(bytes.buffer);
          } else {
            reject(new Error('Invalid response from service worker'));
          }
        },
      );
    });
  }

  /**
   * Convert ArrayBuffer to Blob
   */
  arrayBufferToBlob(buffer: ArrayBuffer, mimeType: string = 'image/png'): Blob {
    return new Blob([buffer], { type: mimeType });
  }

  /**
   * Convert Blob to File object
   */
  blobToFile(blob: Blob, filename: string = 'image.png'): File {
    return new File([blob], filename, { type: blob.type });
  }
}

// Default API instance (can be configured)
let defaultPicsAPI: PicsAPI | null = null;

export const initPicsAPI = (config: PicsAPIConfig) => {
  defaultPicsAPI = new PicsAPI(config);
};

export const getPicsAPI = (): PicsAPI => {
  if (!defaultPicsAPI) {
    // Initialize with default NocoDB config
    defaultPicsAPI = new PicsAPI({
      baseUrl: DEFAULT_API_URL,
      apiKey: DEFAULT_API_KEY,
    });
  }
  return defaultPicsAPI;
};
