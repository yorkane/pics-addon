# PICS API Documentation - c_s3_images Collection

## Base URL
```
https://noco.ai-t.wtvdev.com/api
```

## Authentication
All requests require Bearer token authentication:
```
Authorization: Bearer <your-api-key>
```

Default API key: `sk-token`

---

## Data Model: c_s3_images

### Fields

| Field | Type | Description | ReadOnly |
|-------|------|-------------|----------|
| `id` | int64 | Primary key | Yes |
| `title` | string | Image title / prompt | No |
| `filename` | string | Original filename | No |
| `extname` | string | File extension | No |
| `size` | string | File size in bytes | No |
| `mimetype` | string | MIME type (e.g., image/jpeg) | No |
| `path` | string | S3 storage path | No |
| `url` | string | Full image URL | No |
| `preview` | string | Thumbnail/preview URL | No |
| `meta` | string | Metadata (JSON string) | No |
| `md5` | string | MD5 hash | No |
| `image_fk` | int64 | Foreign key reference | No |
| `image_seq_id` | int64 | Image sequence ID | No |
| `catalog` | string | Catalog/category (e.g., 'comfyui', 'upload') | No |
| `width` | int64 | Image width in pixels | No |
| `height` | int64 | Image height in pixels | No |
| `is_thumb` | string | Is thumbnail flag | No |
| `has_alpha` | string | Has transparency flag | No |
| `meta_json` | string | Extended metadata JSON | No |
| `createdAt` | datetime | Creation timestamp | Yes |
| `updatedAt` | datetime | Last update timestamp | Yes |
| `createdById` | int64 | Creator user ID | Yes |
| `updatedById` | int64 | Updater user ID | Yes |

### Example Response
```json
{
  "id": 12345,
  "title": "A beautiful sunset",
  "filename": "sunset.jpg",
  "extname": ".jpg",
  "size": "245678",
  "mimetype": "image/jpeg",
  "path": "/image/86/b6/12/990b61eee4f9d722025a7f8447.webp",
  "url": "https://s30.ai-r.wtvdev.com/noco/image/86/b6/12/990b61eee4f9d722025a7f8447.webp",
  "preview": "https://s30.ai-r.wtvdev.com/noco/image/thumb/86b612990b61eee4f9d722025a7f8447.webp",
  "meta": "{}",
  "catalog": "comfyui",
  "width": 1920,
  "height": 1080,
  "createdAt": "2024-01-09T12:00:00Z",
  "updatedAt": "2024-01-09T12:00:00Z",
  "createdById": 1,
  "updatedById": 1
}
```

---

## API Endpoints

### 1. List Images (GET /c_s3_images:list)

Returns a paginated list of images with filtering and sorting support.

**Endpoint:**
```
GET /api/c_s3_images:list
```

**Query Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `page` | integer | No | Page number (default: 1) |
| `pageSize` | integer | No | Items per page (default: 20) |
| `filter` | object | No | Filter conditions (JSON) |
| `sort[]` | string | No | Sort field(s), prefix with `-` for descending |
| `fields` | string | No | Fields to include |
| `appends` | string | No | Related fields to include |
| `except` | string | No | Fields to exclude |

**Filter Examples:**

```json
// Filter by catalog
{
  "filter": {
    "$and": [
      { "catalog": { "$eq": "comfyui" } }
    ]
  }
}

// Search by title (partial match)
{
  "filter": {
    "$and": [
      { "catalog": { "$eq": "comfyui" } },
      { "title": { "$includes": "sunset" } }
    ]
  }
}

// Multiple conditions
{
  "filter": {
    "$and": [
      { "catalog": { "$eq": "upload" } },
      { "width": { "$gte": 1920 } }
    ]
  }
}
```

**Sort Examples:**
```
?sort[]=-id           // Descending by ID
?sort[]=createdAt     // Ascending by creation date
?sort[]=-id,createdAt // Multiple sorts
```

**Response:**
```json
{
  "data": [
    {
      "id": 12345,
      "title": "A beautiful sunset",
      ...
    }
  ],
  "meta": {
    "count": 150,
    "page": 1,
    "pageSize": 20,
    "totalPage": 8
  }
}
```

**Example Request:**
```bash
curl -X GET \
  'https://noco.ai-t.wtvdev.com/api/c_s3_images:list?page=1&pageSize=20&sort[]=-id' \
  -H 'Authorization: Bearer sk-token'
```

---

### 2. Get Single Image (GET /c_s3_images:get)

Retrieves a single image by ID.

**Endpoint:**
```
GET /api/c_s3_images:get
```

**Query Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `filterByTk` | integer | Yes | Image ID |

**Response:**
```json
{
  "data": {
    "id": 12345,
    "title": "A beautiful sunset",
    ...
  }
}
```

**Example Request:**
```bash
curl -X GET \
  'https://noco.ai-t.wtvdev.com/api/c_s3_images:get?filterByTk=12345' \
  -H 'Authorization: Bearer sk-token'
```

---

### 3. Create Image (POST /c_s3_images:create)

Creates a new image record. Note: For actual file uploads, use the S3 webhook endpoint.

**Endpoint:**
```
POST /api/c_s3_images:create
```

**Request Body:**
```json
{
  "title": "My New Image",
  "filename": "image.jpg",
  "catalog": "upload",
  "url": "https://...",
  "preview": "https://...",
  "width": 1920,
  "height": 1080,
  "meta": "{}"
}
```

**Response:**
```json
{
  "data": {
    "id": 12346,
    "title": "My New Image",
    "createdAt": "2024-01-09T12:00:00Z",
    ...
  }
}
```

**Example Request:**
```bash
curl -X POST \
  'https://noco.ai-t.wtvdev.com/api/c_s3_images:create' \
  -H 'Authorization: Bearer sk-token' \
  -H 'Content-Type: application/json' \
  -d '{
    "title": "My New Image",
    "filename": "image.jpg",
    "catalog": "upload"
  }'
```

---

### 4. Update Image (POST /c_s3_images:update)

Updates an existing image record.

**Endpoint:**
```
POST /api/c_s3_images:update
```

**Query Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `filterByTk` | integer | Yes | Image ID to update |

**Request Body:**
```json
{
  "id": 12345,
  "title": "Updated Title",
  "catalog": "new-catalog",
  "meta": "{\"key\":\"value\"}"
}
```

**Response:**
```json
{
  "data": {
    "id": 12345,
    "title": "Updated Title",
    "updatedAt": "2024-01-09T12:30:00Z",
    ...
  }
}
```

**Example Request:**
```bash
curl -X POST \
  'https://noco.ai-t.wtvdev.com/api/c_s3_images:update?filterByTk=12345' \
  -H 'Authorization: Bearer sk-token' \
  -H 'Content-Type: application/json' \
  -d '{
    "id": 12345,
    "title": "Updated Title"
  }'
```

---

### 5. Delete Image (POST /c_s3_images:destroy)

Deletes an image record.

**Endpoint:**
```
POST /api/c_s3_images:destroy
```

**Query Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `filterByTk` | integer | Yes | Image ID to delete |

**Request Body:**
```json
{
  "id": 12345
}
```

**Response:**
```
200 OK
```

**Example Request:**
```bash
curl -X POST \
  'https://noco.ai-t.wtvdev.com/api/c_s3_images:destroy?filterByTk=12345' \
  -H 'Authorization: Bearer sk-token' \
  -H 'Content-Type: application/json' \
  -d '{"id": 12345}'
```

---

## File Upload (S3 Webhook)

For uploading actual image files, use the S3 webhook endpoint:

**Endpoint:**
```
POST https://s30.ai-r.wtvdev.com/webhook/noco-s30file
```

**Headers:**
```
x-notrans: 0
catalog: <catalog-name>
uploader: <uploader-name>
```

**Request Body:**
```
FormData with 'files' field containing the image file
```

**Example:**
```bash
curl -X POST \
  -F "files=@/path/to/image.jpg" \
  -H "x-notrans: 0" \
  -H "catalog: upload" \
  -H "uploader: my-app" \
  https://s30.ai-r.wtvdev.com/webhook/noco-s30file
```

**Response:**
```json
{
  "url": "/image/86/b6/12/990b61eee4f9d722025a7f8447.webp",
  "thumb": "/image/thumb/86b612990b61eee4f9d722025a7f8447.webp",
  "host": "https://s30.ai-r.wtvdev.com"
}
```

**Construct Full URLs:**
```
Full URL: {host}/{suffix}{url}
Thumbnail: {host}/{suffix}{thumb}

With default suffix 'noco':
https://s30.ai-r.wtvdev.com/noco/image/86/b6/12/990b61eee4f9d722025a7f8447.webp
```

---

## Common Filter Operators

| Operator | Description | Example |
|----------|-------------|---------|
| `$eq` | Equal | `{ "field": { "$eq": "value" } }` |
| `$ne` | Not equal | `{ "field": { "$ne": "value" } }` |
| `$gt` | Greater than | `{ "field": { "$gt": 100 } }` |
| `$gte` | Greater or equal | `{ "field": { "$gte": 100 } }` |
| `$lt` | Less than | `{ "field": { "$lt": 100 } }` |
| `$lte` | Less or equal | `{ "field": { "$lte": 100 } }` |
| `$includes` | Contains (string) | `{ "field": { "$includes": "text" } }` |
| `$between` | Between range | `{ "field": { "$between": [1, 100] } }` |
| `$and` | AND condition | `{ "$and": [...] }` |
| `$or` | OR condition | `{ "$or": [...] }` |

---

## Error Responses

All endpoints may return error responses:

```json
{
  "errors": [
    {
      "message": "Error description"
    }
  ]
}
```

**Common HTTP Status Codes:**
- `200` - Success
- `400` - Bad Request
- `401` - Unauthorized
- `403` - Forbidden
- `404` - Not Found
- `500` - Internal Server Error

---

## TypeScript Types

```typescript
interface C S3Image {
  id: number;
  title: string;
  filename: string;
  extname: string;
  size: string;
  mimetype: string;
  path: string;
  url: string;
  preview: string;
  meta: string;
  md5: string;
  image_fk: number;
  image_seq_id: number;
  catalog: string;
  width: number;
  height: number;
  is_thumb: string;
  has_alpha: string;
  meta_json: string;
  createdAt: string;
  updatedAt: string;
  createdById: number;
  updatedById: number;
}

interface C S3ImageForm {
  title?: string;
  filename?: string;
  catalog?: string;
  url?: string;
  preview?: string;
  width?: number;
  height?: number;
  meta?: string;
}

interface ListResponse {
  data: C S3Image[];
  meta: {
    count: number;
    page: number;
    pageSize: number;
    totalPage: number;
  };
}

interface GetResponse {
  data: C S3Image;
}
```

---

## Integration Notes

1. **Default Catalogs:**
   - `comfyui` - Images generated by ComfyUI
   - `upload` - User uploaded images
   - Custom catalogs can be created as needed

2. **Image URL Structure:**
   - Base URL: `https://s30.ai-r.wtvdev.com`
   - Path prefix (suffix): `/noco` (configurable)
   - Full format: `{base}/{suffix}{path}`

3. **Pagination:**
   - Default page size: 20
   - Maximum page size: 100 (configurable)
   - Use `meta.totalPage` for total pages

4. **Sorting:**
   - Prefix field with `-` for descending order
   - Multiple sort fields supported
   - Example: `sort[]=-id,createdAt`

5. **Rate Limiting:**
   - Check with API administrator for rate limits
   - Implement exponential backoff for retries
