// Client-side image compression and server media upload helper
// Keeps localStorage lean by replacing multi-MB base64 data URLs with /api/media/<id> URLs.

export function compressImageToDataUrl(
  file: File,
  maxDim: number = 1024,
  quality: number = 0.78
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const rawDataUrl = event.target?.result as string;
      if (!rawDataUrl) {
        reject(new Error('Empty image data'));
        return;
      }
      if (file.type === 'image/gif' || file.size <= 140 * 1024) {
        resolve(rawDataUrl);
        return;
      }
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawDataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL('image/jpeg', quality);
        resolve(compressed || rawDataUrl);
      };
      img.onerror = () => resolve(rawDataUrl);
      img.src = rawDataUrl;
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const res = ev.target?.result as string;
      if (res) resolve(res);
      else reject(new Error('Empty file data'));
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

export async function uploadDataUrlToServer(
  dataUrl: string,
  filename?: string,
  publicUpload = false,
  strict = false
): Promise<string> {
  if (!publicUpload || !dataUrl || !dataUrl.startsWith('data:')) return dataUrl;
  try {
    const response = await fetch('/api/media', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dataUrl, filename })
    });
    if (response.ok) {
      const payload = (await response.json()) as { url?: string };
      if (payload?.url) {
        return payload.url;
      }
    }
    if (strict) {
      const payload = (await response.json().catch(() => ({}))) as { error?: string };
      throw new Error(payload?.error || 'Upload failed. Please try again.');
    }
  } catch (err) {
    if (strict) throw err;
    // Fall back to compressed/inline dataUrl if upload fails
  }
  return dataUrl;
}

export async function processAndUploadMediaFile(
  file: File,
  options?: { maxDim?: number; quality?: number; publicUpload?: boolean; strict?: boolean }
): Promise<string> {
  const maxDim = options?.maxDim ?? 1024;
  const quality = options?.quality ?? 0.78;
  const dataUrl = file.type.startsWith('image/')
    ? await compressImageToDataUrl(file, maxDim, quality)
    : await readFileAsDataUrl(file);
  return uploadDataUrlToServer(dataUrl, file.name, options?.publicUpload === true, options?.strict === true);
}
