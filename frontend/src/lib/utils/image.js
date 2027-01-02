// Kompres foto lapangan agar unggahan cepat pada sinyal lemah.
// Berkas non-gambar atau gambar kecil dikembalikan apa adanya.
async function decodeImageSource(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { source: bitmap, width: bitmap.width, height: bitmap.height, cleanup: () => bitmap.close?.() };
    } catch {
      try {
        const bitmap = await createImageBitmap(file);
        return { source: bitmap, width: bitmap.width, height: bitmap.height, cleanup: () => bitmap.close?.() };
      } catch {
        // Fallback ke elemen Image jika createImageBitmap gagal di perangkat seluler tertentu
      }
    }
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({
        source: img,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        cleanup: () => URL.revokeObjectURL(url)
      });
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

export async function compressImage(file, { maxDimension = 1400, quality = 0.78 } = {}) {
  if (!file || !file.type?.startsWith('image/') || file.type === 'image/gif' || file.type === 'image/svg+xml') {
    return file;
  }
  const convertToJpeg = !['image/jpeg', 'image/png', 'image/webp'].includes(file.type);
  if (!convertToJpeg && file.size < 250 * 1024) return file;

  let decoded = null;
  try {
    decoded = await decodeImageSource(file);
    const scale = Math.min(1, maxDimension / Math.max(decoded.width, decoded.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(decoded.width * scale));
    canvas.height = Math.max(1, Math.round(decoded.height * scale));
    canvas.getContext('2d').drawImage(decoded.source, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (!blob || (!convertToJpeg && blob.size >= file.size)) return file;

    const baseName = file.name.replace(/\.[^.]+$/, '') || 'foto';
    return new File([blob], `${baseName}.jpg`, { type: 'image/jpeg', lastModified: Date.now() });
  } catch {
    return file;
  } finally {
    decoded?.cleanup?.();
  }
}

/**
 * Memutar foto (mis. 90 derajat searah jarum jam) agar foto lapangan yang miring/terbalik
 * tersimpan tegak secara permanen sebelum diunggah kembali ke server.
 */
export async function rotateImageFile(sourceBlobOrFile, degrees = 90, fileName = 'foto.jpg') {
  if (!sourceBlobOrFile) return null;
  const normalized = ((Number(degrees) % 360) + 360) % 360;
  const rad = (normalized * Math.PI) / 180;
  const swapSides = normalized === 90 || normalized === 270;

  let decoded = null;
  try {
    decoded = await decodeImageSource(sourceBlobOrFile);
    const canvas = document.createElement('canvas');
    canvas.width = swapSides ? Math.max(1, decoded.height) : Math.max(1, decoded.width);
    canvas.height = swapSides ? Math.max(1, decoded.width) : Math.max(1, decoded.height);

    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate(rad);
    ctx.drawImage(decoded.source, -decoded.width / 2, -decoded.height / 2, decoded.width, decoded.height);

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.88));
    if (!blob) return null;
    const baseName = String(fileName || 'foto').replace(/\.[^.]+$/, '') || 'foto';
    return new File([blob], `${baseName}.jpg`, { type: 'image/jpeg', lastModified: Date.now() });
  } catch {
    return null;
  } finally {
    decoded?.cleanup?.();
  }
}

/**
 * Memicu penyimpanan salinan foto yang baru diambil langsung dari kamera ke perangkat pengguna.
 * Di Android Chrome biasanya tersimpan ke Downloads/Galeri; di iOS Safari tersimpan ke Files/Downloads.
 * Dibungkus try/catch agar tidak pernah mengganggu proses unggah utama.
 */
export function saveCapturedFileToDevice(file) {
  if (!file || typeof document === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return false;
  }
  try {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
    const extMatch = String(file.name || '').match(/\.([a-zA-Z0-9]+)$/);
    const ext = extMatch ? extMatch[1].toLowerCase() : (file.type === 'image/png' ? 'png' : 'jpg');
    const downloadName = `URD_Foto_${stamp}.${ext}`;

    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = downloadName;
    link.rel = 'noopener';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // Abaikan jika sudah dilepas
      }
    }, 3000);
    return true;
  } catch {
    return false;
  }
}
