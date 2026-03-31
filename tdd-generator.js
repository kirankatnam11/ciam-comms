'use strict';

/**
 * tdd-generator.js
 *
 * Converts a structured TDD JSON object (produced by GPT-4 in /api/tdd) into
 * a professionally formatted Word document (.docx) and returns it as a Buffer.
 *
 * Zero external dependencies beyond the `docx` npm package.
 *
 * Usage:
 *   const { generateTDD } = require('./tdd-generator');
 *   const buffer = await generateTDD(tddJson);   // returns Buffer
 */

const {
  Document,
  Paragraph,
  TextRun,
  HeadingLevel,
  Table,
  TableRow,
  TableCell,
  WidthType,
  AlignmentType,
  ShadingType,
  BorderStyle,
  Footer,
  PageNumber,
  TabStopType,
  LevelFormat,
  Packer,
} = require('docx');

// US Letter (12240 × 15840 DXA) minus 1-inch margins on each side
const TEXT_WIDTH = 9360; // 12240 - 1440 - 1440

// ── Border helpers ───────────────────────────────────────────────────────────
const NO_BORDER  = { style: BorderStyle.NONE, size: 0, color: 'auto' };
const NO_BORDERS = { top: NO_BORDER, bottom: NO_BORDER, left: NO_BORDER, right: NO_BORDER };
const NO_TABLE_BORDERS = {
  ...NO_BORDERS,
  insideHorizontal: NO_BORDER,
  insideVertical:   NO_BORDER,
};

// ── Run / paragraph helpers ──────────────────────────────────────────────────
function run(text, opts = {}) {
  return new TextRun({ text, font: 'Arial', size: 22, color: '404040', ...opts });
}

function bodyPara(text) {
  return new Paragraph({
    spacing: { line: 276, lineRule: 'auto' },
    children: [run(text)],
  });
}

function bulletPara(text, level = 0) {
  return new Paragraph({
    numbering: { reference: 'bullets', level },
    children: [run(text)],
  });
}

// ── Metadata table row (cover block) ────────────────────────────────────────
function metaRow(label, value) {
  return new TableRow({
    children: [
      new TableCell({
        width:   { size: 1800, type: WidthType.DXA },
        borders: NO_BORDERS,
        shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'F2F2F2' },
        children: [new Paragraph({ children: [run(label, { bold: true, size: 20 })] })],
      }),
      new TableCell({
        width:   { size: 7560, type: WidthType.DXA },
        borders: NO_BORDERS,
        children: [new Paragraph({ children: [run(value || '', { size: 20 })] })],
      }),
    ],
  });
}

// ── Mermaid diagram → styled code block ─────────────────────────────────────
function mermaidBlock(diagram) {
  const paras = [];

  // Bold label: "Diagram: <title>"
  paras.push(new Paragraph({
    spacing: { before: 200, after: 60 },
    children: [run(`Diagram: ${diagram.title}`, { bold: true })],
  }));

  // Italicised render note
  paras.push(new Paragraph({
    spacing: { after: 60 },
    children: [run('[ Mermaid source — render at https://mermaid.live ]', {
      italics: true, size: 18, color: '7070A0',
    })],
  }));

  // One paragraph per line of Mermaid source — never \n inside TextRun
  const lines = (diagram.mermaid || '').split('\n');
  for (const line of lines) {
    paras.push(new Paragraph({
      spacing: { before: 0, after: 0 },
      shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'F5F5F5' },
      children: [new TextRun({ text: line || ' ', font: 'Courier New', size: 18, color: '333333' })],
    }));
  }

  // Trailing spacer after the code block
  paras.push(new Paragraph({ spacing: { after: 160 }, children: [] }));

  return paras;
}

// ── Main export ──────────────────────────────────────────────────────────────
async function generateTDD(tdd) {
  const {
    title    = 'Untitled',
    version  = '1.0',
    date     = new Date().toISOString().split('T')[0],
    author   = 'CIAM Architecture Team',
    sections = [],
  } = tdd;
  const status = tdd.status || 'Draft';

  // ── Cover block ──────────────────────────────────────────────────────────
  const cover = [
    // Document title — large, dark navy
    new Paragraph({
      spacing: { before: 0, after: 120 },
      children: [new TextRun({ text: title, font: 'Arial', size: 64, bold: true, color: '1F4E79' })],
    }),
    // Subtitle — blue
    new Paragraph({
      spacing: { after: 320 },
      children: [new TextRun({ text: 'Technical Design Document', font: 'Arial', size: 28, color: '2E75B6' })],
    }),
    // Metadata table — no borders, shaded label column
    new Table({
      width:          { size: TEXT_WIDTH, type: WidthType.DXA },
      columnWidths:   [1800, 7560],              // sum = 9360 = TEXT_WIDTH
      borders:        NO_TABLE_BORDERS,
      rows: [
        metaRow('Version', version),
        metaRow('Date',    date),
        metaRow('Author',  author),
        metaRow('Status',  status),
      ],
    }),
    // Spacer before first section
    new Paragraph({ spacing: { after: 480 }, children: [] }),
  ];

  // ── Sections ─────────────────────────────────────────────────────────────
  const body = [];

  for (const sec of sections) {
    // Heading 1
    body.push(new Paragraph({
      heading: HeadingLevel.HEADING_1,
      children: [new TextRun({
        text: `${sec.number}  ${sec.heading}`,
        font: 'Arial', size: 28, bold: true, color: '1F4E79',
      })],
    }));

    // Section content paragraph
    if (sec.content) body.push(bodyPara(sec.content));

    // Section flat bullets
    for (const b of (sec.bullets || [])) body.push(bulletPara(b, 0));

    // Subsections
    for (const sub of (sec.subsections || [])) {
      body.push(new Paragraph({
        heading: HeadingLevel.HEADING_2,
        children: [new TextRun({
          text: `${sub.number}  ${sub.heading}`,
          font: 'Arial', size: 24, bold: true, color: '2E75B6',
        })],
      }));
      if (sub.content) body.push(bodyPara(sub.content));
      for (const b of (sub.bullets || [])) body.push(bulletPara(b, 0));
    }

    // Diagrams (Mermaid rendered as styled code blocks)
    for (const diagram of (sec.diagrams || [])) {
      body.push(...mermaidBlock(diagram));
    }
  }

  // ── Assemble document ────────────────────────────────────────────────────
  const doc = new Document({

    // Bullet numbering — two levels, no unicode chars in TextRun
    numbering: {
      config: [{
        reference: 'bullets',
        levels: [
          {
            level:     0,
            format:    LevelFormat.BULLET,
            text:      '\u2022',            // •
            alignment: AlignmentType.LEFT,
            style: { paragraph: { indent: { left: 720,  hanging: 360 } } },
          },
          {
            level:     1,
            format:    LevelFormat.BULLET,
            text:      '\u25E6',            // ◦
            alignment: AlignmentType.LEFT,
            style: { paragraph: { indent: { left: 1080, hanging: 360 } } },
          },
        ],
      }],
    },

    // Override built-in heading styles
    styles: {
      paragraphStyles: [
        {
          id:          'Heading1',
          name:        'Heading 1',
          basedOn:     'Normal',
          next:        'Normal',
          quickFormat: true,
          run: { font: 'Arial', size: 28, bold: true, color: '1F4E79' },
          paragraph: {
            spacing:      { before: 320, after: 160 },
            outlineLevel: 0,                          // required for TOC compatibility
            border: {
              bottom: { color: '2E75B6', space: 1, style: BorderStyle.SINGLE, size: 6 },
            },
          },
        },
        {
          id:          'Heading2',
          name:        'Heading 2',
          basedOn:     'Normal',
          next:        'Normal',
          quickFormat: true,
          run: { font: 'Arial', size: 24, bold: true, color: '2E75B6' },
          paragraph: {
            spacing:      { before: 240, after: 120 },
            outlineLevel: 1,                          // required for TOC compatibility
          },
        },
      ],
    },

    sections: [{
      properties: {
        page: {
          size:   { width: 12240, height: 15840 },    // US Letter in DXA
          margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 }, // 1-inch all sides
        },
      },

      // Footer: "<title> — TDD v<version>" left, page number right via tab stop
      footers: {
        default: new Footer({
          children: [
            new Paragraph({
              tabStops: [{ type: TabStopType.RIGHT, position: TEXT_WIDTH }],
              children: [
                new TextRun({ text: `${title} — TDD v${version}`, font: 'Arial', size: 18, color: '808080' }),
                new TextRun({ text: '\t',                          font: 'Arial', size: 18 }),
                new TextRun({ children: [PageNumber.CURRENT],      font: 'Arial', size: 18, color: '808080' }),
              ],
            }),
          ],
        }),
      },

      children: [...cover, ...body],
    }],
  });

  return Packer.toBuffer(doc);
}

module.exports = { generateTDD };
