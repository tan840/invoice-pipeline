import { extractText, getDocumentProxy } from 'unpdf';

/**
 * Reads the text of all pages. Scanned pages have no text, so they give ''.
 * Throws if the file is damaged, protected by a password, or not a PDF.
 * @param {Uint8Array} file The content of the PDF.
 * @returns {Promise<string>}
 */
export async function readPdfText(file) {
  // The PDF library takes over the memory it is given, so hand it a copy
  const pdf = await getDocumentProxy(new Uint8Array(file));
  try {
    const { text } = await extractText(pdf, { mergePages: false });
    return text.join('\n');
  } finally {
    await pdf.loadingTask.destroy();
  }
}
