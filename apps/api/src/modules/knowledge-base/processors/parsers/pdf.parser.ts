/**
 * PDF parser — extracts plain text from PDF buffers using pdf-parse.
 */
import { PDFParse } from 'pdf-parse';

export async function parsePdf(buffer: Buffer): Promise<string> {
  // pdf-parse v2 exposes a class (v1 exported a function)
  const parser = new PDFParse({ data: buffer });
  let text: string;
  try {
    ({ text } = await parser.getText());
  } finally {
    await parser.destroy();
  }
  // text contains all pages joined — normalize whitespace
  return text
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
