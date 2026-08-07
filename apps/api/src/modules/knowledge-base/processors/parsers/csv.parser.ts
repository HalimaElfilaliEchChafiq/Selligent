/**
 * CSV parser — converts CSV buffer to plain text rows using csv-parser.
 * Each row is rendered as "field1 | field2 | field3".
 * The first row (header) is preserved to provide column context.
 */
import { Readable } from 'stream';
import csvParser from 'csv-parser';

export async function parseCsv(buffer: Buffer): Promise<string> {
  return new Promise((resolve, reject) => {
    const rows: string[] = [];
    let headers: string[] | null = null;

    const stream = Readable.from(buffer);

    stream
      .pipe(csvParser())
      .on('headers', (hdrs: string[]) => {
        headers = hdrs;
        rows.push(hdrs.join(' | '));
      })
      .on('data', (row: Record<string, string>) => {
        const values = (headers ?? Object.keys(row)).map((h) =>
          String(row[h] ?? '').trim(),
        );
        rows.push(values.join(' | '));
      })
      .on('end', () => resolve(rows.join('\n').trim()))
      .on('error', reject);
  });
}
