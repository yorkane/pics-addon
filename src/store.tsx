import * as Z from 'zustand';

// PICS imports
import type {
  PicsImage,
  PicsQueueTask,
  PicsAPIConfig,
  PicsSearchParams,
} from './types/pics';
import { getPicsAPI, initPicsAPI } from './utils/picsApi';

const { create } = Z;

// PICS Storage keys
const PICS_CONFIG_KEY = 'wwauto-pics-config';
const PICS_IMAGES_KEY = 'wwauto-pics-images';
const PICS_QUEUE_KEY = 'wwauto-pics-queue';

/**
 * PICS Store
 * Manages PICS image gallery and batch processing queue
 */
export const usePicsStore = create<{
  // Configuration
  config: PicsAPIConfig | null;
  setConfig: (config: PicsAPIConfig) => Promise<void>;

  // Images
  images: PicsImage[];
  isLoadingImages: boolean;
  page: number;
  pageSize: number;
  hasMore: boolean;
  isInitialized: boolean;

  // Search and pagination
  searchQuery: string;
  totalPages: number;
  totalImages: number;
  currentPage: number;

  // Queue
  queue: PicsQueueTask[];
  isProcessingQueue: boolean;

  // Recent uploads (for File tab preview)
  recentUploads: PicsImage[];

  // Actions
  initialize: () => Promise<void>;
  loadMoreImages: () => Promise<void>;
  refreshImages: () => Promise<void>;
  searchImages: (params: PicsSearchParams) => Promise<void>;
  setSearchQuery: (query: string) => void;
  goToPage: (page: number) => Promise<void>;
  addToQueue: (image: PicsImage) => void;
  removeFromQueue: (taskId: string) => void;
  clearQueue: () => void;
  processQueue: () => Promise<void>;
  uploadImage: (file: File, prompt: string) => Promise<{ success: boolean; imageUrl?: string; thumbUrl?: string; error?: string }>;
  addRecentUpload: (image: PicsImage) => void;
  updateImage: (id: string, data: { title?: string; tags?: string[]; meta?: Record<string, any> }) => Promise<{ success: boolean; error?: string }>;
  deleteImage: (id: string) => Promise<{ success: boolean; error?: string }>;
}>((set, get) => ({
  // Initial state
  config: null,
  images: [],
  isLoadingImages: false,
  page: 1,
  pageSize: 20,
  hasMore: true,
  isInitialized: false,
  searchQuery: '',
  totalPages: 0,
  totalImages: 0,
  currentPage: 1,
  queue: [],
  isProcessingQueue: false,
  recentUploads: [],

  setConfig: async (config: PicsAPIConfig) => {
    try {
      localStorage.setItem(PICS_CONFIG_KEY, JSON.stringify(config));
      set({ config });
      // Re-initialize API with new config
      initPicsAPI(config);
    } catch (error) {
      console.error('[PICS Store] Failed to save config:', error);
    }
  },

  initialize: async () => {
    const state = get();
    if (state.isInitialized) {
      return;
    }

    try {
      // Load config from localStorage
      const savedConfig = localStorage.getItem(PICS_CONFIG_KEY);
      if (savedConfig) {
        const parsedConfig = JSON.parse(savedConfig) as PicsAPIConfig;
        set({ config: parsedConfig });
        // Initialize API with loaded config
        initPicsAPI(parsedConfig);
      }

      // Load queue from localStorage
      const savedQueue = localStorage.getItem(PICS_QUEUE_KEY);
      if (savedQueue) {
        set({ queue: JSON.parse(savedQueue) });
      }

      set({ isInitialized: true });
    } catch (error) {
      console.error('[PICS Store] Failed to initialize:', error);
      set({ isInitialized: true });
    }
  },

  loadMoreImages: async () => {
    const state = get();
    if (state.isLoadingImages || !state.hasMore) {
      return;
    }

    set({ isLoadingImages: true });

    try {
      const api = getPicsAPI();
      const response = await api.getImages(state.page, state.pageSize);

      set({
        images: [...state.images, ...response.images],
        page: state.page + 1,
        hasMore: response.hasMore,
        totalImages: response.total,
        totalPages: Math.ceil(response.total / state.pageSize),
        isLoadingImages: false,
      });
    } catch (error) {
      console.error('[PICS Store] Failed to load images:', error);
      set({ isLoadingImages: false });
    }
  },

  refreshImages: async () => {
    const state = get();
    set({ images: [], page: 1, hasMore: true, currentPage: 1 });

    // Use searchImages instead of loadMoreImages to apply catalog filter
    const searchParams: PicsSearchParams = {
      page: 1,
      pageSize: state.pageSize,
    };

    if (state.searchQuery) {
      searchParams.title = state.searchQuery;
    }

    await get().searchImages(searchParams);
  },

  searchImages: async (params: PicsSearchParams) => {
    set({ isLoadingImages: true });

    try {
      const api = getPicsAPI();
      const response = await api.searchImages({
        ...params,
        pageSize: params.pageSize ?? 20,
      });

      set({
        images: response.images,
        currentPage: response.page,
        totalPages: response.totalPage,
        totalImages: response.total,
        hasMore: response.hasMore,
        isLoadingImages: false,
      });
    } catch (error) {
      console.error('[PICS Store] Failed to search images:', error);
      set({ isLoadingImages: false });
    }
  },

  setSearchQuery: (query: string) => {
    set({ searchQuery: query });
  },

  goToPage: async (page: number) => {
    const state = get();
    const searchParams: PicsSearchParams = {
      page,
      pageSize: state.pageSize,
    };

    if (state.searchQuery) {
      searchParams.title = state.searchQuery;
    }

    await get().searchImages(searchParams);
  },

  addToQueue: (image: PicsImage) => {
    const state = get();
    const task: PicsQueueTask = {
      id: `task-${Date.now()}-${image.id}`,
      imageId: image.id,
      image,
      status: 'pending',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    const newQueue = [...state.queue, task];
    set({ queue: newQueue });

    // Persist to localStorage
    try {
      localStorage.setItem(PICS_QUEUE_KEY, JSON.stringify(newQueue));
    } catch (error) {
      console.error('[PICS Store] Failed to save queue:', error);
    }
  },

  removeFromQueue: (taskId: string) => {
    const state = get();
    const newQueue = state.queue.filter((task) => task.id !== taskId);
    set({ queue: newQueue });

    // Persist to localStorage
    try {
      localStorage.setItem(PICS_QUEUE_KEY, JSON.stringify(newQueue));
    } catch (error) {
      console.error('[PICS Store] Failed to save queue:', error);
    }
  },

  clearQueue: () => {
    set({ queue: [] });
    try {
      localStorage.removeItem(PICS_QUEUE_KEY);
    } catch (error) {
      console.error('[PICS Store] Failed to clear queue:', error);
    }
  },

  processQueue: async () => {
    const state = get();
    if (state.isProcessingQueue || state.queue.length === 0) {
      return;
    }

    set({ isProcessingQueue: true });

    // Process pending tasks one by one
    const pendingTasks = state.queue.filter((t) => t.status === 'pending');

    for (const task of pendingTasks) {
      // Update task status to running
      set({
        queue: state.queue.map((t) =>
          t.id === task.id ? { ...t, status: 'running' as const, updatedAt: Date.now() } : t,
        ),
      });

      try {
        // TODO: Implement actual processing logic
        // This will involve:
        // 1. Getting the current active tab
        // 2. Injecting the prompt into Davinci.ai
        // 3. Uploading the reference image
        // 4. Clicking generate
        // 5. Waiting for completion
        // 6. Saving the result back to PICS

        await new Promise((resolve) => setTimeout(resolve, 1000));

        // Update task status to completed
        set({
          queue: get().queue.map((t) =>
            t.id === task.id
              ? { ...t, status: 'completed' as const, updatedAt: Date.now() }
              : t,
          ),
        });
      } catch (error) {
        console.error('[PICS Store] Failed to process task:', task.id, error);
        set({
          queue: get().queue.map((t) =>
            t.id === task.id
              ? {
                  ...t,
                  status: 'failed' as const,
                  error: error instanceof Error ? error.message : 'Unknown error',
                  updatedAt: Date.now(),
                }
              : t,
          ),
        });
      }
    }

    set({ isProcessingQueue: false });

    // Persist updated queue
    try {
      localStorage.setItem(PICS_QUEUE_KEY, JSON.stringify(get().queue));
    } catch (error) {
      console.error('[PICS Store] Failed to save queue:', error);
    }
  },

  uploadImage: async (file: File, prompt: string) => {
    try {
      const api = getPicsAPI();
      const result = await api.uploadImage(file, { prompt });

      if (result.success && result.imageUrl) {
        // Create a new PicsImage entry for the uploaded image
        const newImage: PicsImage = {
          id: `upload-${Date.now()}`,
          url: result.imageUrl,
          thumbnail: result.thumbUrl || result.imageUrl,
          prompt,
          createdAt: Date.now(),
          filename: file.name,
          size: file.size,
          mimetype: file.type,
        };

        // Add to recent uploads
        get().addRecentUpload(newImage);
      }

      return result;
    } catch (error) {
      console.error('[PICS Store] Failed to upload image:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown upload error',
      };
    }
  },

  addRecentUpload: (image: PicsImage) => {
    const state = get();
    const newUploads = [image, ...state.recentUploads].slice(0, 10); // Keep only last 10
    set({ recentUploads: newUploads });
  },

  updateImage: async (id: string, data: { title?: string; tags?: string[]; meta?: Record<string, any> }) => {
    try {
      const api = getPicsAPI();
      const result = await api.updateImage(id, data);

      if (result.success) {
        // Update the image in the local state
        const state = get();
        const updatedImages = state.images.map((img) =>
          img.id === id
            ? {
                ...img,
                ...(data.title && { prompt: data.title }),
                ...(data.tags && { tags: data.tags }),
              }
            : img,
        );
        set({ images: updatedImages });
      }

      return result;
    } catch (error) {
      console.error('[PICS Store] Failed to update image:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown update error',
      };
    }
  },

  deleteImage: async (id: string) => {
    try {
      const api = getPicsAPI();
      const result = await api.deleteImage(id);

      if (result.success) {
        // Remove the image from the local state
        const state = get();
        const updatedImages = state.images.filter((img) => img.id !== id);
        set({
          images: updatedImages,
          totalImages: state.totalImages - 1,
        });
      }

      return result;
    } catch (error) {
      console.error('[PICS Store] Failed to delete image:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown delete error',
      };
    }
  },
}));
