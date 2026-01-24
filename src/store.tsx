import * as Z from 'zustand';

// PICS imports
import type {
  PicsImage,
  PicsQueueTask,
  PicsAPIConfig,
  PicsSearchParams,
  DetectedImage,
} from './types/pics';
import { getPicsAPI, initPicsAPI } from './utils/picsApi';

const { create } = Z;

// PICS Storage keys
const PICS_CONFIG_KEY = 'wwauto-pics-config';
const PICS_IMAGES_KEY = 'wwauto-pics-images';
const PICS_QUEUE_KEY = 'wwauto-pics-queue';
const PICS_FAVORITES_KEY = 'wwauto-pics-favorites';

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
  currentPage: number;
  currentCatalog: string;
  detectedImages: DetectedImage[];

  // Logs
  uploadLogs: string[];

  // Favorites
  favorites: PicsImage[];

  // Actions
  initialize: () => Promise<void>;
  loadMoreImages: () => Promise<void>;
  refreshImages: () => Promise<void>;
  searchImages: (params: PicsSearchParams) => Promise<void>;
  setSearchQuery: (query: string) => void;
  goToPage: (page: number) => Promise<void>;
  uploadImage: (file: File, prompt: string, catalog?: string) => Promise<{ success: boolean; imageUrl?: string; thumbUrl?: string; error?: string }>;
  toggleFavorite: (image: PicsImage) => void;
  toggleFavorite: (image: PicsImage) => void;
  updateImage: (id: string, data: { title?: string; tags?: string[]; catalog?: string; meta?: Record<string, any> }) => Promise<{ success: boolean; error?: string }>;
  deleteImage: (id: string) => Promise<{ success: boolean; error?: string }>;
  deleteImage: (id: string) => Promise<{ success: boolean; error?: string }>;
  addLog: (message: string) => void;
  setCurrentCatalog: (catalog: string) => void;
  addDetectedImage: (image: DetectedImage) => void;
}>((set, get) => ({
  // Initial state
  config: null,
  images: [],
  detectedImages: [],
  isLoadingImages: false,
  page: 1,
  pageSize: 20,
  hasMore: true,
  isInitialized: false,
  searchQuery: '',
  totalPages: 0,
  totalImages: 0,
  currentPage: 1,
  currentCatalog: 'upload', // Default, will be updated by config or UI
  uploadLogs: [],
  favorites: [],

  addDetectedImage: (image: DetectedImage) => {
    const state = get();
    // Avoid duplicates based on URL
    if (state.detectedImages.some(img => img.url === image.url)) {
      return;
    }
    const newImages = [image, ...state.detectedImages].slice(0, 50);
    set({ detectedImages: newImages });
  },

  setCurrentCatalog: (catalog: string) => {
    set({ currentCatalog: catalog });
  },

  setConfig: async (config: PicsAPIConfig) => {
    try {
      localStorage.setItem(PICS_CONFIG_KEY, JSON.stringify(config));
      set({ config });
      // Re-initialize API with new config
      initPicsAPI(config);
      // Update current catalog if we are default
      // Actually MainTabs will handle switching.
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

      // Load favorites from localStorage
      const savedFavorites = localStorage.getItem(PICS_FAVORITES_KEY);
      if (savedFavorites) {
        set({ favorites: JSON.parse(savedFavorites) });
      }

      set({ isInitialized: true });
    } catch (error) {
      console.error('[PICS Store] Failed to initialize:', error);
      set({ isInitialized: true });
    }
  },

  addLog: (message: string) => {
      const state = get();
      const time = new Date().toLocaleTimeString();
      const log = `[${time}] ${message}`;
      const newLogs = [log, ...state.uploadLogs].slice(0, 20);
      set({ uploadLogs: newLogs });
  },

  loadMoreImages: async () => {
    const state = get();
    if (state.isLoadingImages || !state.hasMore) {
      return;
    }

    set({ isLoadingImages: true });

    try {
      const api = getPicsAPI();
      const response = await api.searchImages({
          page: state.page,
          pageSize: state.pageSize,
          title: state.searchQuery,
          catalog: state.currentCatalog
      });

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
        catalog: params.catalog || get().currentCatalog,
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

  uploadImage: async (file: File, prompt: string, catalog?: string) => {
    try {
      const api = getPicsAPI();
      const targetCatalog = catalog || get().currentCatalog;
      const result = await api.uploadImage(file, { prompt, catalog: targetCatalog });

      if (result.success && result.imageUrl) {
        get().addLog(`Success: ${file.name}`);
      } else {
        get().addLog(`Failed: ${file.name} - ${result.error || 'Unknown'}`);
      }

      return result;
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unknown upload error';
      console.error('[PICS Store] Failed to upload image:', error);
      get().addLog(`Error: ${file.name} - ${msg}`);
      return {
        success: false,
        error: msg,
      };
    }
  },

  toggleFavorite: (image: PicsImage) => {
    const state = get();
    const isFavorite = state.favorites.some((fav) => fav.id === image.id);
    let newFavorites: PicsImage[];

    if (isFavorite) {
      newFavorites = state.favorites.filter((fav) => fav.id !== image.id);
    } else {
      newFavorites = [image, ...state.favorites];
    }

    set({ favorites: newFavorites });

    try {
      localStorage.setItem(PICS_FAVORITES_KEY, JSON.stringify(newFavorites));
    } catch (error) {
      console.error('[PICS Store] Failed to save favorites:', error);
    }
  },

  updateImage: async (id: string, data: { title?: string; tags?: string[]; catalog?: string; meta?: Record<string, any> }) => {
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
                ...(data.catalog && { settings: { ...img.settings, catalog: data.catalog } }),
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
