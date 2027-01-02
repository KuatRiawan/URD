import { afterEach, describe, expect, it, vi } from 'vitest';
import { rotateImageFile, saveCapturedFileToDevice } from './image.js';

describe('image utils', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('rotateImageFile swaps dimensions for 90 degree rotation and returns a JPEG File', async () => {
    const fakeBitmap = { width: 400, height: 200, close: vi.fn() };
    const origCreateImageBitmap = globalThis.createImageBitmap;
    globalThis.createImageBitmap = vi.fn().mockResolvedValue(fakeBitmap);

    let capturedCanvas = null;
    const origCreateElement = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tag) => {
      const el = origCreateElement(tag);
      if (tag === 'canvas') {
        capturedCanvas = el;
        el.getContext = vi.fn(() => ({
          translate: vi.fn(),
          rotate: vi.fn(),
          drawImage: vi.fn()
        }));
        el.toBlob = vi.fn((cb) => cb(new Blob(['fake-jpeg'], { type: 'image/jpeg' })));
      }
      return el;
    });

    try {
      const input = new File(['raw'], 'sample.png', { type: 'image/png' });
      const result = await rotateImageFile(input, 90, 'sample.png');
      expect(result).toBeInstanceOf(File);
      expect(result.type).toBe('image/jpeg');
      expect(result.name).toBe('sample.jpg');
      expect(capturedCanvas.width).toBe(200);
      expect(capturedCanvas.height).toBe(400);
      expect(fakeBitmap.close).toHaveBeenCalledTimes(1);
    } finally {
      globalThis.createImageBitmap = origCreateImageBitmap;
    }
  });

  it('saveCapturedFileToDevice triggers download anchor with URD_Foto filename', () => {
    const createObjectURL = vi.fn(() => 'blob:mock-url');
    const revokeObjectURL = vi.fn();
    const origCreateObjectURL = URL.createObjectURL;
    const origRevokeObjectURL = URL.revokeObjectURL;
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = revokeObjectURL;

    let clicked = false;
    let downloadAttr = '';
    const origCreateElement = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tag) => {
      const el = origCreateElement(tag);
      if (tag === 'a') {
        el.click = vi.fn(() => {
          clicked = true;
          downloadAttr = el.download;
        });
      }
      return el;
    });

    try {
      const file = new File(['img'], 'camera.jpg', { type: 'image/jpeg' });
      const ok = saveCapturedFileToDevice(file);
      expect(ok).toBe(true);
      expect(createObjectURL).toHaveBeenCalledWith(file);
      expect(clicked).toBe(true);
      expect(downloadAttr).toMatch(/^URD_Foto_\d{8}_\d{6}\.jpg$/);
    } finally {
      URL.createObjectURL = origCreateObjectURL;
      URL.revokeObjectURL = origRevokeObjectURL;
    }
  });
});
