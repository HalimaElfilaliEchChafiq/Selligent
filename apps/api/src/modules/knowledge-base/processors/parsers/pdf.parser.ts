/**
 * PDF parser — extracts plain text from PDF buffers using pdf-parse.
 */
// eslint-disable-next-line @typescript-eslint/no-require-imports
const pdfParse = require('pdf-parse');

export async function parsePdf(buffer: Buffer): Promise<string> {
  const data = await pdfParse(buffer);
  // data.text contains all pages joined — normalize whitespace
  return data.text
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
