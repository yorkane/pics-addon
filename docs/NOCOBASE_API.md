# NocoBase API 文档

## 概述

本文档描述了 PICS 项目中使用的 NocoBase API 接口。NocoBase 是一个无代码/低代码平台，提供 RESTful API 来管理数据集合。

### Base URL
```
https://noco.ai-t.wtvdev.com/api
```

### 认证方式
所有 API 请求需要在 Header 中携带 Bearer Token：

```http
Authorization: Bearer {token}
```

**测试用 Token:**
```
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOjEsInRlbXAiOnRydWUsImlhdCI6MTc2NzUxMjg4Miwic2lnbkluVGltZSI6MTc2NzUxMjg4MjgwMywiZXhwIjoxNzY3NTk5MjgyLCJqdGkiOiIwZjM5Y2ZmZS0yNzNhLTQxNDItYmI5NS1iYzEyYTVlNGE3YTkifQ.a8jZvJT4nbFafcAL4c8qyQ0EVTeWmKQJw_AxFyp4nFw
```

---

## 数据模型: c_s3_images

### 字段说明

| 字段名 | 类型 | 说明 | 示例 |
|--------|------|------|------|
| `id` | number | 图片唯一标识 | `0`, `190647` |
| `title` | string \| null | 图片标题 | `"1-1"`, `"Test Image"` |
| `filename` | string \| null | 文件名 | `"1-1-ilw3r5.jpg"` |
| `extname` | string \| null | 文件扩展名 | `".jpg"`, `".png"`, `".webp"` |
| `size` | number \| null | 文件大小(字节) | `25443` |
| `mimetype` | string \| null | MIME 类型 | `"image/jpeg"`, `"image/png"` |
| `path` | string \| null | 存储路径 | `"cui"` |
| `url` | string \| null | 完整图片 URL | `"https://minio.w.wtvdev.com/noco/cui/1-1-ilw3r5.jpg"` |
| `preview` | string \| null | 预览图 URL | (与 url 相同) |
| `width` | number \| null | 图片宽度 | - |
| `height` | number \| null | 图片高度 | - |
| `md5` | string \| null | MD5 哈希值 | - |
| `meta` | object | 元数据 | `{}` |
| `meta_json` | object \| null | JSON 格式元数据 | `{}` |
| `storageId` | number | 存储配置 ID | `2`, `3` |
| `image_seq_id` | string \| null | 图片序列 ID | - |
| `image_fk` | string \| null | 外键关联 | - |
| `catalog` | string \| null | 分类目录 | - |
| `is_thumb` | boolean \| null | 是否为缩略图 | - |
| `has_alpha` | boolean \| null | 是否包含透明通道 | - |
| `createdAt` | string | 创建时间 (ISO 8601) | `"2025-06-10T11:19:30.618Z"` |
| `updatedAt` | string | 更新时间 (ISO 8601) | `"2025-06-10T11:19:30.618Z"` |
| `createdById` | number | 创建者用户 ID | `1` |
| `updatedById` | number | 更新者用户 ID | `1` |

---

## API 端点

### 1. 获取图片列表 (List)

**端点:** `GET /api/c_s3_images:list`

**查询参数:**

| 参数 | 类型 | 必填 | 说明 | 示例 |
|------|------|------|------|------|
| `page` | number | 否 | 页码，默认 `1` | `1`, `2` |
| `pageSize` | number | 否 | 每页数量，默认 `20` | `5`, `20`, `50` |
| `filter` | string | 否 | 筛选条件 (JSON 字符串) | `{"title":"1-1"}` |
| `sort` | string | 否 | 排序字段 | `-createdAt` |

**请求示例:**

```bash
# 获取第一页，每页 20 条，title中包含 "爸爸" 的图片，按照id降序排列
curl -H "Authorization: Bearer {token}" \
  'https://noco.ai-t.wtvdev.com/api/c_s3_images:list?pageSize=12&sort[]=-createdAt&page=1&filter={"$and":[{"title":{"$includes":"爸爸"}}]}'
  
# 分页查询
curl -H "Authorization: Bearer {token}" \
  "https://noco.ai-t.wtvdev.com/api/c_s3_images:list?page=2&pageSize=5"
```

**响应示例:**

```json
{
  "data": [
    {
      "id": 0,
      "title": "1-1",
      "filename": "1-1-ilw3r5.jpg",
      "extname": ".jpg",
      "size": 25443,
      "mimetype": "image/jpeg",
      "path": "cui",
      "url": "https://minio.w.wtvdev.com/noco/cui/1-1-ilw3r5.jpg",
      "preview": "https://minio.w.wtvdev.com/noco/cui/1-1-ilw3r5.jpg",
      "meta": {},
      "createdAt": "2025-06-10T11:19:30.618Z",
      "updatedAt": "2025-06-10T11:19:30.618Z",
      "storageId": 2,
      "createdById": 1,
      "updatedById": 1,
      "width": null,
      "height": null,
      "md5": null,
      "image_seq_id": null,
      "image_fk": null,
      "catalog": null,
      "is_thumb": null,
      "has_alpha": null,
      "meta_json": null
    }
  ],
  "meta": {
    "count": 180574,
    "page": 1,
    "pageSize": 20,
    "totalPage": 9029
  }
}
```

---

### 2. 获取单张图片 (Get)

**端点:** `GET /api/c_s3_images:get/{id}`

**路径参数:**

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `id` | number | 是 | 图片 ID |

**请求示例:**

```bash
curl -H "Authorization: Bearer {token}" \
  "https://noco.ai-t.wtvdev.com/api/c_s3_images:get/0"
```

**响应示例:**

```json
{
  "data": {
    "id": 0,
    "title": "1-1",
    "filename": "1-1-ilw3r5.jpg",
    "url": "https://minio.w.wtvdev.com/noco/cui/1-1-ilw3r5.jpg",
    // ... 其他字段同上
  }
}
```

---

### 3. 创建图片 (Create)

**端点:** `POST /api/c_s3_images:create`

**请求体 (JSON):**

```typescript
interface CreateImageRequest {
  title?: string;           // 标题
  filename?: string;        // 文件名
  size?: number;           // 文件大小
  mimetype?: string;       // MIME 类型
  url?: string;            // 图片 URL
  catalog?: string;        // 分类
  width?: number;          // 宽度
  height?: number;         // 高度
  meta?: object;           // 元数据
  meta_json?: object;      // JSON 元数据
}
```

**请求示例:**

```bash
curl -X POST \
  -H "Authorization: Bearer {token}" \
  -H "Content-Type: application/json" \
  -d '{"title":"Test Image","filename":"test.jpg"}' \
  "https://noco.ai-t.wtvdev.com/api/c_s3_images:create"
```

**响应示例:**

```json
{
  "data": {
    "id": 190647,
    "title": "Test Image",
    "filename": "test.jpg",
    "url": "https://s30.ai-r.wtvdev.com/noco/test.jpg",
    "preview": "https://s30.ai-r.wtvdev.com/noco/test.jpg",
    "createdAt": "2026-01-04T08:13:09.352Z",
    "updatedAt": "2026-01-04T08:13:09.358Z",
    "storageId": 3,
    "createdById": 1,
    "updatedById": 1,
    // ... 其他字段
  }
}
```

---

### 4. 更新图片 (Update)

**端点:** `POST /api/c_s3_images:update/{id}`

**路径参数:**

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `id` | number | 是 | 图片 ID |

**请求体 (JSON):**

```typescript
interface UpdateImageRequest {
  title?: string;        // 更新标题
  catalog?: string;      // 更新分类
  meta?: object;         // 更新元数据
  // ... 其他可更新字段
}
```

**请求示例:**

```bash
curl -X POST \
  -H "Authorization: Bearer {token}" \
  -H "Content-Type: application/json" \
  -d '{"title":"Updated Test Image"}' \
  "https://noco.ai-t.wtvdev.com/api/c_s3_images:update/190647"
```

**响应示例:**

```json
{
  "data": [
    {
      "id": 190647,
      "title": "Updated Test Image",
      "updatedAt": "2026-01-04T08:13:15.024Z",
      // ... 其他字段
    }
  ]
}
```

---

### 5. 删除图片 (Destroy)

**端点:** `POST /api/c_s3_images:destroy/{id}`

**路径参数:**

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `id` | number | 是 | 图片 ID |

**请求示例:**

```bash
curl -X POST \
  -H "Authorization: Bearer {token}" \
  "https://noco.ai-t.wtvdev.com/api/c_s3_images:destroy/190647"
```

**响应示例:**

```json
{
  "data": 1
}
```

---

## TypeScript 类型定义

```typescript
// 图片数据模型
interface PicsImage {
  id: number;
  title: string | null;
  filename: string | null;
  extname: string | null;
  size: number | null;
  mimetype: string | null;
  path: string | null;
  url: string | null;
  preview: string | null;
  width: number | null;
  height: number | null;
  md5: string | null;
  meta: Record<string, any>;
  meta_json: Record<string, any> | null;
  storageId: number;
  image_seq_id: string | null;
  image_fk: string | null;
  catalog: string | null;
  is_thumb: boolean | null;
  has_alpha: boolean | null;
  createdAt: string;
  updatedAt: string;
  createdById: number;
  updatedById: number;
}

// 列表响应
interface PicsListResponse {
  data: PicsImage[];
  meta: {
    count: number;      // 总记录数
    page: number;       // 当前页码
    pageSize: number;   // 每页数量
    totalPage: number;  // 总页数
  };
}

// 获取单个响应
interface PicsGetResponse {
  data: PicsImage;
}

// 创建请求
interface PicsCreateRequest {
  title?: string;
  filename?: string;
  size?: number;
  mimetype?: string;
  catalog?: string;
  width?: number;
  height?: number;
  meta?: Record<string, any>;
  meta_json?: Record<string, any>;
}

// 更新请求
interface PicsUpdateRequest {
  title?: string;
  catalog?: string;
  meta?: Record<string, any>;
  meta_json?: Record<string, any>;
}

// API 客户端接口
interface NocobasePicsAPI {
  // 获取图片列表
  getImages(params?: {
    page?: number;
    pageSize?: number;
    filter?: Record<string, any>;
    sort?: string;
  }): Promise<PicsListResponse>;

  // 获取单张图片
  getImage(id: number): Promise<PicsGetResponse>;

  // 创建图片记录
  createImage(data: PicsCreateRequest): Promise<PicsGetResponse>;

  // 更新图片
  updateImage(id: number, data: PicsUpdateRequest): Promise<{ data: PicsImage[] }>;

  // 删除图片
  deleteImage(id: number): Promise<{ data: number }>;
}
```

---

## 使用示例

### JavaScript/TypeScript 客户端

```typescript
const BASE_URL = 'https://noco.ai-t.wtvdev.com/api';
const TOKEN = 'your-token-here';

class PicsClient {
  private headers = {
    'Authorization': `Bearer ${TOKEN}`,
    'Content-Type': 'application/json',
  };

  async getImages(page = 1, pageSize = 20) {
    const response = await fetch(
      `${BASE_URL}/c_s3_images:list?page=${page}&pageSize=${pageSize}`,
      { headers: this.headers }
    );
    return response.json();
  }

  async getImage(id: number) {
    const response = await fetch(
      `${BASE_URL}/c_s3_images:get/${id}`,
      { headers: this.headers }
    );
    return response.json();
  }

  async createImage(data: PicsCreateRequest) {
    const response = await fetch(`${BASE_URL}/c_s3_images:create`, {
      method: 'POST',
      headers: this.headers,
      body: JSON.stringify(data),
    });
    return response.json();
  }

  async updateImage(id: number, data: PicsUpdateRequest) {
    const response = await fetch(`${BASE_URL}/c_s3_images:update/${id}`, {
      method: 'POST',
      headers: this.headers,
      body: JSON.stringify(data),
    });
    return response.json();
  }

  async deleteImage(id: number) {
    const response = await fetch(`${BASE_URL}/c_s3_images:destroy/${id}`, {
      method: 'POST',
      headers: this.headers,
    });
    return response.json();
  }
}

// 使用示例
const client = new PicsClient();

// 获取图片列表
const images = await client.getImages(1, 20);
console.log(`Total: ${images.meta.count} images`);

// 创建新图片
const newImage = await client.createImage({
  title: 'My Image',
  filename: 'my-image.jpg'
});
```

---

## 注意事项

1. **Token 过期**: 测试用 Token 有过期时间 (`exp: 1767599282`)，过期后需要重新获取

2. **CORS**: 在浏览器环境中直接调用可能会遇到 CORS 限制，需要通过 Background Service Worker 中转

3. **图片上传**: 创建图片记录时，实际的图片文件上传需要通过 NocoBase 的附件上传接口处理，本文档仅描述记录的创建

4. **筛选格式**: `filter` 参数需要 URL 编码，例如 `{"title":"test"}` 应编码为 `%7B%22title%22%3A%22test%22%7D`

5. **排序**: `sort` 参数使用 `-` 前缀表示降序，如 `-createdAt` 表示按创建时间倒序

---

## 参考资源

- [NocoBase API 文档 (英文)](https://docs.nocobase.com/handbook/api-doc/)
- [NocoBase API 文档 (中文)](https://docs-cn.nocobase.com/handbook/api-doc)
- [NocoBase GitHub](https://github.com/nocobase/nocobase)
