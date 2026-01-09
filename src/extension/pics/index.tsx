/**
 * PICS Gallery Component
 * Displays images from PICS with Apply/Queue actions
 */

import {
  AppstoreAddOutlined,
  CloudUploadOutlined,
  DeleteOutlined,
  EyeOutlined,
  FireOutlined,
  PlusOutlined,
  ReloadOutlined,
  SearchOutlined,
  SettingOutlined,
} from '@ant-design/icons';
import type { PicsImage } from '../../types/pics';
import { usePicsStore } from '../../store';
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
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import { useCallback, useEffect, useRef, useState } from 'react';
import './index.less';

const { Text, Paragraph, Title } = Typography;

export function PicsGallery() {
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
    refreshImages,
    setSearchQuery,
    goToPage,
    addToQueue,
    removeFromQueue,
    clearQueue,
    processQueue,
    setConfig,
  } = usePicsStore();

  const [selectedImage, setSelectedImage] = useState<PicsImage | null>(null);
  const [configModalVisible, setConfigModalVisible] = useState(false);
  const [queueModalVisible, setQueueModalVisible] = useState(false);
  const [searchInput, setSearchInput] = useState('');
  const [baseUrl, setBaseUrl] = useState('http://localhost:3000/api');
  const [apiKey, setApiKey] = useState('');
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const searchTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  // Use ref to store the store instance to avoid dependency issues
  const storeRef = useRef(usePicsStore.getState());

  // Initialize store on mount
  useEffect(() => {
    initialize();
  }, [initialize]);

  // Initial load - use pagination instead of infinite scroll
  useEffect(() => {
    if (isInitialized && images.length === 0) {
      // Load first page without filter (all data)
      storeRef.current.searchImages({ page: 1, pageSize: 20 });
    }
  }, [isInitialized, images.length]);

  const handleApply = async (image: PicsImage) => {
    try {
      // Get current active tab
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab.id) {
        message.error('No active tab found');
        return;
      }

      // Send message to content script to apply prompt and upload image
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
            message.error(`Failed to apply: ${chrome.runtime.lastError.message}`);
          } else if (response?.success) {
            message.success('Applied successfully');
          } else {
            message.error(response?.error || 'Failed to apply');
          }
        },
      );
    } catch (error) {
      message.error(`Failed to apply: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  };

  const handleQueue = (image: PicsImage) => {
    addToQueue(image);
    message.success('Added to queue');
  };

  const handleSaveConfig = async () => {
    try {
      await setConfig({ baseUrl, apiKey: apiKey || undefined });
      setConfigModalVisible(false);
      message.success('Configuration saved');
      refreshImages();
    } catch (error) {
      message.error('Failed to save configuration');
    }
  };

  // Debounced search handler - using refs to avoid recreating callback
  const handleSearchChange = useCallback((value: string) => {
    setSearchInput(value);

    // Clear existing timeout
    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
    }

    // Set new timeout for debounced search
    searchTimeoutRef.current = setTimeout(() => {
      setSearchQuery(value);
      // Use store directly to avoid dependency issues
      const store = storeRef.current;
      if (value.trim()) {
        // Search with query
        store.searchImages({ query: value.trim(), page: 1, pageSize: 20 });
      } else {
        // No query - load all data
        store.searchImages({ page: 1, pageSize: 20 });
      }
    }, 500);
  }, [setSearchQuery]);

  // Handle search on Enter key
  const handleSearchPressEnter = useCallback(() => {
    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
    }

    setSearchQuery(searchInput);
    const store = storeRef.current;
    if (searchInput.trim()) {
      store.searchImages({ query: searchInput.trim(), page: 1, pageSize: 20 });
    } else {
      store.searchImages({ page: 1, pageSize: 20 });
    }
  }, [searchInput, setSearchQuery]);

  // Clear search
  const handleClearSearch = useCallback(() => {
    setSearchInput('');
    setSearchQuery('');
    // Load all data
    storeRef.current.searchImages({ page: 1, pageSize: 20 });
  }, [setSearchQuery]);

  // Handle pagination change
  const handlePageChange = useCallback((page: number) => {
    goToPage(page);
  }, [goToPage]);

  const isInQueue = (imageId: string) => {
    return queue.some((task) => task.imageId === imageId && task.status !== 'completed');
  };

  return (
    <div className="pics-gallery">
      {/* Header */}
      <div className="pics-header">
        <Space className="pics-title">
          <Tooltip title="Queue">
            <Badge count={queue.filter((t) => t.status === 'pending').length}>
              <Button
                type="text"
                icon={<FireOutlined />}
                onClick={() => setQueueModalVisible(true)}
              >
                Queue
              </Button>
            </Badge>
          </Tooltip>
          <Button type="text" icon={<SettingOutlined />} onClick={() => setConfigModalVisible(true)}>
            Settings
          </Button>
          <Button type="text" icon={<ReloadOutlined />} onClick={refreshImages} loading={isLoadingImages}>
            Refresh
          </Button>
        </Space>
      </div>

      {/* Search Bar */}
      <div className="pics-search-bar">
        <Input
          placeholder="Search by title or filename..."
          prefix={<SearchOutlined />}
          value={searchInput}
          onChange={(e) => handleSearchChange(e.target.value)}
          onPressEnter={handleSearchPressEnter}
          allowClear
          onClear={handleClearSearch}
        />
        {totalImages > 0 && (
          <Text type="secondary" className="pics-search-count">
            {totalImages.toLocaleString()} images
            {searchQuery && ` · Found "${searchQuery}"`}
          </Text>
        )}
      </div>

      {/* Image Grid */}
      <div
        ref={scrollContainerRef}
        className="pics-image-grid"
      >
        {images.length === 0 && !isLoadingImages ? (
          <div className="pics-empty">
            <Empty description="No images found">
              <Button type="primary" onClick={() => setConfigModalVisible(true)}>
                Configure PICS
              </Button>
            </Empty>
          </div>
        ) : (
          <div className="pics-grid">
            {images.map((image) => (
              <Card
                key={image.id}
                className="pics-image-card"
                hoverable
                cover={
                  <div className="pics-image-cover" onClick={() => setSelectedImage(image)}>
                    <Image
                      src={image.thumbnail || image.url}
                      alt={image.prompt}
                      preview={false}
                      className="pics-thumbnail"
                    />
                    <div className="pics-image-overlay">
                      <EyeOutlined />
                    </div>
                  </div>
                }
              >
                <Card.Meta
                  title={
                    <Text ellipsis={{ tooltip: image.prompt }} className="pics-prompt">
                      {image.prompt}
                    </Text>
                  }
                  description={
                    <Space direction="vertical" size="small" className="pics-meta">
                      {image.tags && (
                        <div className="pics-tags">
                          {image.tags.map((tag) => (
                            <Tag key={tag}>
                              {tag}
                            </Tag>
                          ))}
                        </div>
                      )}
                      <Space>
                        <Button
                          type="primary"
                          size="small"
                          icon={<CloudUploadOutlined />}
                          onClick={() => handleApply(image)}
                        >
                          Apply
                        </Button>
                        <Button
                          size="small"
                          icon={<PlusOutlined />}
                          onClick={() => handleQueue(image)}
                          disabled={isInQueue(image.id)}
                        >
                          {isInQueue(image.id) ? 'Queued' : 'Queue'}
                        </Button>
                      </Space>
                    </Space>
                  }
                />
              </Card>
            ))}
          </div>
        )}

        {isLoadingImages && (
          <div className="pics-loading">
            <Spin tip="Loading images..." />
          </div>
        )}
      </div>

      {/* Pagination - always show when there are pages */}
      {totalPages > 0 && (
        <div className="pics-pagination">
          <Pagination
            current={currentPage}
            total={totalImages}
            pageSize={20}
            showSizeChanger={false}
            showQuickJumper
            showTotal={(total) => `Total ${total.toLocaleString()} images`}
            onChange={handlePageChange}
            disabled={isLoadingImages}
          />
        </div>
      )}
    </div>

      {/* Image Preview Modal */}
      <Modal
        open={!!selectedImage}
        onCancel={() => setSelectedImage(null)}
        footer={null}
        width="80vw"
        centered
        className="pics-preview-modal"
      >
        {selectedImage && (
          <div className="pics-preview-content">
            <img src={selectedImage.url} alt={selectedImage.prompt} />
            <div className="pics-preview-info">
              <Title level={4}>{selectedImage.prompt}</Title>
              {selectedImage.settings && (
                <Paragraph>
                  <Text strong>Settings:</Text>
                  <pre>{JSON.stringify(selectedImage.settings, null, 2)}</pre>
                </Paragraph>
              )}
              {selectedImage.tags && (
                <div className="pics-tags">
                  {selectedImage.tags.map((tag) => (
                    <Tag key={tag}>{tag}</Tag>
                  ))}
                </div>
              )}
              <Space>
                <Button type="primary" icon={<CloudUploadOutlined />} onClick={() => handleApply(selectedImage)}>
                  Apply
                </Button>
                <Button icon={<PlusOutlined />} onClick={() => handleQueue(selectedImage)}>
                  Add to Queue
                </Button>
              </Space>
            </div>
          </div>
        )}
      </Modal>

      {/* Config Modal */}
      <Modal
        title="PICS Configuration"
        open={configModalVisible}
        onOk={handleSaveConfig}
        onCancel={() => setConfigModalVisible(false)}
      >
        <Space direction="vertical" style={{ width: '100%' }}>
          <div>
            <Text strong>API Base URL</Text>
            <Input
              placeholder="http://localhost:3000/api"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
            />
          </div>
          <div>
            <Text strong>API Key (optional)</Text>
            <Input.Password
              placeholder="Enter your API key"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
            />
          </div>
        </Space>
      </Modal>

      {/* Queue Modal */}
      <Modal
        title={`Queue (${queue.length} items)`}
        open={queueModalVisible}
        onCancel={() => setQueueModalVisible(false)}
        footer={
          <Space>
            <Button onClick={clearQueue} disabled={queue.length === 0}>
              Clear Queue
            </Button>
            <Button
              type="primary"
              onClick={processQueue}
              loading={isProcessingQueue}
              disabled={queue.filter((t) => t.status === 'pending').length === 0}
            >
              Process Queue
            </Button>
          </Space>
        }
        width={600}
      >
        <div className="pics-queue-list">
          {queue.length === 0 ? (
            <Empty description="Queue is empty" />
          ) : (
            queue.map((task) => (
              <div key={task.id} className={`pics-queue-item pics-queue-item-${task.status}`}>
                <img src={task.image.thumbnail || task.image.url} alt="" className="pics-queue-thumb" />
                <div className="pics-queue-info">
                  <Text ellipsis>{task.image.prompt}</Text>
                  <Tag color={
                    task.status === 'completed' ? 'success' :
                    task.status === 'running' ? 'processing' :
                    task.status === 'failed' ? 'error' : 'default'
                  }>
                    {task.status}
                  </Tag>
                </div>
                <Button
                  danger
                  size="small"
                  icon={<DeleteOutlined />}
                  onClick={() => removeFromQueue(task.id)}
                  disabled={task.status === 'running'}
                />
              </div>
            ))
          )}
        </div>
      </Modal>
    </div>
  );
}
