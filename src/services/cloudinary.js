const CLOUD_NAME = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;
const UPLOAD_PRESET = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET;

export const isCloudinaryConfigured = Boolean(CLOUD_NAME && UPLOAD_PRESET);

export const MAX_FILE_MB = 20;

/**
 * Uploads a file straight from the browser to Cloudinary using an unsigned
 * upload preset. Returns { url, name, type, size }.
 */
export async function uploadFile(file, folder = 'pitching-evaluator', onProgress) {
  if (!isCloudinaryConfigured) {
    throw new Error('File upload is not set up yet. Add the Cloudinary keys to the .env file.');
  }
  if (file.size > MAX_FILE_MB * 1024 * 1024) {
    throw new Error(`File is too large. Maximum size is ${MAX_FILE_MB} MB.`);
  }

  const form = new FormData();
  form.append('file', file);
  form.append('upload_preset', UPLOAD_PRESET);
  form.append('folder', folder);

  const url = `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/auto/upload`;

  const result = await new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    xhr.upload.onprogress = (e) => {
      if (onProgress && e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      const body = JSON.parse(xhr.responseText || '{}');
      if (xhr.status >= 200 && xhr.status < 300) resolve(body);
      else reject(new Error(body?.error?.message || 'Upload failed. Please try again.'));
    };
    xhr.onerror = () => reject(new Error('Upload failed. Check your internet connection.'));
    xhr.send(form);
  });

  return {
    url: result.secure_url,
    name: file.name,
    type: result.resource_type,
    size: file.size,
  };
}
