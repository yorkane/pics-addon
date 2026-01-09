/**
 * Main Tab Interface - Compact Version
 * Search, Task, File tabs with settings button in top-right
 */

// Declare chrome global for non-extension environments
declare const chrome: {
  tabs?: any;
  storage?: {
    local?: {
      set: (data: any) => void;
    };
  };
  runtime?: {
    lastError?: { message: string };
  };
} | undefined;

import {
  SearchOutlined,
  UnorderedListOutlined,
  CloudUploadOutlined,
  SendOutlined,
  ReloadOutlined,
  ApiOutlined,
  FileOutlined,
  UploadOutlined,
  UserOutlined,
  FolderOutlined,
  MonitorOutlined,
  CopyOutlined,
  EditOutlined,
  DeleteOutlined,
} from '@ant-design/icons';
import type { PicsImage, PicsAPIConfig } from '../types/pics';
import { usePicsStore } from '../store';
import {
  Badge,
  Button,
  Card,
  Empty,
  Image,
  Input,
  message,
  Modal,
  Pagination,
  Space,
  Spin,
  Switch,
  Tabs,
  Tag,
  Tooltip,
  Typography,
  Upload,
} from 'antd';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './MainTabs.less';

const { Text } = Typography;

export function MainTabs() {
  const {
    images,
    isLoadingImages,
    hasMore,
    isInitialized,
    queue,
    isProcessingQueue,
    searchQuery,
    currentPage,
    totalPages,
    totalImages,
    initialize,
    loadMoreImages,
    refreshImages,
    searchImages,
    setSearchQuery,
    goToPage,
    addToQueue,
    removeFromQueue,
    clearQueue,
    processQueue,
    setConfig,
    config,
    uploadImage,
    recentUploads,
    updateImage,
    deleteImage,
  } = usePicsStore();

  // Helper to check if Chrome extension APIs are available
  const isExtensionEnvironment = () => {
    return !!(chrome?.tabs && chrome?.storage?.local && chrome?.runtime);
  };

  // Initialize config directly from localStorage (only once)
  const initialConfig = useMemo(() => {
    try {
      const savedConfig = localStorage.getItem('wwauto-pics-config');
      if (savedConfig) {
        return JSON.parse(savedConfig) as PicsAPIConfig;
      }
    } catch (error) {
      console.error('[MainTabs] Failed to load initial config:', error);
    }
    return null;
  }, []); // Empty deps - only run once

  const [selectedImage, setSelectedImage] = useState<PicsImage | null>(null);
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [editingImage, setEditingImage] = useState<PicsImage | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editTags, setEditTags] = useState<string[]>([]);
  const [editTagInput, setEditTagInput] = useState('');
  const [baseUrl, setBaseUrl] = useState(initialConfig?.baseUrl || 'http://localhost:3000/api');
  const [apiKey, setApiKey] = useState(initialConfig?.apiKey || '');
  const [uploaderName, setUploaderName] = useState(initialConfig?.uploaderName || '');
  const [uploadCatalog, setUploadCatalog] = useState(initialConfig?.uploadCatalog || 'upload');
  const [autoUploadEnabled, setAutoUploadEnabled] = useState(initialConfig?.autoUploadEnabled ?? true);
  const [imageMonitoringEnabled, setImageMonitoringEnabled] = useState(initialConfig?.imageMonitoringEnabled ?? true);
  const [localPathPrefix, setLocalPathPrefix] = useState(initialConfig?.localPathPrefix || 'o:\\');
  const [uploadUrlSuffix, setUploadUrlSuffix] = useState(initialConfig?.uploadUrlSuffix || 'noco');
  const [minImageWidth, setMinImageWidth] = useState(initialConfig?.minImageWidth ?? 1024);
  const [minImageHeight, setMinImageHeight] = useState(initialConfig?.minImageHeight ?? 1024);
  const [uploadFileList, setUploadFileList] = useState<any[]>([]);
  const [uploadPrompt, setUploadPrompt] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  // Track if initial sync has been done to prevent overwriting user input during initialization
  const initialSyncRef = useRef(true);
  const initializeRef = useRef(false);

  // Initialize store on mount (only once)
  useEffect(() => {
    if (!initializeRef.current) {
      initializeRef.current = true;
      initialize();
    }
  }, []);

  // Sync local config state when store config changes externally (only after initial mount)
  useEffect(() => {
    if (config && !initialSyncRef.current) {
      // Only sync after initial mount (skip first update to avoid overwriting user input)
      console.log('[MainTabs] Syncing config from external source:', config);
      setBaseUrl(config.baseUrl || 'http://localhost:3000/api');
      setApiKey(config.apiKey || '');
      setUploaderName(config.uploaderName || '');
      setUploadCatalog(config.uploadCatalog || 'upload');
      setAutoUploadEnabled(config.autoUploadEnabled ?? true);
      setImageMonitoringEnabled(config.imageMonitoringEnabled ?? true);
      setLocalPathPrefix(config.localPathPrefix || 'o:\\');
      setUploadUrlSuffix(config.uploadUrlSuffix || 'noco');
      setMinImageWidth(config.minImageWidth ?? 1024);
      setMinImageHeight(config.minImageHeight ?? 1024);
    }
    // Mark initial sync as complete after first config load
    if (config && initialSyncRef.current) {
      console.log('[MainTabs] Initial config loaded, skipping sync to preserve user input');
      initialSyncRef.current = false;
    }
  }, [config]);

  // Track side panel visibility and sync to chrome.storage
  useEffect(() => {
    // Check if chrome.storage is available (extension environment)
    if (!chrome?.storage?.local) {
      console.warn('[MainTabs] chrome.storage.local not available, skipping storage sync');
      return;
    }

    // Initial sync - side panel is visible when this component loads
    chrome.storage.local.set({ sidePanelOpen: true });

    // Handle visibility change (when side panel is opened/closed)
    const handleVisibilityChange = () => {
      const isOpen = document.visibilityState === 'visible';
      chrome.storage.local.set({ sidePanelOpen: isOpen });
      console.log('[MainTabs] Side panel', isOpen ? 'opened' : 'closed');
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  // Listen for auto upload success events and refresh image list
  useEffect(() => {
    // Check if chrome.runtime is available (extension environment)
    if (!chrome?.runtime?.onMessage) {
      return;
    }

    const handleMessage = (request: any) => {
      if (request.action === 'pics-auto-upload-success' && request.imageUrl) {
        console.log('[MainTabs] Auto upload successful, scheduling refresh in 5 seconds...');
        // 5 秒后刷新图片列表
        const timer = setTimeout(() => {
          console.log('[MainTabs] Refreshing image list after auto upload');
          refreshImages();
        }, 5000);

        // Cleanup timer if component unmounts
        return () => clearTimeout(timer);
      }
    };

    chrome.runtime.onMessage.addListener(handleMessage);

    return () => {
      chrome.runtime.onMessage.removeListener(handleMessage);
    };
  }, [refreshImages]);

  // Initial load
  useEffect(() => {
    if (isInitialized && images.length === 0 && !isLoadingImages) {
      searchImages({ page: 1, pageSize: 20 });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isInitialized]);

  // Execute search
  const handleSearch = () => {
    const input = document.getElementById('search-input') as HTMLInputElement;
    const query = input?.value.trim() || '';
    setSearchQuery(query);
    if (query) {
      searchImages({ title: query, page: 1, pageSize: 20 });
    } else {
      searchImages({ page: 1, pageSize: 20 });
    }
  };

  // Clear search
  const handleClearSearch = () => {
    const input = document.getElementById('search-input') as HTMLInputElement;
    if (input) input.value = '';
    setSearchQuery('');
    searchImages({ page: 1, pageSize: 20 });
  };

  const handlePageChange = useCallback((page: number) => {
    goToPage(page);
  }, [goToPage]);

  // Handle drag and drop upload from Search tab
  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    // Only clear drag state if we're actually leaving the container
    if (e.currentTarget === e.target) {
      setIsDragging(false);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    const files = Array.from(e.dataTransfer.files);
    const imageFiles = files.filter(file => file.type.startsWith('image/'));

    if (imageFiles.length === 0) {
      message.warning('Please drop an image file');
      return;
    }

    // Upload the first image file immediately
    const file = imageFiles[0];
    await uploadDroppedFile(file);
  };

  const uploadDroppedFile = async (file: File) => {
    setIsUploading(true);
    setUploadProgress(0);

    // Simulate progress
    const progressInterval = setInterval(() => {
      setUploadProgress((prev) => (prev < 90 ? prev + 10 : prev));
    }, 200);

    try {
      console.log('[PICS Drag & Drop Upload] Starting:', {
        fileName: file.name,
        fileSize: file.size,
        mimeType: file.type,
      });

      // Call PicsAPI uploadImage with filename as prompt
      const result = await uploadImage(file, file.name);

      clearInterval(progressInterval);
      setUploadProgress(100);

      console.log('[PICS Drag & Drop Upload] Result:', result);

      if (result.success) {
        message.success(`"${file.name}" uploaded successfully!`);
        refreshImages();
      } else {
        message.error(`Upload failed: ${result.error || 'Unknown error'}`);
      }
    } catch (error) {
      clearInterval(progressInterval);
      console.error('[PICS Drag & Drop Upload] Error:', error);
      message.error(`Upload failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally {
      setIsUploading(false);
      setTimeout(() => setUploadProgress(0), 1000);
    }
  };

  const handleApply = async (image: PicsImage) => {
    try {
      if (!isExtensionEnvironment()) {
        message.error('This feature is only available in browser extension mode');
        return;
      }

      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab.id) {
        message.error('No active tab found');
        return;
      }

      chrome.tabs.sendMessage(
        tab.id,
        {
          action: 'pics-apply',
          data: {
            prompt: image.prompt,
            imageUrl: image.url,
            settings: image.settings,
          },
        },
        (response) => {
          if (chrome.runtime.lastError) {
            message.error(`Failed: ${chrome.runtime.lastError.message}`);
          } else if (response?.success) {
            message.success('Applied successfully');
          } else {
            message.error(response?.error || 'Failed to apply');
          }
        },
      );
    } catch (error) {
      message.error(`Failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  };

  const handlePromptOnly = async (image: PicsImage) => {
    try {
      if (!isExtensionEnvironment()) {
        message.error('This feature is only available in browser extension mode');
        return;
      }

      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab.id) {
        message.error('No active tab found');
        return;
      }

      chrome.tabs.sendMessage(
        tab.id,
        {
          action: 'pics-apply-prompt-only',
          data: {
            prompt: image.prompt,
          },
        },
        (response) => {
          if (chrome.runtime.lastError) {
            message.error(`Failed: ${chrome.runtime.lastError.message}`);
          } else if (response?.success) {
            message.success('Prompt applied');
          }
        },
      );
    } catch (error) {
      message.error(`Failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  };

  const handleUpload = async (image: PicsImage) => {
    try {
      if (!isExtensionEnvironment()) {
        message.error('This feature is only available in browser extension mode');
        return;
      }

      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab.id) {
        message.error('No active tab found');
        return;
      }

      chrome.tabs.sendMessage(
        tab.id,
        {
          action: 'pics-upload-image-only',
          data: {
            imageUrl: image.url,
          },
        },
        (response) => {
          if (chrome.runtime.lastError) {
            message.error(`Failed: ${chrome.runtime.lastError.message}`);
          } else if (response?.success) {
            message.success('Image uploaded');
          }
        },
      );
    } catch (error) {
      message.error(`Failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  };

  const handleCopyPath = async (image: PicsImage) => {
    try {
      await navigator.clipboard.writeText(image.url);
      message.success('Image path copied to clipboard');
    } catch (error) {
      message.error('Failed to copy path');
    }
  };

  const handleEditImage = (image: PicsImage) => {
    setEditingImage(image);
    setEditTitle(image.prompt);
    setEditTags(image.tags || []);
    setEditTagInput('');
    setEditModalVisible(true);
  };

  const handleDeleteImage = (image: PicsImage) => {
    Modal.confirm({
      title: 'Move to Trash',
      content: `Are you sure you want to move "${image.prompt}" to trash?`,
      okText: 'Move to Trash',
      okType: 'danger',
      cancelText: 'Cancel',
      onOk: async () => {
        const result = await deleteImage(image.id);
        if (result.success) {
          message.success('Image moved to trash successfully');
          refreshImages();
        } else {
          message.error(`Failed to move image to trash: ${result.error}`);
        }
      },
    });
  };

  const handleSaveEdit = async () => {
    if (!editingImage) return;

    const result = await updateImage(editingImage.id, {
      title: editTitle,
      tags: editTags,
    });

    if (result.success) {
      message.success('Image updated successfully');
      setEditModalVisible(false);
      setEditingImage(null);
    } else {
      message.error(`Failed to update image: ${result.error}`);
    }
  };

  const handleAddTag = () => {
    if (editTagInput.trim() && !editTags.includes(editTagInput.trim())) {
      setEditTags([...editTags, editTagInput.trim()]);
      setEditTagInput('');
    }
  };

  const handleRemoveTag = (tagToRemove: string) => {
    setEditTags(editTags.filter((tag) => tag !== tagToRemove));
  };

  const handleToggleAutoUpload = async (enabled: boolean) => {
    setAutoUploadEnabled(enabled);

    // Notify all tabs to update auto upload state
    if (isExtensionEnvironment()) {
      try {
        const tabs = await chrome.tabs.query({});
        tabs.forEach((tab) => {
          if (tab.id) {
            chrome.tabs.sendMessage(tab.id, {
              action: 'set-auto-upload-enabled',
              enabled,
            }).catch(() => {
              // Tab might not have content script, ignore error
            });
          }
        });
        console.log('[MainTabs] Auto upload', enabled ? 'enabled' : 'disabled', 'for all tabs');
      } catch (error) {
        console.error('Failed to notify tabs about auto upload setting:', error);
      }
    }
  };

  const handleSaveConfig = async () => {
    try {
      await setConfig({
        baseUrl,
        apiKey: apiKey || undefined,
        uploaderName: uploaderName || undefined,
        uploadCatalog: uploadCatalog || 'upload',
        searchCatalog: uploadCatalog || 'upload', // Use same catalog for search
        autoUploadEnabled,
        imageMonitoringEnabled,
        localPathPrefix: localPathPrefix || 'o:\\',
        uploadUrlSuffix: uploadUrlSuffix || 'noco',
        minImageWidth,
        minImageHeight,
      });

      // Sync config to chrome.storage for content scripts (only in extension environment)
      if (chrome?.storage?.local) {
        chrome.storage.local.set({
          autoUploadEnabled,
          minImageWidth,
          minImageHeight,
        });

        // Notify all tabs to update auto upload config
        try {
          const tabs = await chrome.tabs.query({});
          tabs.forEach((tab) => {
            if (tab.id) {
              chrome.tabs.sendMessage(tab.id, {
                action: 'set-auto-upload-enabled',
                enabled: autoUploadEnabled,
              }).catch(() => {
                // Tab might not have content script, ignore error
              });
              chrome.tabs.sendMessage(tab.id, {
                action: 'set-auto-upload-config',
                minImageWidth,
                minImageHeight,
              }).catch(() => {
                // Tab might not have content script, ignore error
              });
            }
          });
        } catch (error) {
          console.error('Failed to notify tabs about auto upload setting:', error);
        }
      }

      message.success('Configuration saved successfully');
      refreshImages();
    } catch (error) {
      message.error('Failed to save configuration');
    }
  };

  // Search Tab Content
  const SearchTab = () => (
    <div
      className="tab-content search-tab"
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      style={{
        position: 'relative',
      }}
    >
      {/* Drag overlay */}
      {isDragging && (
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(24, 144, 255, 0.1)',
            border: '2px dashed #1890ff',
            borderRadius: 8,
            zIndex: 1000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            pointerEvents: 'none',
          }}
        >
          <div style={{ textAlign: 'center' }}>
            <CloudUploadOutlined style={{ fontSize: 48, color: '#1890ff' }} />
            <div style={{ marginTop: 12, fontSize: 16, color: '#1890ff', fontWeight: 'bold' }}>
              Drop to upload
            </div>
          </div>
        </div>
      )}

      {/* Upload progress overlay */}
      {isUploading && (
        <div
          style={{
            position: 'absolute',
            top: 8,
            right: 8,
            background: 'white',
            padding: '8px 12px',
            borderRadius: 4,
            boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
            zIndex: 999,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <Spin size="small" />
          <Text style={{ fontSize: 12 }}>Uploading... {uploadProgress}%</Text>
        </div>
      )}

      {/* Search Bar */}
      <div className="search-bar">
        <Space.Compact style={{ width: '100%' }}>
          <Input
            id="search-input"
            placeholder="Search by title..."
            defaultValue={searchQuery}
            allowClear
            onClear={handleClearSearch}
            onPressEnter={handleSearch}
            size="small"
          />
          <Button
            type="primary"
            size="small"
            icon={<SearchOutlined />}
            onClick={handleSearch}
            loading={isLoadingImages}
          />
        </Space.Compact>
        {totalImages > 0 && (
          <Text type="secondary" className="search-count">
            {totalImages.toLocaleString()} images
            {searchQuery && ` · Found "${searchQuery}"`}
          </Text>
        )}
      </div>

      {/* Image Grid */}
      <div
        ref={scrollContainerRef}
        className="image-grid-container"
      >
        {images.length === 0 && !isLoadingImages ? (
          <div className="empty-state">
            <Empty description={searchQuery ? "No results" : "No images"} />
          </div>
        ) : (
          <div className="image-grid">
            {images.map((image) => (
              <Card
                key={image.id}
                className="image-card"
                hoverable
                size="small"
                cover={
                  <div
                    className="image-cover"
                    onClick={() => window.open(image.url, '_blank')}
                    style={{ cursor: 'pointer' }}
                  >
                    <Image
                      src={image.thumbnail || image.url}
                      alt={image.prompt}
                      preview={false}
                      className="thumbnail"
                    />
                  </div>
                }
              >
                <div className="image-content">
                  <Text ellipsis={{ tooltip: image.prompt }} className="prompt-text">
                    {image.prompt}
                  </Text>
                  {image.tags && (
                    <div className="tags">
                      {image.tags.slice(0, 3).map((tag) => (
                        <Tag key={tag} size="small">
                          {tag}
                        </Tag>
                      ))}
                    </div>
                  )}
                  <Space className="action-buttons" size={4}>
                    <Tooltip title="Copy Path">
                      <Button
                        size="small"
                        icon={<CopyOutlined />}
                        onClick={() => handleCopyPath(image)}
                      >
                        Copy Path
                      </Button>
                    </Tooltip>
                    <Tooltip title="Apply Prompt">
                      <Button
                        type="primary"
                        size="small"
                        icon={<SendOutlined />}
                        onClick={() => handlePromptOnly(image)}
                      >
                        Prompt
                      </Button>
                    </Tooltip>
                    <Tooltip title="Edit">
                      <Button
                        size="small"
                        icon={<EditOutlined />}
                        onClick={() => handleEditImage(image)}
                      >
                        Edit
                      </Button>
                    </Tooltip>
                    <Tooltip title="Delete">
                      <Button
                        danger
                        size="small"
                        icon={<DeleteOutlined />}
                        onClick={() => handleDeleteImage(image)}
                      >
                        Delete
                      </Button>
                    </Tooltip>
                  </Space>
                </div>
              </Card>
            ))}
          </div>
        )}

        {isLoadingImages && (
          <div className="loading-state">
            <Spin tip="Loading..." size="small" />
          </div>
        )}
      </div>

      {/* Pagination - always show when there are pages */}
      {totalPages > 0 && (
        <div className="pagination-wrapper">
          <Pagination
            current={currentPage}
            total={totalImages}
            pageSize={20}
            size="small"
            showSizeChanger={false}
            showQuickJumper
            showTotal={(total) => `${total.toLocaleString()}`}
            onChange={handlePageChange}
            disabled={isLoadingImages}
          />
        </div>
      )}
    </div>
  );

  // Upload helper functions (used by Task Tab)
  const resetUploadForm = () => {
    setUploadFileList([]);
    setUploadPrompt('');
    setUploadProgress(0);
  };

  const handleFileChange = ({ fileList }: any) => {
    const validFiles = fileList.filter((file: any) => {
      const isImage = file.type?.startsWith('image/');
      if (!isImage) {
        message.error(`${file.name} is not an image file`);
      }
      return isImage;
    });
    setUploadFileList(validFiles.slice(0, 1)); // Max 1 file
  };

  const handleManualUpload = async () => {
    if (uploadFileList.length === 0) {
      message.warning('Please select an image file first');
      return;
    }

    const file = uploadFileList[0];
    const fileObj = file.originFileObj;

    if (!fileObj) {
      message.error('Invalid file');
      return;
    }

    setIsUploading(true);
    setUploadProgress(0);

    // Simulate progress
    const progressInterval = setInterval(() => {
      setUploadProgress((prev) => (prev < 90 ? prev + 10 : prev));
    }, 200);

    try {
      console.log('[PICS Upload] Starting:', {
        fileName: fileObj.name,
        fileSize: fileObj.size,
        mimeType: fileObj.type,
        prompt: uploadPrompt || '(none)',
      });

      // Call PicsAPI uploadImage
      const result = await uploadImage(fileObj, uploadPrompt.trim() || fileObj.name);

      clearInterval(progressInterval);
      setUploadProgress(100);

      console.log('[PICS Upload] Result:', result);

      if (result.success) {
        message.success(`"${fileObj.name}" uploaded successfully!`);
        resetUploadForm();
        refreshImages();
      } else {
        message.error(`Upload failed: ${result.error || 'Unknown error'}`);
      }
    } catch (error) {
      clearInterval(progressInterval);
      console.error('[PICS Upload] Error:', error);
      message.error(`Upload failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally {
      setIsUploading(false);
      setTimeout(() => setUploadProgress(0), 1000);
    }
  };

  const handleRemoveFile = () => {
    setUploadFileList([]);
  };

  const handlePreviewUpload = (image: PicsImage) => {
    setSelectedImage(image);
  };

  const handleClearRecentUploads = () => {
    usePicsStore.setState({ recentUploads: [] });
  };

  // Auto Upload Debug state
  const [autoUploadDebug, setAutoUploadDebug] = useState(false);

  useEffect(() => {
    // Load debug mode from localStorage
    try {
      const stored = localStorage.getItem('wwauto-auto-upload-debug');
      setAutoUploadDebug(stored === 'true');
    } catch (e) {
      // ignore
    }
  }, []);

  const handleToggleAutoUploadDebug = async (enabled: boolean) => {
    setAutoUploadDebug(enabled);
    localStorage.setItem('wwauto-auto-upload-debug', String(enabled));

    // Notify all tabs to enable/disable debug mode
    if (isExtensionEnvironment()) {
      try {
        const tabs = await chrome.tabs.query({});
        tabs.forEach((tab) => {
          if (tab.id) {
            chrome.tabs.sendMessage(tab.id, {
              action: 'set-auto-upload-debug',
              enabled,
            }).catch(() => {
              // Tab might not have content script, ignore error
            });
          }
        });
        message.success(`Auto upload debug ${enabled ? 'enabled' : 'disabled'}`);
      } catch (error) {
        console.error('Failed to toggle debug mode:', error);
      }
    } else {
      message.success(`Auto upload debug ${enabled ? 'enabled' : 'disabled'} (local only)`);
    }
  };

  // Task Tab Content
  const TaskTab = () => (
    <div className="tab-content task-tab">
      <Space direction="vertical" style={{ width: '100%', height: '100%' }} size="small">
        {/* Queue Header */}
        <Card size="small" title="Queue" style={{ margin: 0 }}>
          <Space size="small" style={{ width: '100%', justifyContent: 'space-between' }}>
            <Space size="small">
              <Button size="small" onClick={clearQueue} disabled={queue.length === 0}>
                Clear
              </Button>
              <Button
                type="primary"
                size="small"
                onClick={processQueue}
                loading={isProcessingQueue}
                disabled={queue.filter((t) => t.status === 'pending').length === 0}
              >
                Process ({queue.filter((t) => t.status === 'pending').length})
              </Button>
            </Space>
          </Space>
        </Card>

        {/* Queue List */}
        {queue.length === 0 ? (
          <Card size="small">
            <Empty description="Queue empty" image={Empty.PRESENTED_IMAGE_SIMPLE} />
          </Card>
        ) : (
          <div className="task-list" style={{ flex: 1, overflowY: 'auto' }}>
            {queue.map((task) => (
              <Card key={task.id} className={`task-card task-card-${task.status}`} size="small">
                <Space style={{ width: '100%', justifyContent: 'space-between' }}>
                  <Space size="small">
                    <img
                      src={task.image.thumbnail || task.image.url}
                      alt=""
                      className="task-thumb"
                    />
                    <div>
                      <Text ellipsis style={{ maxWidth: 180, fontSize: 12 }}>
                        {task.image.prompt}
                      </Text>
                      <br />
                      <Tag
                        color={
                          task.status === 'completed'
                            ? 'success'
                            : task.status === 'running'
                            ? 'processing'
                            : task.status === 'failed'
                            ? 'error'
                            : 'default'
                        }
                        style={{ marginTop: 4, fontSize: 11 }}
                      >
                        {task.status}
                      </Tag>
                    </div>
                  </Space>
                  <Button
                    danger
                    size="small"
                    onClick={() => removeFromQueue(task.id)}
                    disabled={task.status === 'running'}
                  >
                    ✕
                  </Button>
                </Space>
              </Card>
            ))}
          </div>
        )}

        {/* Auto Upload Settings */}
        <Card
          size="small"
          title={
            <Space>
              <CloudUploadOutlined />
              <span>Auto Upload</span>
            </Space>
          }
        >
          <Space direction="vertical" style={{ width: '100%' }} size="small">
            <Text type="secondary" style={{ fontSize: 12 }}>
              Automatically upload new large images from any webpage to PICS. Size filter is configured in Config tab.
            </Text>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Space direction="vertical" size={0}>
                <Text strong style={{ fontSize: 12 }}>
                  Debug Mode
                </Text>
                <Text type="secondary" style={{ fontSize: 11 }}>
                  Enable detailed logging in browser console
                </Text>
              </Space>
              <Button
                type={autoUploadDebug ? 'primary' : 'default'}
                size="small"
                onClick={() => handleToggleAutoUploadDebug(!autoUploadDebug)}
              >
                {autoUploadDebug ? 'ON' : 'OFF'}
              </Button>
            </div>
            {autoUploadDebug && (
              <div style={{ padding: 8, background: '#f5f5f5', borderRadius: 4, fontSize: 11 }}>
                <Text type="secondary">
                  Debug logs will appear in browser console with <Text code>[Auto Upload Debug]</Text> prefix.
                  Open DevTools (F12) → Console to view.
                </Text>
              </div>
            )}
          </Space>
        </Card>

        {/* Manual Upload Section */}
        <Card
          size="small"
          title={
            <Space>
              <UploadOutlined />
              <span>Manual Upload</span>
            </Space>
          }
        >
          <Space direction="vertical" style={{ width: '100%' }} size="small">
            {/* Prompt Input */}
            <div>
              <Space direction="vertical" style={{ width: '100%' }} size={4}>
                <Text strong style={{ fontSize: 12 }}>
                  Prompt <Text type="secondary">(optional)</Text>
                </Text>
                <Input.TextArea
                  placeholder="Describe this image... (e.g., 'A sunset over mountains')"
                  value={uploadPrompt}
                  onChange={(e) => setUploadPrompt(e.target.value)}
                  size="small"
                  rows={2}
                  maxLength={500}
                  showCount
                  disabled={isUploading}
                />
              </Space>
            </div>

            {/* File Upload Area */}
            <div>
              <Text strong style={{ fontSize: 12, display: 'block', marginBottom: 4 }}>
                Image File
              </Text>
              <Upload
                listType="picture-card"
                fileList={uploadFileList}
                onChange={handleFileChange}
                beforeUpload={() => false}
                onRemove={handleRemoveFile}
                accept="image/*"
                disabled={isUploading}
                maxCount={1}
                style={{ width: '100%' }}
              >
                {uploadFileList.length === 0 && !isUploading && (
                  <div style={{ padding: '20px 0', textAlign: 'center' }}>
                    <CloudUploadOutlined style={{ fontSize: 32, color: '#1890ff' }} />
                    <div style={{ marginTop: 8, fontSize: 12, color: '#666' }}>
                      Click or drag image to upload
                    </div>
                    <div style={{ marginTop: 4, fontSize: 10, color: '#999' }}>
                      Support: JPG, PNG, WEBP, GIF
                    </div>
                  </div>
                )}
              </Upload>
            </div>

            {/* Upload Progress */}
            {isUploading && (
              <div>
                <Space direction="vertical" style={{ width: '100%' }} size={4}>
                  <Space style={{ width: '100%', justifyContent: 'space-between' }}>
                    <Text style={{ fontSize: 12 }}>Uploading...</Text>
                    <Text style={{ fontSize: 12 }}>{uploadProgress}%</Text>
                  </Space>
                  <div
                    style={{
                      width: '100%',
                      height: 4,
                      background: '#f0f0f0',
                      borderRadius: 2,
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        width: `${uploadProgress}%`,
                        height: '100%',
                        background: '#1890ff',
                        transition: 'width 0.3s ease',
                      }}
                    />
                  </div>
                </Space>
              </div>
            )}

            {/* Action Buttons */}
            <Space style={{ width: '100%' }} size="small">
              <Button
                type="primary"
                icon={<CloudUploadOutlined />}
                onClick={handleManualUpload}
                loading={isUploading}
                disabled={uploadFileList.length === 0}
                block
              >
                {isUploading ? 'Uploading...' : 'Upload to PICS'}
              </Button>
              {uploadFileList.length > 0 && !isUploading && (
                <Button onClick={resetUploadForm}>
                  Clear
                </Button>
              )}
            </Space>
          </Space>
        </Card>

        {/* Recent Uploads Section */}
        <Card
          size="small"
          title={
            <Space>
              <FileOutlined />
              <span>Recent Uploads</span>
              {recentUploads.length > 0 && (
                <Tag color="blue">{recentUploads.length}</Tag>
              )}
            </Space>
          }
          extra={
            recentUploads.length > 0 && (
              <Button
                type="link"
                size="small"
                onClick={handleClearRecentUploads}
              >
                Clear
              </Button>
            )
          }
        >
          {recentUploads.length === 0 ? (
            <Empty
              description="No recent uploads"
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              style={{ padding: '20px 0' }}
            />
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: 8 }}>
              {recentUploads.map((image) => (
                <Card
                  key={image.id}
                  size="small"
                  hoverable
                  onClick={() => handlePreviewUpload(image)}
                  style={{ cursor: 'pointer', padding: 4 }}
                  bodyStyle={{ padding: 4 }}
                >
                  <Space direction="vertical" style={{ width: '100%' }} size={4}>
                    <img
                      src={image.thumbnail || image.url}
                      alt={image.prompt || image.filename}
                      style={{
                        width: '100%',
                        height: 100,
                        objectFit: 'cover',
                        borderRadius: 4,
                        backgroundColor: '#f5f5f5',
                      }}
                    />
                    <Text
                      ellipsis={{ tooltip: image.prompt || image.filename }}
                      style={{ fontSize: 11, display: 'block' }}
                    >
                      {image.prompt || image.filename}
                    </Text>
                    <Text type="secondary" style={{ fontSize: 10 }}>
                      {new Date(image.createdAt).toLocaleTimeString()}
                    </Text>
                  </Space>
                </Card>
              ))}
            </div>
          )}
        </Card>
      </Space>
    </div>
  );

  const tabItems = [
    {
      key: 'search',
      label: (
        <span className="tab-label">
          <SearchOutlined />
          <span>Search</span>
        </span>
      ),
      children: <SearchTab />,
    },
    {
      key: 'task',
      label: (
        <span className="tab-label">
          <Badge count={queue.filter((t) => t.status === 'pending').length} size="small" offset={[4, 0]}>
            <UnorderedListOutlined />
          </Badge>
          <span>Task</span>
        </span>
      ),
      children: <TaskTab />,
    },
    {
      key: 'config',
      label: (
        <span className="tab-label" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <ApiOutlined />
          <span>Config</span>
          <Switch
            size="small"
            checked={autoUploadEnabled}
            onChange={handleToggleAutoUpload}
            style={{ marginLeft: 4 }}
          />
        </span>
      ),
      children: (
        <div className="tab-content config-tab">
          <Space direction="vertical" style={{ width: '100%' }} size="middle">
            <Card size="small" title="API Configuration">
              <Space direction="vertical" style={{ width: '100%' }} size="small">
                <div>
                  <Text strong style={{ fontSize: 12 }}>API URL</Text>
                  <Input
                    placeholder="http://localhost:3000/api"
                    value={baseUrl}
                    onChange={(e) => setBaseUrl(e.target.value)}
                    size="small"
                  />
                </div>
                <div>
                  <Text strong style={{ fontSize: 12 }}>API Key (optional)</Text>
                  <Input.Password
                    placeholder="Enter API key"
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    size="small"
                  />
                </div>
              </Space>
            </Card>

            <Card size="small" title="Upload Configuration">
              <Space direction="vertical" style={{ width: '100%' }} size="small">
                <div>
                  <Text strong style={{ fontSize: 12 }}>
                    <UserOutlined /> Uploader Name
                  </Text>
                  <Input
                    placeholder="Enter your name"
                    value={uploaderName}
                    onChange={(e) => setUploaderName(e.target.value)}
                    size="small"
                  />
                </div>
                <div>
                  <Text strong style={{ fontSize: 12 }}>
                    <FolderOutlined /> Catalog
                  </Text>
                  <Input
                    placeholder="upload"
                    value={uploadCatalog}
                    onChange={(e) => setUploadCatalog(e.target.value)}
                    size="small"
                  />
                </div>
                <div>
                  <Text strong style={{ fontSize: 12 }}>
                    <FolderOutlined /> Local Path Prefix
                  </Text>
                  <Input
                    placeholder="o:\\"
                    value={localPathPrefix}
                    onChange={(e) => setLocalPathPrefix(e.target.value)}
                    size="small"
                  />
                </div>
                <div>
                  <Text strong style={{ fontSize: 12 }}>
                    <ApiOutlined /> Upload URL Suffix
                  </Text>
                  <Input
                    placeholder="noco"
                    value={uploadUrlSuffix}
                    onChange={(e) => setUploadUrlSuffix(e.target.value)}
                    size="small"
                  />
                </div>
              </Space>
            </Card>

            <Card size="small" title="Auto Upload Size Filter">
              <Space direction="vertical" style={{ width: '100%' }} size="small">
                <Text type="secondary" style={{ fontSize: 12 }}>
                  Images smaller than these dimensions will be skipped during auto upload.
                </Text>
                <div>
                  <Text strong style={{ fontSize: 12 }}>
                    Min Width (px)
                  </Text>
                  <Input
                    type="number"
                    placeholder="1024"
                    value={minImageWidth}
                    onChange={(e) => setMinImageWidth(Number(e.target.value) || 1024)}
                    size="small"
                    min={0}
                  />
                </div>
                <div>
                  <Text strong style={{ fontSize: 12 }}>
                    Min Height (px)
                  </Text>
                  <Input
                    type="number"
                    placeholder="1024"
                    value={minImageHeight}
                    onChange={(e) => setMinImageHeight(Number(e.target.value) || 1024)}
                    size="small"
                    min={0}
                  />
                </div>
              </Space>
            </Card>

            <Card size="small" title="Feature Toggles">
              <Space direction="vertical" style={{ width: '100%' }} size="small">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Space direction="vertical" size={0}>
                    <Text strong style={{ fontSize: 12 }}>
                      <MonitorOutlined /> Image Monitoring
                    </Text>
                    <Text type="secondary" style={{ fontSize: 11 }}>
                      Monitor webpages for new images
                    </Text>
                  </Space>
                  <Switch
                    size="small"
                    checked={imageMonitoringEnabled}
                    onChange={setImageMonitoringEnabled}
                  />
                </div>
              </Space>
            </Card>

            <Card size="small" title="Actions">
              <Space direction="vertical" style={{ width: '100%' }} size="small">
                <Button type="primary" size="small" onClick={handleSaveConfig} block>
                  Save Configuration
                </Button>
                <Button size="small" icon={<ReloadOutlined />} onClick={refreshImages} loading={isLoadingImages} block>
                  Refresh Images
                </Button>
              </Space>
            </Card>
          </Space>
        </div>
      ),
    },
  ];

  return (
    <div className="main-tabs">
      {/* Compact Header with Tabs */}
      <div className="main-tabs-header">
        <Tabs
          defaultActiveKey="search"
          items={tabItems}
          className="pics-tabs"
          size="small"
        />
      </div>

      {/* Image Preview Modal */}
      <Modal
        open={!!selectedImage}
        onCancel={() => setSelectedImage(null)}
        footer={null}
        width="90vw"
        centered
        className="preview-modal"
      >
        {selectedImage && (
          <div className="preview-content">
            <img src={selectedImage.url} alt={selectedImage.prompt} />
            <div className="preview-info">
              <Space direction="vertical" style={{ width: '100%' }} size="small">
                <Text strong>{selectedImage.prompt}</Text>
                {selectedImage.tags && (
                  <div className="tags">
                    {selectedImage.tags.map((tag) => (
                      <Tag key={tag}>{tag}</Tag>
                    ))}
                  </div>
                )}
                <Space>
                  <Button size="small" icon={<CopyOutlined />} onClick={() => handleCopyPath(selectedImage)}>
                    Copy Path
                  </Button>
                  <Button size="small" type="primary" icon={<SendOutlined />} onClick={() => handlePromptOnly(selectedImage)}>
                    Prompt
                  </Button>
                </Space>
              </Space>
            </div>
          </div>
        )}
      </Modal>

      {/* Edit Image Modal */}
      <Modal
        open={editModalVisible}
        onCancel={() => setEditModalVisible(false)}
        onOk={handleSaveEdit}
        okText="Save"
        cancelText="Cancel"
        title="Edit Image"
        width={600}
      >
        {editingImage && (
          <Space direction="vertical" style={{ width: '100%' }} size="large">
            <div>
              <div style={{ marginBottom: 8 }}>
                <Text strong>Title / Prompt</Text>
              </div>
              <Input.TextArea
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                placeholder="Enter image title or prompt..."
                rows={3}
                maxLength={500}
                showCount
              />
            </div>

            <div>
              <div style={{ marginBottom: 8 }}>
                <Text strong>Tags</Text>
              </div>
              <div style={{ marginBottom: 8 }}>
                <Space.Compact style={{ width: '100%' }}>
                  <Input
                    value={editTagInput}
                    onChange={(e) => setEditTagInput(e.target.value)}
                    onPressEnter={handleAddTag}
                    placeholder="Add a tag..."
                  />
                  <Button type="primary" onClick={handleAddTag}>
                    Add
                  </Button>
                </Space.Compact>
              </div>
              <div style={{ minHeight: 32 }}>
                {editTags.length > 0 ? (
                  <Space size={[8, 8]} wrap>
                    {editTags.map((tag) => (
                      <Tag
                        key={tag}
                        closable
                        onClose={() => handleRemoveTag(tag)}
                        closeIcon={<span>×</span>}
                      >
                        {tag}
                      </Tag>
                    ))}
                  </Space>
                ) : (
                  <Text type="secondary">No tags</Text>
                )}
              </div>
            </div>

            {editingImage.url && (
              <div>
                <div style={{ marginBottom: 8 }}>
                  <Text strong>Preview</Text>
                </div>
                <img
                  src={editingImage.thumbnail || editingImage.url}
                  alt={editingImage.prompt}
                  style={{
                    maxWidth: '100%',
                    maxHeight: 200,
                    objectFit: 'contain',
                    borderRadius: 4,
                  }}
                />
              </div>
            )}
          </Space>
        )}
      </Modal>
    </div>
  );
}
