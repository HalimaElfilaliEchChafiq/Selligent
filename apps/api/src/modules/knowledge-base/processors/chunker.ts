/**
 * Text chunking engine — recursive character text splitter.
 *
 * Splits on paragraph boundaries first, then sentence, then word boundaries.
 * This keeps semantically coherent units together rather than splitting mid-sentence.
 *
 * Default settings:
 *  - chunkSize: 1000 characters
 *  - overlap:   200 characters (repeated context between adjacent chunks)
 */

export interface ChunkMetadata {
  documentId: string;
  tenantId: string;
  chunkIndex: number;
  startChar: number;
  endChar: number;
  approximatePage: number;
  [key: string]: unknown;
}

export interface TextChunk {
  content: string;
  metadata: ChunkMetadata;
}

export interface ChunkOptions {
  /** Maximum number of characters per chunk. Default: 1000 */
  chunkSize?: number;
  /** Number of overlapping characters between consecutive chunks. Default: 200 */
  overlap?: number;
  /** Average characters per page (used to estimate page number). Default: 3000 */
  charsPerPage?: number;
}

/** Ordered separators — tried from most to least specific */
const SEPARATORS = ['\n\n', '\n', '. ', '! ', '? ', '; ', ', ', ' '];

/**
 * Split text into a flat list of chunks using recursive character splitting.
 * Tries to split on paragraph boundaries first, falling back to finer separators.
 */
function splitRecursive(
  text: string,
  chunkSize: number,
  overlap: number,
  separatorIndex = 0,
): string[] {
  // Base case: text fits in a single chunk
  if (text.length <= chunkSize) {
    return text.trim() ? [text.trim()] : [];
  }

  // Find the best separator at the current level
  for (let i = separatorIndex; i < SEPARATORS.length; i++) {
    const sep = SEPARATORS[i];
    const parts = text.split(sep);

    if (parts.length <= 1) continue; // This separator not found — try next

    const chunks: string[] = [];
    let current = '';

    for (const part of parts) {
      const candidate = current ? current + sep + part : part;

      if (candidate.length <= chunkSize) {
        current = candidate;
      } else {
        // Flush current chunk
        if (current.trim()) {
          chunks.push(current.trim());
        }

        if (part.length > chunkSize) {
          // Part itself is too large — recurse with a finer separator
          const subChunks = splitRecursive(part, chunkSize, overlap, i + 1);
          chunks.push(...subChunks);
          current = '';
        } else {
          // Start new chunk, carrying overlap from previous
          const prevChunk = chunks[chunks.length - 1] ?? '';
          const overlapText = prevChunk.slice(-overlap);
          current = overlapText ? overlapText + sep + part : part;
        }
      }
    }

    if (current.trim()) {
      chunks.push(current.trim());
    }

    return chunks;
  }

  // Last resort: hard split by character count with overlap
  const chunks: string[] = [];
  for (let start = 0; start < text.length; start += chunkSize - overlap) {
    chunks.push(text.slice(start, start + chunkSize).trim());
  }
  return chunks.filter(Boolean);
}

/**
 * Split a document's text into overlapping chunks with metadata.
 *
 * @param text        Full parsed document text
 * @param documentId  UUID of the source document
 * @param tenantId    Tenant UUID (embedded in each chunk for vector-store isolation)
 * @param options     Chunking configuration
 * @returns           Array of chunks with positional metadata
 */
export function chunkText(
  text: string,
  documentId: string,
  tenantId: string,
  options: ChunkOptions = {},
): TextChunk[] {
  const chunkSize = options.chunkSize ?? 1000;
  const overlap = options.overlap ?? 200;
  const charsPerPage = options.charsPerPage ?? 3000;

  const rawChunks = splitRecursive(text, chunkSize, overlap);

  let charOffset = 0;
  return rawChunks.map((content, index) => {
    // Find approximate start position in original text
    const startChar = text.indexOf(content.slice(0, 50), charOffset);
    const effectiveStart = startChar >= 0 ? startChar : charOffset;
    const endChar = effectiveStart + content.length;
    charOffset = Math.max(charOffset, endChar - overlap);

    return {
      content,
      metadata: {
        documentId,
        tenantId,
        chunkIndex: index,
        startChar: effectiveStart,
        endChar,
        approximatePage: Math.floor(effectiveStart / charsPerPage) + 1,
      },
    };
  });
}
