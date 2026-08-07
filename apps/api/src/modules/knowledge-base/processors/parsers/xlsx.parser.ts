/**
 * XLSX parser — converts Excel workbook sheets to readable text.
 * Each sheet is rendered as: "Sheet: <name>\n<row1>\n<row2>..."
 * Each row is rendered as comma-separated cell values.
 */
import * as XLSX from 'xlsx';

export async function parseXlsx(buffer: Buffer): Promise<string> {
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const sections: string[] = [];

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    const rows: unknown[][] = XLSX.utils.sheet_to_json(sheet, {
      header: 1,
      defval: '',
      blankrows: false,
    });

    if (rows.length === 0) continue;

    const textRows = rows.map((row) =>
      (row as string[])
        .map((cell) => String(cell ?? '').trim())
        .filter(Boolean)
        .join(' | '),
    );

    sections.push(`Sheet: ${sheetName}\n${textRows.join('\n')}`);
  }

  return sections.join('\n\n').trim();
}
