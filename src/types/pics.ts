/**
 * PICS Module Types
 * Defines interfaces for PICS image system integration
 */

// PICS API raw response from NocoDB
export interface NocoImageItem {
  id: number;
  title: string;
  filename: string;
  extname: string;
  size: number;
  mimetype: string;
  path: string;
  url: string;
  preview: string;
  meta: Record<string, any>;
  createdAt: string;
  updatedAt: string;
  width?: number | null;
  height?: number | null;
  catalog?: string | null;
  tags?: string[];
}

export interface NocoImageMeta {
  count: number;
  page: number;
  pageSize: number;
  totalPage: number;
}

// Search and filter types
export interface PicsSearchParams {
  title?: string;
  page?: number;
  pageSize?: number;
  sort?: string;
  catalog?: string;
}

export interface PicsSearchResponse {
  images: PicsImage[];
  total: number;
  page: number;
  pageSize: number;
  totalPage: number;
  hasMore: boolean;
}

export interface NocoImageResponse {
  data: NocoImageItem[];
  meta: NocoImageMeta;
}

// Converted to our internal format
export interface PicsImage {
  id: string;
  url: string;
  prompt: string;
  thumbnail?: string;
  preview?: string;
  settings?: PicsSettings;
  createdAt: number;
  updatedAt?: number;
  tags?: string[];
  width?: number;
  height?: number;
  filename?: string;
  size?: number;
  mimetype?: string;
}

export interface PicsSettings {
  model?: string;
  steps?: number;
  cfgScale?: number;
  seed?: number;
  negativePrompt?: string;
  [key: string]: any;
}

export interface PicsImageResponse {
  images: PicsImage[];
  page: number;
  pageSize: number;
  total: number;
  hasMore: boolean;
}

export interface PicsUploadMetadata {
  prompt: string;
  settings?: PicsSettings;
  tags?: string[];
  filename?: string;
  catalog?: string;
}

export interface PicsAPIConfig {
  baseUrl: string;
  apiKey?: string;
  uploaderName?: string;
  uploadCatalog?: string;
  searchCatalog?: string;
  autoUploadEnabled?: boolean;
  imageMonitoringEnabled?: boolean;
  localPath?: string;
  localPathPrefix?: string;
  uploadUrlSuffix?: string;
  minImageWidth?: number;
  minImageHeight?: number;
  urlWhitelist?: string[];
  libCatalog?: string;
}

export interface DetectedImage {
  url: string;
  source: string; // page title or url
  width?: number;
  height?: number;
  lastDetected?: number;
  blob?: Blob; // Optional locally stored blob for upload
  base64?: string; // Base64 data for display/upload
}

export interface PicsQueueTask {
  id: string;
  imageId: string;
  image: PicsImage;
  status: 'pending' | 'running' | 'completed' | 'failed';
  error?: string;
  resultUrl?: string;
  createdAt: number;
  updatedAt: number;
}
