import { describe, expect, it } from 'vitest';
import { Document, Packer, Paragraph, TextRun } from 'docx';
import JSZip from 'jszip';
import {
  inspectDocxTemplatePlaceholders,
  fillDocxTemplateBuffer
} from '../services/docx-template-filler.js';

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFElEQVR42mP8z8BQzwAEjDAGNgIAXAoEA8uL1gEAAAAASUVORK5CYII=',
  'base64'
);

describe('Custom DOCX Template Filler (Opsi 1)', () => {
  it('fills technical and item placeholders in the same paragraph without changing template text', async () => {
    const doc = new Document({ sections: [{ children: [
      new Paragraph({ children: [
        new TextRun('Unit {item_'),
        new TextRun('no} | PO {nomor_'),
        new TextRun('po} | {teknis_tegangan_sistem} | {teknis_belum_diisi}')
      ] })
    ] }] });
    const template = await Packer.toBuffer(doc);
    const scan = await inspectDocxTemplatePlaceholders(template);
    expect(scan.recognized).toEqual(['item_no', 'nomor_po', 'teknis_belum_diisi', 'teknis_tegangan_sistem']);
    const output = await fillDocxTemplateBuffer(template, {
      general_data: { item_no: 'UNIT-001' },
      po_number: 'PO-001',
      technical_data: { tegangan_sistem: '220 V & $&' }
    }, {}, {}, { formatDateIndo: () => '', addYear: () => '', resolveAttachmentBuffer: () => null });
    const xml = await (await JSZip.loadAsync(output)).file('word/document.xml').async('string');
    expect(xml.replace(/<[^>]+>/g, '')).toContain('Unit UNIT-001 | PO PO-001 | 220 V &amp; $&amp; | ');
    expect(xml).not.toContain('{teknis_');
  });

  it('scans split Word XML runs and fills text, signature, cover photo, and BAB VIII 2-column table', async () => {
    const tplDoc = new Document({
      sections: [
        {
          children: [
            new Paragraph({
              children: [
                new TextRun('LAPORAN INSTALASI LISTRIK TAHUN '),
                new TextRun('{'),
                new TextRun('tahun'),
                new TextRun('}')
              ]
            }),
            new Paragraph({
              children: [new TextRun('Pemilik: '), new TextRun('{pem'), new TextRun('ilik}')]
            }),
            new Paragraph({
              children: [new TextRun('Lokasi: {lokasi_unit} | Kapasitas: {kapasitas}')]
            }),
            new Paragraph({
              children: [new TextRun('Unknown tag test: {tag_typo_test}')]
            }),
            new Paragraph({ children: [new TextRun('{foto_cover}')] }),
            new Paragraph({ children: [new TextRun('{ttd_inspector}')] }),
            new Paragraph({ children: [new TextRun('{dokumentasi_foto}')] })
          ]
        }
      ]
    });

    const tplBuf = await Packer.toBuffer(tplDoc);

    // 1. Scan placeholders (including split runs)
    const scanned = await inspectDocxTemplatePlaceholders(tplBuf);
    expect(scanned.recognized).toEqual(
      expect.arrayContaining([
        'tahun',
        'pemilik',
        'lokasi_unit',
        'kapasitas',
        'foto_cover',
        'ttd_inspector',
        'dokumentasi_foto'
      ])
    );
    expect(scanned.unknown).toContain('tag_typo_test');

    // 2. Fill with real data + signature + 3 photos (tests odd-row handling in 2-col table)
    const filledBuf = await fillDocxTemplateBuffer(
      tplBuf,
      {
        client_name: 'PT Listrik Nusantara',
        install_location: 'Ruang Panel Utama Lt. 1',
        capacity: '500 kVA',
        inspection_date: '2027-02-15',
        inspector_name: 'Ir. Budi Santoso',
        inspector_signature_buffer: TINY_PNG,
        photos: [
          { caption: 'Cover Panel Utama', buffer: TINY_PNG },
          { caption: 'Pengukuran Grounding', buffer: TINY_PNG },
          { caption: 'Thermography Busbar', buffer: TINY_PNG }
        ]
      },
      {},
      { company_name: 'PT UPAYA RIKSA DAYA' },
      {
        formatDateIndo: (d) => String(d || ''),
        addYear: (d) => String(d || ''),
        resolveAttachmentBuffer: (x) => (Buffer.isBuffer(x) ? x : x?.buffer || null)
      }
    );

    // 3. Verify output DOCX XML structure & media
    const outZip = await JSZip.loadAsync(filledBuf);
    const outXml = await outZip.file('word/document.xml').async('string');
    const relsXml = await outZip.file('word/_rels/document.xml.rels').async('string');
    const ctXml = await outZip.file('[Content_Types].xml').async('string');
    const mediaFiles = Object.keys(outZip.files).filter(
      (k) => k.startsWith('word/media/') && !outZip.files[k].dir
    );

    expect(outXml).toContain('2027');
    expect(outXml).toContain('PT Listrik Nusantara');
    expect(outXml).toContain('Ruang Panel Utama Lt. 1');
    expect(outXml).toContain('500 kVA');
    expect(outXml).not.toMatch(
      /\{(pemilik|lokasi_unit|kapasitas|tahun|ttd_inspector|foto_cover|dokumentasi_foto)\}/
    );
    expect(outXml).toContain('<w:tbl>');
    expect(outXml).toContain('Cover Panel Utama');
    expect(outXml).toContain('Pengukuran Grounding');
    expect(outXml).toContain('Thermography Busbar');
    // 1 cover + 1 signature + 3 BAB VIII photos = 5 drawings & 5 media entries
    expect((outXml.match(/<w:drawing>/g) || []).length).toBe(5);
    expect(mediaFiles.length).toBe(5);
    expect(relsXml).toContain('relationships/image');
    expect(ctXml).toContain('Extension="png"');

    // 4. Verify OOXML tag balance (prevents docx-preview/Word "Unexpected closing tag w:r != w:t")
    expect(outXml).not.toContain('<w:t></w:r>');
    expect((outXml.match(/<w:t(?:\s|>)/g) || []).length).toBe((outXml.match(/<\/w:t>/g) || []).length);
    expect((outXml.match(/<w:r(?:\s|>)/g) || []).length).toBe((outXml.match(/<\/w:r>/g) || []).length);
  });

  it('keeps OOXML well-formed when image placeholders share a run with inline text', async () => {
    const tplDoc = new Document({
      sections: [
        {
          children: [
            new Paragraph({ children: [new TextRun('TTD: {ttd_inspector} (Sah)')] })
          ]
        }
      ]
    });
    const tplBuf = await Packer.toBuffer(tplDoc);
    const filledBuf = await fillDocxTemplateBuffer(
      tplBuf,
      { inspector_signature_buffer: TINY_PNG, photos: [] },
      {},
      {},
      {
        formatDateIndo: () => '',
        addYear: () => '',
        resolveAttachmentBuffer: (x) => (Buffer.isBuffer(x) ? x : null)
      }
    );
    const outZip = await JSZip.loadAsync(filledBuf);
    const outXml = await outZip.file('word/document.xml').async('string');
    expect(outXml).toContain('TTD: ');
    expect(outXml).toContain('<w:br/>');
    expect(outXml).toContain(' (Sah)');
    expect(outXml).toContain('<w:drawing>');
    expect((outXml.match(/<w:t(?:\s|>)/g) || []).length).toBe((outXml.match(/<\/w:t>/g) || []).length);
    expect((outXml.match(/<w:r(?:\s|>)/g) || []).length).toBe((outXml.match(/<\/w:r>/g) || []).length);
  });

  it('strips trailing orphan empty tables after {dokumentasi_foto} and never uses raw filename as caption', async () => {
    const { Table, TableRow, TableCell } = await import('docx');
    const emptyOrphanTable = new Table({
      rows: [
        new TableRow({
          children: [new TableCell({ children: [new Paragraph('')] }), new TableCell({ children: [new Paragraph('')] })]
        }),
        new TableRow({
          children: [new TableCell({ children: [new Paragraph(' ')] }), new TableCell({ children: [new Paragraph(' ')] })]
        })
      ]
    });
    const tplDoc = new Document({
      sections: [
        {
          children: [
            new Paragraph({ children: [new TextRun('DOKUMENTASI')] }),
            new Paragraph({ children: [new TextRun('{dokumentasi_foto}')] }),
            new Paragraph(''),
            emptyOrphanTable
          ]
        }
      ]
    });
    const tplBuf = await Packer.toBuffer(tplDoc);
    const filledBuf = await fillDocxTemplateBuffer(
      tplBuf,
      {
        photos: [
          { caption: '', original_name: 'IMG_20250814_102533.jpg', buffer: TINY_PNG },
          { caption: 'Tampak Keseluruhan', original_name: 'IMG_20250814_103206.jpg', buffer: TINY_PNG }
        ]
      },
      {},
      {},
      {
        formatDateIndo: () => '',
        addYear: () => '',
        resolveAttachmentBuffer: (x) => x?.buffer || null
      }
    );
    const outZip = await JSZip.loadAsync(filledBuf);
    const outXml = await outZip.file('word/document.xml').async('string');
    const tables = outXml.match(/<w:tbl[\s\S]*?<\/w:tbl>/g) || [];
    expect(tables.length).toBe(1);
    expect(outXml).toContain('Tampak Keseluruhan');
    expect(outXml).not.toContain('IMG_20250814_102533.jpg');
    expect(outXml).not.toContain('IMG_20250814_103206.jpg');
  });
});
