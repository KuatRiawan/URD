export function responseFilename(response, fallback) {
  const disposition = response.headers?.['content-disposition'] || '';
  const encoded = disposition.match(/filename\*\s*=\s*UTF-8''([^;]+)/i)?.[1];
  if (encoded) {
    try {
      return decodeURIComponent(encoded);
    } catch {
      // Fall back to the ASCII name.
    }
  }
  return disposition.match(/filename\s*=\s*"([^"]+)"/i)?.[1] || fallback;
}
