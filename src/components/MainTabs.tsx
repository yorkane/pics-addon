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
    onMessage?: {
        addListener: (callback: (message: any) => void) => void;
        removeListener: (callback: (message: any) => void) => void;
    };
  };
} | undefined;

import {
  SearchOutlined,
  CloudUploadOutlined,
  SendOutlined,
  ApiOutlined,
  CopyOutlined,
  EditOutlined,
  DeleteOutlined,
  StarOutlined,
  StarFilled,
  DatabaseOutlined,
} from '@ant-design/icons';
import type { PicsImage, PicsAPIConfig, DetectedImage } from '../types/pics';
import { usePicsStore } from '../store';
import {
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
  List,
  Upload,
  InputNumber,
} from 'antd';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './MainTabs.less';

const { Text } = Typography;

// Helper to check if Chrome extension APIs are available
const isExtensionEnvironment = () => {
  return !!(chrome?.tabs && chrome?.storage?.local && chrome?.runtime);
};

// ============================================================================
// Shared Handlers
// ============================================================================
const handleCopyPath = async (image: PicsImage) => {
  try {
    await navigator.clipboard.writeText(image.url);
    message.success('Image path copied to clipboard');
  } catch (error) {
    message.error('Failed to copy path');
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
        if (chrome.runtime?.lastError) {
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

// ============================================================================
// Sub-Components
// ============================================================================

interface TabContentProps {
  onEdit: (image: PicsImage) => void;
  onDelete: (image: PicsImage) => void;
}

const DetectedTabContent = () => {
  const { detectedImages, uploadImage, config } = usePicsStore();

  const handleUpload = async (img: DetectedImage) => {
      const key = img.url;
      try {
          message.loading({ content: 'Uploading...', key });
          let file: File;

          if (img.base64) {
              const res = await fetch(img.base64);
              const blob = await res.blob();
              const filename = new URL(img.url).pathname.split('/').pop() || `image_${Date.now()}.png`;
              file = new File([blob], filename, { type: blob.type });
          } else {
              const response = await fetch(img.url, { referrerPolicy: 'no-referrer' });
              const blob = await response.blob();
              const filename = new URL(img.url).pathname.split('/').pop() || `image_${Date.now()}.png`;
              file = new File([blob], filename, { type: blob.type });
          }
          
          const libCatalog = config?.libCatalog || 'lib';
          const result = await uploadImage(file, img.source, libCatalog);
          
          if (result.success) {
              message.success({ content: 'Uploaded to Lib', key });
          } else {
              message.error({ content: 'Upload failed: ' + result.error, key });
          }
      } catch (e) {
          console.error(e);
          message.error({ content: 'Failed to fetch/upload image', key });
      }
  };

  return (
      <div className="tab-content detected-tab" style={{ padding: 8, height: '100%', overflowY: 'auto' }}>
           <div style={{ marginBottom: 8, fontSize: 12, color: '#666', display: 'flex', justifyContent: 'space-between' }}>
              <span>Detected Images ({detectedImages.length})</span>
              <span>Latest 50</span>
           </div>
          <div className="image-grid" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignContent: 'flex-start' }}>
             {detectedImages.map((img, idx) => (
                 <div key={`${img.url}-${idx}`} className="image-card" style={{ width: 'calc(50% - 4px)', position: 'relative', marginBottom: 0 }}>
                     <Tooltip title={img.source} placement="bottom">
                         <div className="image-cover" onClick={() => window.open(img.url, '_blank')} style={{ cursor: 'pointer', position: 'relative', overflow: 'hidden', borderRadius: 8 }}>
                             <Image src={img.base64 || img.url} referrerPolicy="no-referrer" preview={false} className="thumbnail" style={{ width: '100%', height: '100%', objectFit: 'cover', aspectRatio: '1' }} />
                             
                             <div className="overlay-actions" style={{ position: 'absolute', top: 5, right: 5, zIndex: 10 }}>
                                  <Tooltip title="Upload to Lib">
                                      <Button type="primary" size="small" icon={<CloudUploadOutlined />} onClick={(e) => { e.stopPropagation(); handleUpload(img); }} />
                                  </Tooltip>
                             </div>
                             
                             <div style={{ position: 'absolute', bottom: 5, right: 5, pointerEvents: 'none', zIndex: 10 }}>
                                <span style={{ color: 'white', fontSize: 10, background: 'rgba(0,0,0,0.6)', padding: '2px 6px', borderRadius: 4, backdropFilter: 'blur(2px)' }}>{img.width}x{img.height}</span>
                             </div>
                         </div>
                     </Tooltip>
                 </div>
             ))}
             {detectedImages.length === 0 && (
                <div style={{ gridColumn: '1/-1', textAlign: 'center', padding: 40, color: '#999' }}>
                    <CloudUploadOutlined style={{ fontSize: 32, marginBottom: 8 }} />
                    <div>No images detected</div>
                    <div style={{ fontSize: 12 }}>Browse whitelisted sites to see images here</div>
                </div>
             )}
          </div>
      </div>
  );
};

const SearchTabContent = ({ onEdit, onDelete }: TabContentProps) => {
  const {
      images,
      isLoadingImages,
      searchQuery,
      totalImages,
      searchImages,
      setSearchQuery,
      goToPage,
      currentPage,
      // totalPages, // unused variable
      uploadImage,
      refreshImages,
      favorites,
      toggleFavorite,
      hasMore,
      config,
      currentCatalog,
      updateImage
  } = usePicsStore();

  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const handleMoveToLib = (image: PicsImage) => {
      Modal.confirm({
          title: 'Move to Library',
          content: 'Move this image to the Library catalog?',
          onOk: async () => {
              const libCatalog = config?.libCatalog || 'lib';
              const result = await updateImage(image.id, { catalog: libCatalog });
              if (result.success) {
                  message.success('Moved to Library');
                  refreshImages();
              } else {
                  message.error('Failed to move image');
              }
          }
      });
  };

  // Search local handlers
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

  const handleClearSearch = () => {
      const input = document.getElementById('search-input') as HTMLInputElement;
      if (input) input.value = '';
      setSearchQuery('');
      searchImages({ page: 1, pageSize: 20 });
  };

  const handlePageChange = (page: number) => {
      goToPage(page);
      if (scrollContainerRef.current) {
          scrollContainerRef.current.scrollTop = 0;
      }
  };

  const handleDragEnter = (e: React.DragEvent) => { e.preventDefault(); e.stopPropagation(); setIsDragging(true); };
  const handleDragLeave = (e: React.DragEvent) => { e.preventDefault(); e.stopPropagation(); if (e.currentTarget === e.target) setIsDragging(false); };
  const handleDragOver = (e: React.DragEvent) => { e.preventDefault(); e.stopPropagation(); };
  const handleDrop = async (e: React.DragEvent) => {
      e.preventDefault(); e.stopPropagation(); setIsDragging(false);
      const files = Array.from(e.dataTransfer.files);
      const imageFiles = files.filter(file => file.type.startsWith('image/'));
      if (imageFiles.length === 0) { message.warning('Please drop an image file'); return; }
      const file = imageFiles[0];
      await uploadDroppedFile(file);
  };

  const uploadDroppedFile = async (file: File) => {
      setIsUploading(true); setUploadProgress(0);
      const progressInterval = setInterval(() => { setUploadProgress((prev) => (prev < 90 ? prev + 10 : prev)); }, 200);
      try {
          const result = await uploadImage(file, file.name);
          clearInterval(progressInterval); setUploadProgress(100);
          if (result.success) { message.success(`"${file.name}" uploaded successfully!`); refreshImages(); }
          else { message.error(`Upload failed: ${result.error || 'Unknown error'}`); }
      } catch (error) {
          clearInterval(progressInterval); message.error(`Upload failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
      } finally {
          setIsUploading(false); setTimeout(() => setUploadProgress(0), 1000);
      }
  };

  return (
    <div className="tab-content search-tab" onDragEnter={handleDragEnter} onDragOver={handleDragOver} onDragLeave={handleDragLeave} onDrop={handleDrop} style={{ position: 'relative' }}>
      {isDragging && (
        <div style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(24, 144, 255, 0.1)', border: '2px dashed #1890ff', borderRadius: 8, zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>
            <div style={{ textAlign: 'center' }}><CloudUploadOutlined style={{ fontSize: 48, color: '#1890ff' }} /><div style={{ marginTop: 12, fontSize: 16, color: '#1890ff', fontWeight: 'bold' }}>Drop to upload</div></div>
        </div>
      )}
      {isUploading && (
        <div style={{ position: 'absolute', bottom: 50, right: 8, background: 'white', padding: '8px 12px', borderRadius: 4, boxShadow: '0 2px 8px rgba(0,0,0,0.15)', zIndex: 999, display: 'flex', alignItems: 'center', gap: 8 }}>
          <Spin size="small" /><Text style={{ fontSize: 12 }}>Uploading... {uploadProgress}%</Text>
        </div>
      )}

      {/* Search Bar */}
      <div className="search-bar">
        <Space.Compact style={{ width: '100%' }}>
          <Input id="search-input" placeholder="Search by title..." defaultValue={searchQuery} allowClear onClear={handleClearSearch} onPressEnter={handleSearch} size="small" />
          <Button type="primary" size="small" icon={<SearchOutlined />} onClick={handleSearch} loading={isLoadingImages} />
        </Space.Compact>
        {totalImages > 0 && <Text type="secondary" className="search-count">{totalImages.toLocaleString()} images{searchQuery && ` · Found "${searchQuery}"`}</Text>}
      </div>

      {/* Grid */}
      <div ref={scrollContainerRef} className="image-grid-container">
        {images.length === 0 && !isLoadingImages ? (
          <div className="empty-state"><Empty description={searchQuery ? "No results" : "No images"} /></div>
        ) : (
          <div className="image-grid">
            {images.map((image) => (
              <Card key={image.id} className="image-card" hoverable size="small" cover={
                <div className="image-cover" onClick={() => window.open(image.url, '_blank')} style={{ cursor: 'pointer' }}>
                  <Image src={image.thumbnail || image.url} alt={image.prompt} preview={false} className="thumbnail" />
                  <div className="overlay-actions">
                    {currentCatalog !== (config?.libCatalog || 'lib') && (
                        <Tooltip title="Add to Lib">
                            <Button size="small" icon={<DatabaseOutlined />} onClick={(e) => { e.stopPropagation(); handleMoveToLib(image); }} />
                        </Tooltip>
                    )}
                    <Tooltip title="Edit">
                        <Button size="small" icon={<EditOutlined />} onClick={(e) => { e.stopPropagation(); onEdit(image); }} />
                    </Tooltip>

                    <Tooltip title={favorites.some(f => f.id === image.id) ? "Unfavorite" : "Favorite"}>
                        <Button
                            size="small"
                            className={favorites.some(f => f.id === image.id) ? 'active-favorite' : ''}
                            icon={favorites.some(f => f.id === image.id) ? <StarFilled style={{ color: '#faad14' }} /> : <StarOutlined />}
                            onClick={(e) => { e.stopPropagation(); toggleFavorite(image); }}
                        />
                    </Tooltip>
                  </div>
                </div>
              }>
                <div className="image-content">
                  <Text ellipsis={{ tooltip: image.prompt }} className="prompt-text">{image.prompt}</Text>
                  {image.tags && <div className="tags">{image.tags.slice(0, 3).map((tag) => <Tag key={tag} size="small">{tag}</Tag>)}</div>}
                  <Space className="action-buttons" size={4}>
                    <Tooltip title="Copy Path"><Button size="small" icon={<CopyOutlined />} onClick={() => handleCopyPath(image)}>Copy</Button></Tooltip>
                    <Tooltip title="Apply"><Button type="primary" size="small" icon={<SendOutlined />} onClick={() => handleApply(image)}>Apply</Button></Tooltip>
                    <Tooltip title="Delete"><Button size="small" type="text" danger icon={<DeleteOutlined />} onClick={(e) => { e.stopPropagation(); onDelete(image); }} /></Tooltip>
                  </Space>
                </div>
              </Card>
            ))}
          </div>
        )}
        {isLoadingImages && <div className="loading-state"><Spin /></div>}
        {!hasMore && images.length > 0 && <div className="end-message"><Text type="secondary">No more images</Text></div>}
      </div>

      <div className="pagination-wrapper">
        <Pagination current={currentPage} total={totalImages} pageSize={20} onChange={handlePageChange} showSizeChanger={false} size="small" simple />
      </div>
    </div>
  );
};

const MyTabContent = ({ onEdit, onDelete }: TabContentProps) => {
    const { favorites, toggleFavorite } = usePicsStore();
    const [filterQuery, setFilterQuery] = useState('');

    const favoriteList = useMemo(() => {
        if (!filterQuery) return favorites;
        const lowerQuery = filterQuery.toLowerCase();
        return favorites.filter(img => img.prompt.toLowerCase().includes(lowerQuery) || img.tags?.some(tag => tag.toLowerCase().includes(lowerQuery)));
    }, [favorites, filterQuery]);

    const handleLocalSearch = () => { const input = document.getElementById('my-search-input') as HTMLInputElement; setFilterQuery(input?.value.trim() || ''); };
    const handleClearLocalSearch = () => { const input = document.getElementById('my-search-input') as HTMLInputElement; if (input) input.value = ''; setFilterQuery(''); };

    return (
        <div className="tab-content my-tab" style={{ position: 'relative' }}>
            <div className="search-bar">
                <Space.Compact style={{ width: '100%' }}>
                    <Input id="my-search-input" placeholder="Search my favorites..." allowClear onClear={handleClearLocalSearch} onPressEnter={handleLocalSearch} size="small" onChange={(e) => setFilterQuery(e.target.value)} />
                    <Button type="primary" size="small" icon={<SearchOutlined />} onClick={handleLocalSearch} />
                </Space.Compact>
                <Text type="secondary" className="search-count">{favoriteList.length} images</Text>
            </div>
            <div className="image-grid-container">
                {favoriteList.length === 0 ? (
                    <div className="empty-state"><Empty description={filterQuery ? "No matching favorites" : "No favorites yet"} /></div>
                ) : (
                    <div className="image-grid">
                        {favoriteList.map((image) => (
                            <Card key={image.id} className="image-card" hoverable size="small" cover={
                                <div className="image-cover" onClick={() => window.open(image.url, '_blank')} style={{ cursor: 'pointer' }}>
                                    <Image src={image.thumbnail || image.url} alt={image.prompt} preview={false} className="thumbnail" />
                                    <div className="overlay-actions">
                                        <Tooltip title="Unfavorite">
                                            <Button
                                                size="small"
                                                className="active-favorite"
                                                icon={<StarFilled style={{ color: '#faad14' }} />}
                                                onClick={(e) => { e.stopPropagation(); toggleFavorite(image); }}
                                            />
                                        </Tooltip>
                                    </div>
                                </div>
                            }>
                                <div className="image-content">
                                    <Text ellipsis={{ tooltip: image.prompt }} className="prompt-text">{image.prompt}</Text>
                                    {image.tags && <div className="tags">{image.tags.slice(0, 3).map((tag) => <Tag key={tag} size="small">{tag}</Tag>)}</div>}
                                    <Space className="action-buttons" size={4}>
                                        <Tooltip title="Copy Path"><Button size="small" icon={<CopyOutlined />} onClick={() => handleCopyPath(image)}>Copy</Button></Tooltip>
                                        <Tooltip title="Apply"><Button type="primary" size="small" icon={<SendOutlined />} onClick={() => handleApply(image)}>Apply</Button></Tooltip>
                                    </Space>
                                </div>
                            </Card>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
};

// ============================================================================
// MainTabs Component
// ============================================================================
export function MainTabs() {
  const {
    isInitialized, initialize, config, refreshImages, searchImages, setConfig, deleteImage, updateImage, uploadLogs, addLog, images, isLoadingImages, setCurrentCatalog, addDetectedImage
  } = usePicsStore();

  const initialSyncRef = useRef(true);
  const initializeRef = useRef(false);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleTabChange = (key: string) => {
    // Switch catalog based on tab
    if (key === 'lib') {
      setCurrentCatalog(libCatalog || 'lib');
      refreshImages();
    } else if (key === 'pick') {
       // Pick tab uses its own store stream, no catalog switch needed
    }
  };

  // Modal State
  const [selectedImage, setSelectedImage] = useState<PicsImage | null>(null);
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [editingImage, setEditingImage] = useState<PicsImage | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editTags, setEditTags] = useState<string[]>([]);
  const [editTagInput, setEditTagInput] = useState('');

  // Config State
  const initialConfig = useMemo(() => { try { const s = localStorage.getItem('wwauto-pics-config'); return s ? JSON.parse(s) : null; } catch { return null; } }, []);
  const [baseUrl, setBaseUrl] = useState(initialConfig?.baseUrl || 'http://localhost:3000/api');
  const [apiKey, setApiKey] = useState(initialConfig?.apiKey || '');
  const [uploaderName, setUploaderName] = useState(initialConfig?.uploaderName || '');
  const [uploadCatalog, setUploadCatalog] = useState(initialConfig?.uploadCatalog || 'upload');
  const [autoUploadEnabled, setAutoUploadEnabled] = useState(initialConfig?.autoUploadEnabled ?? true);
  const [imageMonitoringEnabled, setImageMonitoringEnabled] = useState(initialConfig?.imageMonitoringEnabled ?? true);
  const [localPathPrefix, setLocalPathPrefix] = useState(initialConfig?.localPathPrefix || 'o:\\');
  const [uploadUrlSuffix, setUploadUrlSuffix] = useState(initialConfig?.uploadUrlSuffix || 'noco');
  const [minImageWidth, setMinImageWidth] = useState(initialConfig?.minImageWidth ?? 2160);
  const [minImageHeight, setMinImageHeight] = useState(initialConfig?.minImageHeight ?? 1440);
  const [libCatalog, setLibCatalog] = useState(initialConfig?.libCatalog || 'lib');
  const DEFAULT_WHITELIST = ['google.com', 'labs.google', 'chatgpt.com', 'midjourney.com', 'jianying.com', 'vidu.cn', 'hailuoai.com', 'klingai.com'];
  const [urlWhitelist, setUrlWhitelist] = useState(initialConfig?.urlWhitelist ? initialConfig.urlWhitelist.join(', ') : DEFAULT_WHITELIST.join(', '));

  const autoUploadEnabledRef = useRef(autoUploadEnabled);
  autoUploadEnabledRef.current = autoUploadEnabled;

  useEffect(() => { if (!initializeRef.current) { initializeRef.current = true; initialize(); } }, []);
  useEffect(() => {
    if (config && !initialSyncRef.current) {
      setBaseUrl(config.baseUrl || 'http://localhost:3000/api');
      setApiKey(config.apiKey || '');
      setUploaderName(config.uploaderName || '');
      setUploadCatalog(config.uploadCatalog || 'upload');
      setLibCatalog(config.libCatalog || 'lib');
      setAutoUploadEnabled(config.autoUploadEnabled ?? true);
      setImageMonitoringEnabled(config.imageMonitoringEnabled ?? true);
      setLocalPathPrefix(config.localPathPrefix || 'o:\\');
      setUploadUrlSuffix(config.uploadUrlSuffix || 'noco');
      setMinImageWidth(config.minImageWidth ?? 2160);
      setMinImageHeight(config.minImageHeight ?? 1440);
      // Re-define here or move constant up. I'll just inline for now to be safe and simple.
      const defaults = ['google.com', 'labs.google', 'chatgpt.com', 'midjourney.com', 'jianying.com', 'vidu.cn', 'hailuoai.com', 'klingai.com'];
      setUrlWhitelist(config.urlWhitelist ? config.urlWhitelist.join(', ') : defaults.join(', '));
    }
    if (config && initialSyncRef.current) initialSyncRef.current = false;
  }, [config]);

  // Visibility and Auto Upload
  useEffect(() => {
    if (!chrome?.storage?.local) return;
    chrome.storage.local.set({ sidePanelOpen: true });
    const handleVisibilityChange = () => {
      const isOpen = document.visibilityState === 'visible';
      chrome.storage.local.set({ sidePanelOpen: isOpen });
      if (isOpen) {
        try { const s = localStorage.getItem('wwauto-pics-config'); if (s) { const p = JSON.parse(s) as PicsAPIConfig; setAutoUploadEnabled(p.autoUploadEnabled ?? true); } } catch (e) {}
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [autoUploadEnabled]);

  useEffect(() => {
    if (!chrome?.runtime?.onMessage) return;
    const handleMessage = (request: any) => {
      if (request.action === 'pics-log' && request.message) {
        addLog(request.message);
      }
      if (request.action === 'pics-auto-upload-success' && request.imageUrl) {
        addLog(`✅ Uploaded: ${request.imageUrl}`);
        if (request.thumbUrl) addLog(`   Preview: ${request.thumbUrl}`);
        if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
        refreshTimerRef.current = setTimeout(() => { refreshImages(); refreshTimerRef.current = null; }, 5000);
      }
      if (request.action === 'pics-image-detected' && request.image) {
        addDetectedImage(request.image);
      }
    };
    chrome.runtime.onMessage.addListener(handleMessage);
    return () => { chrome.runtime.onMessage.removeListener(handleMessage); };
  }, [refreshImages, addLog, addDetectedImage]);

  // Initial Data
  useEffect(() => { if (isInitialized && images.length === 0 && !isLoadingImages) searchImages({ page: 1, pageSize: 20 }); }, [isInitialized]);

  // Modal Handlers
  const handleEditImage = (image: PicsImage) => {
    setEditingImage(image); setEditTitle(image.prompt); setEditTags(image.tags || []); setEditTagInput(''); setEditModalVisible(true);
  };
  const handleDeleteImage = (image: PicsImage) => {
    Modal.confirm({
      title: 'Move to Trash', content: `Are you sure you want to move "${image.prompt}" to trash?`, okText: 'Move to Trash', okType: 'danger', cancelText: 'Cancel',
      onOk: async () => {
        const result = await deleteImage(image.id);
        if (result.success) {
          message.success('Image moved to trash successfully');
          if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
          refreshTimerRef.current = setTimeout(() => { refreshImages(); refreshTimerRef.current = null; }, 5000);
        } else { message.error(`Failed to move image to trash: ${result.error}`); }
      },
    });
  };
  const handleSaveEdit = async () => {
    if (!editingImage) return;
    const result = await updateImage(editingImage.id, { title: editTitle, tags: editTags });
    if (result.success) { message.success('Image updated successfully'); setEditModalVisible(false); setEditingImage(null); }
    else { message.error(`Failed to update image: ${result.error}`); }
  };
  const handleAddTag = () => { if (editTagInput.trim() && !editTags.includes(editTagInput.trim())) { setEditTags([...editTags, editTagInput.trim()]); setEditTagInput(''); } };
  const handleRemoveTag = (t: string) => { setEditTags(editTags.filter((tag) => tag !== t)); };

  const handleToggleAutoUpload = async (enabled: boolean) => {
    setAutoUploadEnabled(enabled);
    try {
      const whitelistArray = urlWhitelist.split(',').map(s => s.trim()).filter(s => s);
      await setConfig({ baseUrl, apiKey: apiKey || undefined, uploaderName: uploaderName || undefined, uploadCatalog: uploadCatalog || 'upload', searchCatalog: uploadCatalog || 'upload', autoUploadEnabled: enabled, imageMonitoringEnabled, localPathPrefix: localPathPrefix || 'o:\\', uploadUrlSuffix: uploadUrlSuffix || 'noco', minImageWidth, minImageHeight, urlWhitelist: whitelistArray, libCatalog: libCatalog || 'lib' });
      if (chrome?.storage?.local) chrome.storage.local.set({ autoUploadEnabled: enabled, minImageWidth, minImageHeight, urlWhitelist: whitelistArray });
      if (isExtensionEnvironment()) { const tabs = await chrome.tabs.query({}); tabs.forEach(t => t.id && chrome.tabs.sendMessage(t.id, { action: 'set-auto-upload-enabled', enabled }).catch(() => {})); }
      message.success(`Auto upload ${enabled ? 'enabled' : 'disabled'}`);
    } catch (e) { message.error('Failed to save setting'); }
  };

  const handleSaveConfig = async () => {
    try {
      const whitelistArray = urlWhitelist.split(',').map(s => s.trim()).filter(s => s);
      await setConfig({ baseUrl, apiKey: apiKey || undefined, uploaderName: uploaderName || undefined, uploadCatalog: uploadCatalog || 'upload', searchCatalog: uploadCatalog || 'upload', autoUploadEnabled, imageMonitoringEnabled, localPathPrefix: localPathPrefix || 'o:\\', uploadUrlSuffix: uploadUrlSuffix || 'noco', minImageWidth, minImageHeight, urlWhitelist: whitelistArray, libCatalog: libCatalog || 'lib' });
      if (chrome?.storage?.local) chrome.storage.local.set({ autoUploadEnabled, minImageWidth, minImageHeight, urlWhitelist: whitelistArray });
      if (chrome?.tabs) { const tabs = await chrome.tabs.query({}); tabs.forEach(t => t.id && chrome.tabs.sendMessage(t.id, { action: 'set-auto-upload-enabled', enabled: autoUploadEnabled }).catch(() => {})); }
      message.success('Configuration saved successfully'); refreshImages();
    } catch (e) { message.error('Failed to save configuration'); }
  };

  const tabItems = [
    { key: 'pick', label: <span className="tab-label"><SearchOutlined /><span>Pick</span></span>, children: <DetectedTabContent /> },
    { key: 'lib', label: <span className="tab-label"><DatabaseOutlined /><span>Lib</span></span>, children: <SearchTabContent onEdit={handleEditImage} onDelete={handleDeleteImage} /> },
    { key: 'my', label: <span className="tab-label"><StarOutlined /><span>My</span></span>, children: <MyTabContent onEdit={handleEditImage} onDelete={handleDeleteImage} /> },
    { key: 'config', label: <span className="tab-label"><ApiOutlined /><span>Config</span><Switch size="small" checked={autoUploadEnabled} onChange={handleToggleAutoUpload} style={{ marginLeft: 4 }} /></span>, children: (
      <div className="tab-content config-tab" style={{ padding: 12, overflowY: 'auto' }}>
        <Space direction="vertical" style={{ width: '100%' }}>
          <Card size="small" title="API Config">
            <Space direction="vertical" style={{ width: '100%' }}>
              <div><Text style={{ fontSize: 12 }}>API URL</Text><Input value={baseUrl} onChange={e => setBaseUrl(e.target.value)} size="small" /></div>
              <div><Text style={{ fontSize: 12 }}>API Key</Text><Input.Password value={apiKey} onChange={e => setApiKey(e.target.value)} size="small" /></div>
              <Space style={{ width: '100%' }}>
                  <div style={{ flex: 1 }}><Text style={{ fontSize: 12 }}>Search Catalog</Text><Input value={uploadCatalog} onChange={e => setUploadCatalog(e.target.value)} size="small" placeholder="upload" /></div>
                  <div style={{ flex: 1 }}><Text style={{ fontSize: 12 }}>Lib Catalog</Text><Input value={libCatalog} onChange={e => setLibCatalog(e.target.value)} size="small" placeholder="lib" /></div>
              </Space>
              <Button type="primary" onClick={handleSaveConfig} block>Save Config</Button>
            </Space>
          </Card>
          <Card size="small" title="Image Monitoring">
             <Space direction="vertical" style={{ width: '100%' }}>
                <Space style={{ width: '100%' }}>
                   <div style={{ flex: 1 }}><Text style={{ fontSize: 12 }}>Min Width</Text><InputNumber value={minImageWidth} onChange={v => setMinImageWidth(Number(v))} size="small" style={{ width: '100%' }} /></div>
                   <div style={{ flex: 1 }}><Text style={{ fontSize: 12 }}>Min Height</Text><InputNumber value={minImageHeight} onChange={v => setMinImageHeight(Number(v))} size="small" style={{ width: '100%' }} /></div>
                </Space>
                <div><Text style={{ fontSize: 12 }}>Domain Whitelist (comma separated)</Text><Input.TextArea value={urlWhitelist} onChange={e => setUrlWhitelist(e.target.value)} rows={2} placeholder="e.g. baidu.com, google.com" style={{ fontSize: 12 }} /></div>
             </Space>
          </Card>
          <Card size="small" title={`Upload Logs (Last 20)`} bodyStyle={{ padding: 0 }}>
             <div style={{ maxHeight: 200, overflowY: 'auto', padding: 8 }}>
                {uploadLogs.length === 0 ? <Empty description="No logs" image={Empty.PRESENTED_IMAGE_SIMPLE} /> : (
                    <List
                        size="small"
                        dataSource={uploadLogs}
                        renderItem={(item) => (
                            <List.Item style={{ padding: '4px 0', fontSize: 12 }}>
                                {item}
                            </List.Item>
                        )}
                    />
                )}
             </div>
          </Card>
        </Space>
      </div>
    ) },
  ];

  return (
    <div className="main-tabs">
      <div className="main-tabs-header"><Tabs items={tabItems} defaultActiveKey="pick" onChange={handleTabChange} className="pics-tabs" /></div>
      <Modal title="Edit Image" open={editModalVisible} onOk={handleSaveEdit} onCancel={() => setEditModalVisible(false)} destroyOnClose>
        <Space direction="vertical" style={{ width: '100%' }}>
          <div><Text strong>Title</Text><Input.TextArea value={editTitle} onChange={(e) => setEditTitle(e.target.value)} rows={3} /></div>
          <div><Text strong>Tags</Text><Space.Compact style={{ width: '100%' }}><Input value={editTagInput} onChange={(e) => setEditTagInput(e.target.value)} onPressEnter={handleAddTag} /><Button type="primary" onClick={handleAddTag}>Add</Button></Space.Compact><div style={{ marginTop: 8 }}>{editTags.map(tag => <Tag key={tag} closable onClose={() => handleRemoveTag(tag)}>{tag}</Tag>)}</div></div>
          {editingImage && <div><Text strong>Preview</Text><img src={editingImage.thumbnail || editingImage.url} style={{ maxWidth: '100%', maxHeight: 200, objectFit: 'contain' }} /></div>}
        </Space>
      </Modal>
      <Modal open={!!selectedImage} footer={null} onCancel={() => setSelectedImage(null)} width={800} className="preview-modal">
        {selectedImage && <div className="preview-content"><img src={selectedImage.url} /><div className="preview-info"><Text strong>{selectedImage.prompt}</Text><div style={{ marginTop: 8 }}>{selectedImage.tags?.map(t => <Tag key={t}>{t}</Tag>)}</div></div></div>}
      </Modal>
    </div>
  );
}
