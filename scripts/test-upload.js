/**
 * Test script to verify fetching an image from a URL and uploading it to PICS
 * This simulates what the auto-upload feature does in the service worker
 */

// Using a publicly accessible test image
// Note: Google Images URLs require browser context/cookies to work
// In the extension's service worker, they will work because they inherit browser context
const TEST_IMAGE_URL = 'https://gips2.baidu.com/it/u=3093819921,829322739&fm=3028&app=3028&f=JPEG&fmt=auto?w=1024&h=1024';

const UPLOAD_URL = 'https://s30.ai-r.wtvdev.com/webhook/noco-s30file';

async function testUpload() {
  console.log('=== Starting Image Upload Test ===\n');
  console.log('Step 1: Fetching image from URL...');
  console.log('URL:', TEST_IMAGE_URL);

  try {
    // Step 1: Fetch the image (service workers can bypass CORS)
    const response = await fetch(TEST_IMAGE_URL);

    console.log('Response status:', response.status);
    console.log('Response headers:');
    response.headers.forEach((value, key) => {
      console.log(`  ${key}: ${value}`);
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch image: ${response.status} ${response.statusText}`);
    }

    console.log('\nStep 2: Converting to Blob...');

    // Step 2: Convert to Blob (in-memory, no disk write)
    const blob = await response.blob();

    console.log('Blob created successfully:');
    console.log('  Type:', blob.type);
    console.log('  Size:', blob.size, 'bytes');
    console.log('  Size (formatted):', (blob.size / 1024).toFixed(2), 'KB');

    console.log('\nStep 3: Creating FormData...');

    // Step 3: Create FormData with the file
    const formData = new FormData();
    const filename = `test-${Date.now()}.${blob.type.split('/')[1] || 'png'}`;
    const file = new File([blob], filename, { type: blob.type });

    console.log('File created:');
    console.log('  Name:', file.name);
    console.log('  Type:', file.type);
    console.log('  Size:', file.size, 'bytes');

    formData.append('files', file);

    console.log('\nStep 4: Uploading to PICS...');
    console.log('Upload URL:', UPLOAD_URL);

    // Step 4: Upload to PICS
    const uploadResponse = await fetch(UPLOAD_URL, {
      method: 'POST',
      headers: {
        'x-notrans': '0',
      },
      body: formData,
    });

    console.log('Upload response status:', uploadResponse.status);
    console.log('Upload response statusText:', uploadResponse.statusText);

    if (!uploadResponse.ok) {
      const errorText = await uploadResponse.text().catch(() => 'Unknown error');
      throw new Error(`Upload failed: ${uploadResponse.status} ${uploadResponse.statusText} - ${errorText}`);
    }

    console.log('\nStep 5: Parsing upload response...');

    const result = await uploadResponse.json();

    console.log('Upload successful!');
    console.log('Response:', JSON.stringify(result, null, 2));

    // Construct full URLs
    const host = result.host || 'https://s30.ai-r.wtvdev.com';
    const imageUrl = result.url ? `${host}${result.url}` : undefined;
    const thumbUrl = result.thumb ? `${host}${result.thumb}` : undefined;

    console.log('\n=== Upload Complete ===');
    console.log('Full Image URL:', imageUrl);
    console.log('Thumbnail URL:', thumbUrl);
    console.log('Original path:', result.url);
    console.log('Thumb path:', result.thumb);

    // Verify the image is accessible
    if (imageUrl) {
      console.log('\nStep 6: Verifying uploaded image...');
      const verifyResponse = await fetch(imageUrl);
      console.log('Verification status:', verifyResponse.status);
      if (verifyResponse.ok) {
        console.log('✓ Image is accessible!');
      } else {
        console.log('✗ Image verification failed');
      }
    }
  } catch (error) {
    console.error('\n=== Test Failed ===');
    console.error('Error:', error.message);
    console.error('Stack:', error.stack);
    process.exit(1);
  }
}

// Run the test
testUpload()
  .then(() => {
    console.log('\n✓ Test completed successfully');
    process.exit(0);
  })
  .catch((error) => {
    console.error('\n✗ Test failed with error:', error);
    process.exit(1);
  });
