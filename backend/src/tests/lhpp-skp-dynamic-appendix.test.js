import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { detectSkpImageType, getLhppSkpAppendixPaths } from '../services/lhpp-skp.js';
import { generateLhppPdfBuffer } from '../services/pdf-generator.js';
import { generateLhppDocxBuffer } from '../services/docx-generator.js';

// Minimal valid 1x1 PNG & 1x1 JPEG buffers (distinct bytes so we can verify embedding)
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);

const TINY_JPG = Buffer.from(
  '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=',
  'base64'
);

describe('LHPP dynamic SKP appendix (Opsi B)', () => {
  let tmpDir;
  let customJpgPath;
  let customPngPath;
  let fakePdfPath;

  beforeAll(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'urd-skp-optb-'));
    customJpgPath = path.join(tmpDir, 'custom-expert-skp.jpg');
    customPngPath = path.join(tmpDir, 'custom-expert-skp.png');
    fakePdfPath = path.join(tmpDir, 'custom-expert-skp.pdf');
    fs.writeFileSync(customJpgPath, TINY_JPG);
    fs.writeFileSync(customPngPath, TINY_PNG);
    fs.writeFileSync(fakePdfPath, Buffer.from('%PDF-1.4\n%fake\n'));
  });

  afterAll(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('detects image types safely and rejects non-image PDFs', () => {
    expect(detectSkpImageType(customJpgPath)).toBe('jpg');
    expect(detectSkpImageType(customPngPath)).toBe('png');
    expect(detectSkpImageType(fakePdfPath)).toBeNull();
    expect(detectSkpImageType(path.join(tmpDir, 'missing.jpg'))).toBeNull();
  });

  it('replaces expert-appointment with custom JPG/PNG while keeping company-appointment', () => {
    const defaultPaths = getLhppSkpAppendixPaths('PAA');
    expect(defaultPaths).toHaveLength(2);
    expect(defaultPaths[0]).toMatch(/company-appointment\.jpg$/);
    expect(defaultPaths[1]).toMatch(/expert-appointment\.jpg$/);

    const customPaths = getLhppSkpAppendixPaths('PAA', { expertSkpImagePath: customJpgPath });
    expect(customPaths).toEqual([defaultPaths[0], customJpgPath]);

    // Fallback ke bawaan bidang bila bukan JPG/PNG
    const fallbackPaths = getLhppSkpAppendixPaths('PAA', { expertSkpImagePath: fakePdfPath });
    expect(fallbackPaths).toEqual(defaultPaths);

    // Bidang tanpa manifest tetap melampirkan SKP Ahli K3 kustom
    expect(getLhppSkpAppendixPaths('LE', { expertSkpImagePath: customPngPath })).toEqual([customPngPath]);
    expect(getLhppSkpAppendixPaths('LE')).toEqual([]);
  });

  it('embeds custom expert SKP image (PNG & JPG) into generated LHPP PDF and DOCX', async () => {
    // 1. PDF dengan SKP JPG kustom
    const pdfBuf = await generateLhppPdfBuffer({
      category_code: 'PAA',
      expert_skp_file_path: customJpgPath,
      results: [],
      findings: [],
      photos: []
    });
    expect(pdfBuf.includes(TINY_JPG)).toBe(true);

    // 2. DOCX non-forklift (Overhead Crane) dengan SKP PNG kustom
    const craneDocx = await generateLhppDocxBuffer({
      lhpp_no: 'DRAF',
      category_code: 'PAA',
      category_name: 'Pesawat Angkat dan Angkut',
      object_name: 'Overhead Crane',
      client_name: 'PT Uji SKP',
      expert_skp_file_path: customPngPath,
      results: [],
      findings: [],
      photos: []
    });
    const craneZip = await JSZip.loadAsync(craneDocx);
    const mediaEntries = Object.keys(craneZip.files).filter(
      (k) => k.startsWith('word/media/') && !craneZip.files[k].dir
    );
    let foundCustomPng = false;
    for (const key of mediaEntries) {
      const mb = await craneZip.file(key).async('nodebuffer');
      if (mb.equals(TINY_PNG)) foundCustomPng = true;
    }
    expect(foundCustomPng).toBe(true);

    // 3. DOCX Forklift dengan SKP PNG kustom
    const forkliftDocx = await generateLhppDocxBuffer({
      lhpp_no: 'DRAF',
      category_code: 'PAA',
      category_name: 'Pesawat Angkat dan Angkut',
      object_name: 'Forklift',
      client_name: 'PT Uji SKP',
      expert_skp_file_path: customPngPath,
      results: [],
      findings: [],
      photos: []
    });
    const flZip = await JSZip.loadAsync(forkliftDocx);
    const flMedia = Object.keys(flZip.files).filter(
      (k) => k.startsWith('word/media/') && !flZip.files[k].dir
    );
    let foundFlCustomPng = false;
    for (const key of flMedia) {
      const mb = await flZip.file(key).async('nodebuffer');
      if (mb.equals(TINY_PNG)) foundFlCustomPng = true;
    }
    expect(foundFlCustomPng).toBe(true);
  });
});
