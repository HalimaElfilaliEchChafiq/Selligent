/**
 * Plain text parser — decodes buffer as UTF-8 and normalizes whitespace.
 */
export async function parseTxt(buffer: Buffer): Promise<string> {
  return buffer
    .toString('utf-8')
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
