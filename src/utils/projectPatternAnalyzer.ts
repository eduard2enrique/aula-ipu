import {
  calculatePregunta4Base20,
  PROJECT_REFERENCE_PATTERN,
} from '../data/cybersecurityCourse';
import type {
  FinalProjectSubmission,
  ProjectPatternCheckItem,
  ProjectPatternReport,
} from '../types/moodle';

function normalizeForMatch(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function base64ToUint8Array(base64: string): Uint8Array {
  const clean = base64.replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function readUint16LE(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8);
}

function readUint32LE(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset] |
      (bytes[offset + 1] << 8) |
      (bytes[offset + 2] << 16) |
      (bytes[offset + 3] << 24)) >>>
    0
  );
}

async function decompressBytes(
  raw: Uint8Array,
  format: 'deflate-raw' | 'deflate'
): Promise<Uint8Array | null> {
  if (typeof DecompressionStream === 'undefined') return null;
  try {
    const copy = new Uint8Array(raw.byteLength);
    copy.set(raw);
    const stream = new Blob([copy]).stream().pipeThrough(new DecompressionStream(format));
    const buf = await new Response(stream).arrayBuffer();
    return new Uint8Array(buf);
  } catch {
    return null;
  }
}

interface ZipEntryResult {
  name: string;
  data: Uint8Array;
}

async function unzipRelevantEntries(
  zipBytes: Uint8Array,
  matcher: (name: string) => boolean
): Promise<{ entries: ZipEntryResult[]; mediaFiles: string[] }> {
  // Locate End of Central Directory (0x06054b50)
  let eocdOffset = -1;
  const minSearch = Math.max(0, zipBytes.length - 65560);
  for (let i = zipBytes.length - 22; i >= minSearch; i--) {
    if (
      zipBytes[i] === 0x50 &&
      zipBytes[i + 1] === 0x4b &&
      zipBytes[i + 2] === 0x05 &&
      zipBytes[i + 3] === 0x06
    ) {
      eocdOffset = i;
      break;
    }
  }

  const entries: ZipEntryResult[] = [];
  const mediaFiles: string[] = [];
  if (eocdOffset < 0) return { entries, mediaFiles };

  const cdSize = readUint32LE(zipBytes, eocdOffset + 12);
  const cdOffset = readUint32LE(zipBytes, eocdOffset + 16);
  const cdEnd = Math.min(zipBytes.length, cdOffset + cdSize);

  const decoder = new TextDecoder('utf-8', { fatal: false });
  let pos = cdOffset;

  while (pos + 46 <= cdEnd) {
    if (readUint32LE(zipBytes, pos) !== 0x02014b50) break;
    const method = readUint16LE(zipBytes, pos + 10);
    const compressedSize = readUint32LE(zipBytes, pos + 20);
    const fileNameLen = readUint16LE(zipBytes, pos + 28);
    const extraLen = readUint16LE(zipBytes, pos + 30);
    const commentLen = readUint16LE(zipBytes, pos + 32);
    const localHeaderOffset = readUint32LE(zipBytes, pos + 42);

    const nameStart = pos + 46;
    const name = decoder.decode(zipBytes.subarray(nameStart, nameStart + fileNameLen));
    pos = nameStart + fileNameLen + extraLen + commentLen;

    if (
      (name.startsWith('word/media/') || name.startsWith('ppt/media/')) &&
      !name.endsWith('/')
    ) {
      mediaFiles.push(name);
    }

    if (!matcher(name)) continue;
    if (localHeaderOffset + 30 > zipBytes.length) continue;
    if (readUint32LE(zipBytes, localHeaderOffset) !== 0x04034b50) continue;

    const lhNameLen = readUint16LE(zipBytes, localHeaderOffset + 26);
    const lhExtraLen = readUint16LE(zipBytes, localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + lhNameLen + lhExtraLen;
    const slice = zipBytes.subarray(
      dataStart,
      Math.min(zipBytes.length, dataStart + compressedSize)
    );

    if (method === 0) {
      entries.push({ name, data: slice });
    } else if (method === 8) {
      const inflated = await decompressBytes(slice, 'deflate-raw');
      if (inflated) {
        entries.push({ name, data: inflated });
      }
    }
  }

  return { entries, mediaFiles };
}

function extractXmlTextNodes(xmlText: string, tagLocalName: string): string {
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(xmlText, 'text/xml');
    const paragraphs: string[] = [];
    const pTag = tagLocalName === 'w:t' ? 'w:p' : 'a:p';
    const pNodes = Array.from(doc.getElementsByTagName(pTag));

    if (pNodes.length > 0) {
      pNodes.forEach((p) => {
        const texts = Array.from(p.getElementsByTagName(tagLocalName))
          .map((n) => n.textContent || '')
          .join('');
        if (texts.trim()) paragraphs.push(texts.trim());
      });
      return paragraphs.join('\n');
    }

    return Array.from(doc.getElementsByTagName(tagLocalName))
      .map((n) => n.textContent || '')
      .join(' ');
  } catch {
    return xmlText.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }
}

function hasDocxCoverAesthetics(documentXml: string, headerXmls: string[]): boolean {
  // Inspect document background or first-page region (before first explicit page break or first ~14k chars)
  const breakIdx = documentXml.search(/<w:br[^>]*w:type="page"|<w:sectPr/);
  const coverSlice =
    breakIdx > 2500 ? documentXml.slice(0, Math.min(breakIdx + 600, 26000)) : documentXml.slice(0, 18000);

  const hasDocBackground =
    /<w:background\b[^>]*w:color="(?!auto|ffffff|FFFFFF)[0-9a-fA-F]{6}"/i.test(documentXml);
  const hasPageBorders = /<w:pgBorders\b/i.test(coverSlice) || /<w:pgBorders\b/i.test(documentXml.slice(-5000));
  const hasCoverImageOrShape =
    /<w:drawing\b|<v:shape\b|<v:rect\b|<v:roundrect\b|<w:pict\b/i.test(coverSlice);
  const hasCoverShading =
    /<w:shd\b[^>]*w:fill="(?!auto|ffffff|FFFFFF)[0-9a-fA-F]{6}"/i.test(coverSlice);
  const hasColoredText =
    /<w:color\b[^>]*w:val="(?!auto|000000|000001|ffffff|FFFFFF)[0-9a-fA-F]{6}"/i.test(coverSlice);
  const hasStyledTableOrFrame =
    /<w:tblBorders\b/i.test(coverSlice) || /<w:framePr\b/i.test(coverSlice);
  const hasHeaderDesign = headerXmls.some(
    (hx) => /<w:drawing\b|<w:shd\b|<w:pBdr\b|<w:color\b/i.test(hx)
  );

  return (
    hasDocBackground ||
    hasPageBorders ||
    hasCoverImageOrShape ||
    hasCoverShading ||
    hasColoredText ||
    hasStyledTableOrFrame ||
    hasHeaderDesign
  );
}

function decodePdfStringLiteral(raw: string): string {
  // Handle UTF-16BE BOM (\xfe\xff) if present
  let out = '';
  const bytes: number[] = [];
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === '\\' && i + 1 < raw.length) {
      const next = raw[++i];
      if (next === 'n') bytes.push(10);
      else if (next === 'r') bytes.push(13);
      else if (next === 't') bytes.push(9);
      else if (next === 'b') bytes.push(8);
      else if (next === 'f') bytes.push(12);
      else if (next === '(' || next === ')' || next === '\\') bytes.push(next.charCodeAt(0));
      else if (/[0-7]/.test(next)) {
        let oct = next;
        for (let k = 0; k < 2 && i + 1 < raw.length && /[0-7]/.test(raw[i + 1]); k++) {
          oct += raw[++i];
        }
        bytes.push(parseInt(oct, 8) & 0xff);
      } else {
        bytes.push(next.charCodeAt(0) & 0xff);
      }
    } else {
      bytes.push(ch.charCodeAt(0) & 0xff);
    }
  }

  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    for (let i = 2; i + 1 < bytes.length; i += 2) {
      out += String.fromCharCode((bytes[i] << 8) | bytes[i + 1]);
    }
    return out;
  }

  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (b >= 32 || b === 10 || b === 13 || b === 9) {
      out += String.fromCharCode(b);
    }
  }
  return out;
}

function parsePdfToUnicodeCMap(cmapStr: string): Map<number, string> {
  const map = new Map<number, string>();
  const bfcharRe = /\d+\s+beginbfchar([\s\S]*?)endbfchar/g;
  let m: RegExpExecArray | null;
  while ((m = bfcharRe.exec(cmapStr)) !== null) {
    const pairRe = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g;
    let p: RegExpExecArray | null;
    while ((p = pairRe.exec(m[1])) !== null) {
      const code = parseInt(p[1], 16);
      let uni = '';
      for (let k = 0; k + 4 <= p[2].length; k += 4) {
        const cp = parseInt(p[2].slice(k, k + 4), 16);
        if (cp > 0) uni += String.fromCodePoint(cp);
      }
      if (uni) map.set(code, uni);
    }
  }
  const bfrangeRe = /\d+\s+beginbfrange([\s\S]*?)endbfrange/g;
  while ((m = bfrangeRe.exec(cmapStr)) !== null) {
    const lines = m[1].trim().split(/\r?\n/);
    for (const line of lines) {
      const rm = line.match(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/);
      if (rm) {
        const start = parseInt(rm[1], 16);
        const end = parseInt(rm[2], 16);
        let dst = parseInt(rm[3], 16);
        const limit = Math.min(end, start + 512);
        for (let c = start; c <= limit; c++) {
          if (dst > 0) map.set(c, String.fromCodePoint(dst));
          dst++;
        }
      }
    }
  }
  return map;
}

function decodePdfHexWithFontMap(hex: string, fontMap?: Map<number, string>): string {
  const clean = hex.replace(/\s+/g, '');
  if (!clean) return '';
  if (fontMap && fontMap.size > 0) {
    let maxKey = 0;
    for (const k of fontMap.keys()) {
      if (k > maxKey) maxKey = k;
    }
    const step = maxKey > 0xff && clean.length % 4 === 0 ? 4 : 2;
    let out = '';
    for (let i = 0; i + step <= clean.length; i += step) {
      const code = parseInt(clean.slice(i, i + step), 16);
      const mapped = fontMap.get(code);
      if (mapped) {
        out += mapped;
      } else if (code >= 32 && code <= 126) {
        out += String.fromCharCode(code);
      }
    }
    return out;
  }
  if (clean.length % 4 === 0 && clean.toLowerCase().startsWith('feff')) {
    let out = '';
    for (let i = 4; i + 4 <= clean.length; i += 4) {
      const cp = parseInt(clean.slice(i, i + 4), 16);
      if (cp >= 32 || cp === 10 || cp === 9) out += String.fromCharCode(cp);
    }
    return out;
  }
  let out = '';
  for (let i = 0; i + 2 <= clean.length; i += 2) {
    const b = parseInt(clean.slice(i, i + 2), 16);
    if (b >= 32 && b <= 126) out += String.fromCharCode(b);
  }
  return out;
}

function extractTextFromPdfOperatorStream(
  streamStr: string,
  fontMaps?: Map<string, Map<number, string>>
): string {
  const hasBtTokens = /\bBT\b/.test(streamStr);
  let i = 0;
  let outText = '';
  let inText = !hasBtTokens;
  let curFont = '';
  let curFontSize = 11;
  let prevX = 0;
  let prevY = 0;
  let hasPos = false;
  let hadHexChars = false;

  while (i < streamStr.length) {
    if (!inText) {
      const btIdx = streamStr.indexOf('BT', i);
      if (btIdx < 0) break;
      const beforeCh = btIdx > 0 ? streamStr[btIdx - 1] : ' ';
      const afterCh = btIdx + 2 < streamStr.length ? streamStr[btIdx + 2] : ' ';
      if (/[A-Za-z0-9_]/.test(beforeCh) || /[A-Za-z0-9_\/]/.test(afterCh)) {
        i = btIdx + 2;
        continue;
      }
      inText = true;
      i = btIdx + 2;
      continue;
    }

    if (streamStr[i] === '(') {
      let depth = 1;
      let j = i + 1;
      while (j < streamStr.length && depth > 0) {
        if (streamStr[j] === '\\') {
          j += 2;
          continue;
        }
        if (streamStr[j] === '(') depth++;
        else if (streamStr[j] === ')') depth--;
        j++;
      }
      const decoded = decodePdfStringLiteral(streamStr.slice(i + 1, j - 1));
      if (decoded) {
        const after = streamStr.slice(j, j + 16);
        if (/^\s*Tj\b/.test(after) && !decoded.endsWith(' ')) {
          outText += decoded + ' ';
        } else {
          outText += decoded;
        }
      }
      i = j;
      continue;
    }

    if (streamStr[i] === '<' && streamStr[i + 1] !== '<') {
      const endHex = streamStr.indexOf('>', i + 1);
      if (endHex > i + 1) {
        const hexInner = streamStr.slice(i + 1, endHex);
        if (/^[0-9a-fA-F\s]+$/.test(hexInner)) {
          const decoded = decodePdfHexWithFontMap(
            hexInner,
            curFont ? fontMaps?.get(curFont) : undefined
          );
          if (decoded) {
            outText += decoded;
            hadHexChars = true;
          }
        }
        i = endHex + 1;
        continue;
      }
    }

    const rest = streamStr.slice(i, i + 120);

    if (hasBtTokens && /^ET(?![A-Za-z0-9_])/.test(rest)) {
      if (!hadHexChars && outText && !outText.endsWith(' ') && !outText.endsWith('\n')) {
        outText += ' ';
      }
      inText = false;
      i += 2;
      continue;
    }

    const tfMatch = rest.match(/^\/([A-Za-z0-9_.-]+)\s+([\d.]+)\s+Tf\b/);
    if (tfMatch) {
      curFont = tfMatch[1];
      const parsedSz = Number(tfMatch[2]);
      if (parsedSz > 0) curFontSize = parsedSz;
      i += tfMatch[0].length;
      continue;
    }

    const tdMatch = rest.match(/^(-?\d*\.?\d+)\s+(-?\d*\.?\d+)\s+(?:Td|TD)\b/);
    if (tdMatch) {
      const dx = Number(tdMatch[1]);
      const dy = Number(tdMatch[2]);
      const thresh = curFontSize >= 50 ? curFontSize * 0.72 : curFontSize * 0.52;
      if (hasPos) {
        if (Math.abs(dy - prevY) > Math.max(8, curFontSize * 0.45)) {
          if (outText && !outText.endsWith('\n')) outText += '\n';
        } else if (dx - prevX > thresh || dx < prevX - curFontSize * 0.5) {
          if (outText && !outText.endsWith(' ') && !outText.endsWith('\n')) {
            outText += ' ';
          }
        }
      }
      prevX = dx;
      prevY = dy;
      hasPos = true;
      i += tdMatch[0].length;
      continue;
    }

    const tmMatch = rest.match(
      /^(?:-?\d*\.?\d+\s+){4}(-?\d*\.?\d+)\s+(-?\d*\.?\d+)\s+Tm\b/
    );
    if (tmMatch) {
      const tx = Number(tmMatch[1]);
      const ty = Number(tmMatch[2]);
      if (tx !== 0 || ty !== 0) {
        if (hasPos) {
          if (Math.abs(ty - prevY) > 4) {
            if (outText && !outText.endsWith('\n')) outText += '\n';
          } else if (tx < prevX - 10 || tx - prevX > curFontSize * 0.6) {
            if (outText && !outText.endsWith(' ') && !outText.endsWith('\n')) {
              outText += ' ';
            }
          }
        }
        prevX = tx;
        prevY = ty;
        hasPos = true;
      }
      i += tmMatch[0].length;
      continue;
    }

    if (/^T\*(?![A-Za-z0-9_])/.test(rest)) {
      if (outText && !outText.endsWith('\n')) outText += '\n';
      i += 2;
      continue;
    }

    i++;
  }

  return outText.replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
}

function hasPdfStreamAesthetics(streamStr: string): boolean {
  // Check non-white filled shapes, colored strokes/text, or drawn XObjects on cover page
  const hasImageDraw = /\bDo\b/.test(streamStr);
  const colorMatches =
    streamStr.match(/(\d*\.?\d+)\s+(\d*\.?\d+)\s+(\d*\.?\d+)\s+(?:rg|RG)/g) || [];
  const hasNonMonochromeColor = colorMatches.some((expr) => {
    const nums = expr.trim().split(/\s+/).slice(0, 3).map(Number);
    if (nums.some((n) => Number.isNaN(n))) return false;
    const isBlack = nums[0] < 0.08 && nums[1] < 0.08 && nums[2] < 0.08;
    const isWhite = nums[0] > 0.94 && nums[1] > 0.94 && nums[2] > 0.94;
    return !isBlack && !isWhite;
  });

  // Ignore full-page white background fills (`1 1 1 rg ... re f`) emitted by Skia/Chrome PDFs
  const hasNonWhiteFilledShape = (() => {
    let curIsWhiteFill = false;
    const tokens = streamStr.matchAll(
      /(\d*\.?\d+)\s+(\d*\.?\d+)\s+(\d*\.?\d+)\s+rg\b|(\d*\.?\d+)\s+g\b|\bre\s+(?:f|F|f\*|B|B\*|b|b\*)\b/g
    );
    for (const tok of tokens) {
      if (tok[1] !== undefined) {
        const r = Number(tok[1]);
        const g = Number(tok[2]);
        const b = Number(tok[3]);
        curIsWhiteFill = r > 0.94 && g > 0.94 && b > 0.94;
      } else if (tok[4] !== undefined) {
        curIsWhiteFill = Number(tok[4]) > 0.94;
      } else if (!curIsWhiteFill) {
        return true;
      }
    }
    return false;
  })();

  return hasImageDraw || hasNonMonochromeColor || hasNonWhiteFilledShape;
}

interface ExtractedDocContent {
  formato: ProjectPatternReport['formatoDetectado'];
  fullText: string;
  coverText: string;
  hasCoverAesthetics: boolean;
  imageCount: number;
}

async function extractDocumentContent(
  fileBytes: Uint8Array,
  fileName: string,
  mimeType: string
): Promise<ExtractedDocContent> {
  const lowerName = fileName.toLowerCase();
  const isZipMagic =
    fileBytes.length >= 4 && fileBytes[0] === 0x50 && fileBytes[1] === 0x4b;
  const isPdfMagic =
    fileBytes.length >= 5 &&
    fileBytes[0] === 0x25 &&
    fileBytes[1] === 0x50 &&
    fileBytes[2] === 0x44 &&
    fileBytes[3] === 0x46;

  if (lowerName.endsWith('.docx') || (isZipMagic && mimeType.includes('wordprocessingml'))) {
    const { entries, mediaFiles } = await unzipRelevantEntries(
      fileBytes,
      (name) =>
        name === 'word/document.xml' ||
        /^word\/header\d+\.xml$/i.test(name) ||
        /^word\/footer\d+\.xml$/i.test(name)
    );
    const decoder = new TextDecoder('utf-8', { fatal: false });
    const docEntry = entries.find((e) => e.name === 'word/document.xml');
    const docXml = docEntry ? decoder.decode(docEntry.data) : '';
    const headerXmls = entries
      .filter((e) => /^word\/header\d+\.xml$/i.test(e.name))
      .map((e) => decoder.decode(e.data));

    const fullText = docXml ? extractXmlTextNodes(docXml, 'w:t') : '';
    const breakIdx = docXml.search(/<w:br[^>]*w:type="page"|<w:sectPr/);
    const coverXmlSlice =
      breakIdx > 2500 ? docXml.slice(0, breakIdx) : docXml.slice(0, Math.min(docXml.length, 15000));
    const coverFromBreak = coverXmlSlice ? extractXmlTextNodes(coverXmlSlice, 'w:t') : '';
    const coverText =
      coverFromBreak.length >= 40 ? coverFromBreak.slice(0, 1600) : fullText.slice(0, 1200);

    return {
      formato: 'DOCX',
      fullText,
      coverText,
      hasCoverAesthetics: docXml ? hasDocxCoverAesthetics(docXml, headerXmls) : false,
      imageCount: mediaFiles.length,
    };
  }

  if (lowerName.endsWith('.pptx') || (isZipMagic && mimeType.includes('presentationml'))) {
    const { entries, mediaFiles } = await unzipRelevantEntries(
      fileBytes,
      (name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name)
    );
    const decoder = new TextDecoder('utf-8', { fatal: false });
    entries.sort((a, b) => {
      const na = Number(a.name.match(/slide(\d+)/i)?.[1] || 0);
      const nb = Number(b.name.match(/slide(\d+)/i)?.[1] || 0);
      return na - nb;
    });
    const slideTexts = entries.map((e) => {
      const xml = decoder.decode(e.data);
      return extractXmlTextNodes(xml, 'a:t');
    });
    const firstSlideXml = entries[0] ? decoder.decode(entries[0].data) : '';
    const hasSlide1Design =
      /<p:bg\b|<p:pic\b|<a:solidFill\b|<a:gradFill\b|<a:srgbClr\b/i.test(firstSlideXml);

    return {
      formato: 'PPTX',
      fullText: slideTexts.join('\n\n'),
      coverText: slideTexts[0] || '',
      hasCoverAesthetics: hasSlide1Design,
      imageCount: mediaFiles.length,
    };
  }

  if (lowerName.endsWith('.pdf') || isPdfMagic || mimeType.includes('pdf')) {
    const latin1 = new TextDecoder('latin1').decode(fileBytes);
    const imageCount = (latin1.match(/\/Subtype\s*\/Image\b/g) || []).length;

    const objHeaders = new Map<number, string>();
    const objStreams = new Map<number, string>();
    const objRe = /(\d+)\s+0\s+obj\b([\s\S]*?)endobj/g;
    let om: RegExpExecArray | null;
    while ((om = objRe.exec(latin1)) !== null) {
      const objId = Number(om[1]);
      const body = om[2];
      const stTokenRel = body.search(/\bstream\r?\n/);
      if (stTokenRel >= 0) {
        const header = body.slice(0, stTokenRel);
        objHeaders.set(objId, header);
        if (
          /\/FlateDecode\b/i.test(header) ||
          body.includes('beginbfchar') ||
          body.includes('beginbfrange')
        ) {
          const absStreamPos = om.index + om[0].indexOf('stream') + 6;
          let sStart = absStreamPos;
          if (fileBytes[sStart] === 0x0d && fileBytes[sStart + 1] === 0x0a) sStart += 2;
          else if (fileBytes[sStart] === 0x0a || fileBytes[sStart] === 0x0d) sStart += 1;
          let sEnd = om.index + om[0].lastIndexOf('endstream');
          if (sEnd > sStart && fileBytes[sEnd - 1] === 0x0a) sEnd--;
          if (sEnd > sStart && fileBytes[sEnd - 1] === 0x0d) sEnd--;
          if (sEnd > sStart) {
            const raw = fileBytes.subarray(sStart, sEnd);
            let txt = '';
            if (/\/FlateDecode\b/i.test(header)) {
              const decompressed =
                (await decompressBytes(raw, 'deflate')) ||
                (await decompressBytes(raw, 'deflate-raw'));
              if (decompressed) {
                txt = new TextDecoder('latin1').decode(decompressed);
              }
            } else {
              txt = new TextDecoder('latin1').decode(raw);
            }
            if (txt.includes('beginbfchar') || txt.includes('beginbfrange')) {
              objStreams.set(objId, txt);
            }
          }
        }
      } else {
        objHeaders.set(objId, body);
      }
    }

    const fontMaps = new Map<string, Map<number, string>>();
    const fontRefRe = /\/([A-Za-z0-9_.-]+)\s+(\d+)\s+0\s+R/g;
    let fr: RegExpExecArray | null;
    while ((fr = fontRefRe.exec(latin1)) !== null) {
      const fontName = fr[1];
      const fontHeader = objHeaders.get(Number(fr[2])) || '';
      const tuMatch = fontHeader.match(/\/ToUnicode\s+(\d+)\s+0\s+R/);
      if (tuMatch) {
        const tuStream = objStreams.get(Number(tuMatch[1]));
        if (tuStream && !fontMaps.has(fontName)) {
          const parsed = parsePdfToUnicodeCMap(tuStream);
          if (parsed.size > 0) fontMaps.set(fontName, parsed);
        }
      }
    }

    const extractedStreams: string[] = [];
    const streamRegex = /(<<[\s\S]{0,1200}?>>)?\s*stream\r?\n([\s\S]*?)\r?\n?endstream/g;
    let match: RegExpExecArray | null;
    let firstPageAesthetics = false;
    let inspectedContentStreams = 0;

    while ((match = streamRegex.exec(latin1)) !== null) {
      const dict = match[1] || '';
      if (/\/Subtype\s*\/Image/i.test(dict)) continue;

      const bodyOffset = match.index + match[0].indexOf('stream') + 6;
      let start = bodyOffset;
      if (fileBytes[start] === 0x0d && fileBytes[start + 1] === 0x0a) start += 2;
      else if (fileBytes[start] === 0x0a || fileBytes[start] === 0x0d) start += 1;

      let end = match.index + match[0].lastIndexOf('endstream');
      if (end > start && fileBytes[end - 1] === 0x0a) end--;
      if (end > start && fileBytes[end - 1] === 0x0d) end--;
      if (end <= start) continue;

      const rawSlice = fileBytes.subarray(start, end);
      let streamStr = '';

      if (/\/FlateDecode\b/i.test(dict)) {
        const decompressed =
          (await decompressBytes(rawSlice, 'deflate')) ||
          (await decompressBytes(rawSlice, 'deflate-raw'));
        if (decompressed) {
          streamStr = new TextDecoder('latin1').decode(decompressed);
        }
      } else {
        streamStr = new TextDecoder('latin1').decode(rawSlice);
      }

      if (!streamStr) continue;
      if (/\bBT\b[\s\S]*\bET\b/.test(streamStr) || /\bDo\b/.test(streamStr)) {
        inspectedContentStreams++;
        if (inspectedContentStreams <= 2 && hasPdfStreamAesthetics(streamStr)) {
          firstPageAesthetics = true;
        }
        const txt = extractTextFromPdfOperatorStream(streamStr, fontMaps);
        if (txt.trim()) extractedStreams.push(txt);
      }
    }

    const fullText = extractedStreams.join('\n\n').replace(/\s+\n/g, '\n').trim();
    return {
      formato: 'PDF',
      fullText,
      coverText: fullText.slice(0, 1200),
      hasCoverAesthetics: firstPageAesthetics,
      imageCount,
    };
  }

  return {
    formato: lowerName.endsWith('.doc') || lowerName.endsWith('.ppt') ? 'DOC/PPT' : 'Desconocido',
    fullText: '',
    coverText: '',
    hasCoverAesthetics: false,
    imageCount: 0,
  };
}

function sliceSectionWindow(
  normText: string,
  headingPatterns: RegExp[],
  stopPatterns: RegExp[],
  maxWindow = 3200
): { foundHeading: boolean; sectionText: string } {
  let startIdx = -1;
  for (const pat of headingPatterns) {
    const m = pat.exec(normText);
    if (m && (startIdx === -1 || m.index < startIdx)) {
      startIdx = m.index;
    }
  }
  if (startIdx === -1) {
    return { foundHeading: false, sectionText: '' };
  }

  let endIdx = Math.min(normText.length, startIdx + maxWindow);
  const afterStart = normText.slice(startIdx + 12);
  for (const stop of stopPatterns) {
    const sm = stop.exec(afterStart);
    if (sm) {
      const candidateEnd = startIdx + 12 + sm.index;
      if (candidateEnd > startIdx + 20 && candidateEnd < endIdx) {
        endIdx = candidateEnd;
      }
    }
  }

  return {
    foundHeading: true,
    sectionText: normText.slice(startIdx, endIdx),
  };
}

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function countKeywordHits(normSegment: string, keywords: string[]): number {
  return keywords.filter((kw) => normSegment.includes(kw)).length;
}

export async function analyzeProjectAgainstPattern(
  proj: FinalProjectSubmission,
  fileBytes: Uint8Array,
  fileName: string,
  mimeType: string
): Promise<ProjectPatternReport> {
  const extracted = await extractDocumentContent(fileBytes, fileName, mimeType);
  const fullNorm = normalizeForMatch(extracted.fullText);
  const coverNorm = normalizeForMatch(extracted.coverText || extracted.fullText.slice(0, 1400));
  const palabrasTotales = countWords(extracted.fullText);
  const bajoTextoExtraido = palabrasTotales < 45;
  const autoPreg4 = calculatePregunta4Base20(proj.evidencia_moodle);

  // Control estricto de pertinencia temática: un archivo ajeno al proyecto debe dar 0 en todo el documento
  const coreTopicHits = countKeywordHits(fullNorm, [
    'moodle',
    'teleformacion',
    'entorno virtual',
    'aula virtual',
    'brecha digital',
    'ciberseguridad',
  ]);
  const supportTopicHits = countKeywordHits(fullNorm, [
    'plataforma',
    'cuestionario',
    'foro',
    'aprendizaje',
    'educacion',
    'cuba',
    'docente',
    'estudiante',
  ]);
  const esDocumentoAjeno =
    palabrasTotales < 20 || (coreTopicHits === 0 && supportTopicHits < 3);

  if (esDocumentoAjeno) {
    const zeroSections: ProjectPatternCheckItem[] = PROJECT_REFERENCE_PATTERN.map((pat) => {
      if (pat.id === 'preg4') {
        return {
          id: pat.id,
          titulo: pat.titulo,
          estado: autoPreg4 >= 15 ? 'completo' : autoPreg4 >= 9 ? 'parcial' : 'incompleto',
          puntosSugeridos: autoPreg4,
          maxPuntos: pat.maxPuntos,
          hallazgos: [
            `Nota automática en Moodle (Quiz + Foro + Tarea): ${autoPreg4}/20 pts.`,
          ],
          alertas:
            autoPreg4 === 0
              ? ['Sin actividad registrada en Quizzes, Tareas o Foro.']
              : [],
        };
      }
      return {
        id: pat.id,
        titulo: pat.titulo,
        estado: 'incompleto',
        puntosSugeridos: 0,
        maxPuntos: pat.maxPuntos,
        hallazgos: [],
        alertas: [
          palabrasTotales < 20
            ? 'No se detectó texto válido del proyecto en el archivo (0 pts).'
            : 'El documento no corresponde al tema del Proyecto Final sobre Moodle y teleformación (0 pts).',
        ],
      };
    });

    const suggestedParams100: Record<string, number> = {};
    zeroSections.forEach((sec) => {
      suggestedParams100[sec.id] = sec.puntosSugeridos;
    });
    const suggestedBase100 =
      Math.round(Object.values(suggestedParams100).reduce((a, b) => a + b, 0) * 10) / 10;
    const suggestedBase40 = Math.round(((suggestedBase100 * 40) / 100) * 10) / 10;

    return {
      archivoNombre: fileName,
      formatoDetectado: extracted.formato,
      palabrasTotales,
      imagenesDetectadas: extracted.imageCount,
      bajoTextoExtraido,
      portadaChecks: {
        escuela: false,
        titulo: false,
        grupo: false,
        integrantes: false,
        esteticaDetectada: false,
        sancionHojaBlancaAplicada: false,
      },
      secciones: zeroSections,
      suggestedParams100,
      suggestedBase100,
      suggestedBase40,
      suggestedFeedback:
        palabrasTotales < 20
          ? `Archivo sin contenido legible del proyecto (${palabrasTotales} palabras en ${extracted.formato}): 0/80 pts en el documento (Preg. 4 Moodle: ${autoPreg4}/20).`
          : `Archivo ajeno al tema del Proyecto Final ("${fileName}", ${palabrasTotales} palabras sin relación con Moodle/teleformación): 0/80 pts en el documento (Preg. 4 Moodle: ${autoPreg4}/20).`,
      resumenGeneral:
        palabrasTotales < 20
          ? `Archivo sin texto suficiente (${palabrasTotales} palabras en ${extracted.formato}). Calificación sugerida del documento: 0 pts.`
          : `Documento sin relación con el proyecto de Moodle/teleformación (${palabrasTotales} palabras analizadas). Calificación sugerida del archivo: 0 pts.`,
    };
  }

  // 1. PORTADA (10 pts = 7 pts datos obligatorios + 3 pts estética; hoja blanca => -3 pts)
  const hasEscuela =
    coverNorm.includes('antonio lopez') ||
    coverNorm.includes('ipu') ||
    fullNorm.slice(0, 1800).includes('antonio lopez');
  const hasTitulo =
    coverNorm.includes('moodle') ||
    coverNorm.includes('teleformacion') ||
    coverNorm.includes('proyecto') ||
    coverNorm.includes('trabajo final') ||
    coverNorm.includes('ciberseguridad');
  const hasGrupo =
    /12mo\s*[1-4]|duodecimo/i.test(coverNorm) ||
    coverNorm.includes(normalizeForMatch(proj.grupo));

  const memberFirstNames = proj.integrantes
    .split(/[,;\n]+/)
    .map((m) => normalizeForMatch(m).split(/\s+/)[0] || '')
    .filter((tok) => tok.length >= 3);
  const matchedMembersOnCover = memberFirstNames.filter((tok) =>
    fullNorm.slice(0, 2000).includes(tok)
  ).length;
  const hasIntegrantes =
    coverNorm.includes('integrante') ||
    coverNorm.includes('autor') ||
    coverNorm.includes('equipo') ||
    matchedMembersOnCover >= Math.max(1, Math.min(2, memberFirstNames.length));

  const esteticaDetectada = extracted.hasCoverAesthetics;
  let portadaPts = 0;
  if (hasEscuela) portadaPts += 2;
  if (hasTitulo) portadaPts += 2;
  if (hasGrupo) portadaPts += 1.5;
  if (hasIntegrantes) portadaPts += 1.5;
  portadaPts = Math.round(portadaPts);
  const hasAnyCoverData = hasEscuela || hasTitulo || hasGrupo || hasIntegrantes;
  if (esteticaDetectada && hasAnyCoverData) {
    portadaPts = Math.min(10, portadaPts + 3);
  }
  const sancionHojaBlancaAplicada = !bajoTextoExtraido && !esteticaDetectada;

  const portadaFindings: string[] = [];
  const portadaAlerts: string[] = [];
  if (hasEscuela) portadaFindings.push('Escuela (IPU Antonio López Fernández) detectada.');
  else portadaAlerts.push('Falta el nombre de la escuela (IPU Antonio López Fernández).');
  if (hasTitulo) portadaFindings.push('Título del proyecto presente en portada.');
  else portadaAlerts.push('No se detecta un título claro en portada.');
  if (hasGrupo) portadaFindings.push(`Grupo (${proj.grupo}) identificado.`);
  else portadaAlerts.push('Falta indicar claramente el grupo (12mo 1–4).');
  if (hasIntegrantes) portadaFindings.push('Integrantes/equipo visibles en portada.');
  else portadaAlerts.push('Falta reflejar los integrantes dentro de la portada del archivo.');

  if (esteticaDetectada && hasAnyCoverData) {
    portadaFindings.push('Diseño estético detectado (+3 pts de presentación).');
  } else if (!bajoTextoExtraido) {
    portadaAlerts.push(
      'Portada en hoja blanca sin diseño/estética visual detectada → sanción aplicada de -3 puntos.'
    );
  } else {
    portadaAlerts.push('Verificar visualmente la estética de la portada en el lector.');
  }

  // 2. INTRODUCCIÓN COHERENTE (10 pts)
  const introSlice = sliceSectionWindow(
    fullNorm,
    [/\bintroduccion\b/],
    [/\bdesarrollo\b/, /\b1\.\s*[¿?a-z]/, /\bpregunta\s*1\b/, /\bque es una plataforma\b/]
  );
  const introWords = countWords(introSlice.sectionText);
  const introCoherenceHits = countKeywordHits(introSlice.sectionText, [
    'objetivo',
    'proposito',
    'presente trabajo',
    'teleformacion',
    'moodle',
    'educacion',
    'aprendizaje',
    'digital',
    'plataforma',
    'analisis',
    'importancia',
  ]);
  let introPts = 0;
  const introFindings: string[] = [];
  const introAlerts: string[] = [];
  if (introSlice.foundHeading && !bajoTextoExtraido) {
    if (introWords >= 55 && introCoherenceHits >= 3) {
      introPts = 10;
      introFindings.push(`Introducción coherente y bien contextualizada (~${introWords} palabras).`);
    } else if (introWords >= 25 && introCoherenceHits >= 2) {
      introPts = 7;
      introFindings.push(`Sección Introducción presente (~${introWords} palabras).`);
      introAlerts.push('Puede ampliar más el propósito y alcance del proyecto.');
    } else if (introWords >= 12) {
      introPts = 3;
      introAlerts.push('Introducción muy breve o poco desarrollada frente al patrón.');
    } else {
      introPts = 0;
      introAlerts.push('El apartado "Introducción" está prácticamente vacío.');
    }
  } else {
    introPts = 0;
    introAlerts.push('No se encontró la sección "Introducción" en el documento.');
  }

  // 3. PREGUNTA 1: TELEFORMACIÓN Y MOODLE (13 pts — penaliza respuestas cortas tipo "Moodle es esto y ya")
  const preg1Slice = sliceSectionWindow(
    fullNorm,
    [
      /\bpregunta\s*1\b/,
      /1[.)]\s*[¿?]?que es una plataforma/,
      /plataforma de teleformacion/,
      /\bque es moodle\b/,
    ],
    [/\bpregunta\s*2\b/, /2[.)]\s*[¿?]?cuales son las caracteristicas/, /\bcaracteristicas de moodle\b/]
  );
  const p1Seg = preg1Slice.sectionText || fullNorm;
  const p1Words = countWords(preg1Slice.sectionText);
  const p1Hits = countKeywordHits(p1Seg, [
    'teleformacion',
    'lms',
    'entorno virtual',
    'moodle',
    'codigo abierto',
    'software libre',
    'constructiv',
    'curso',
    'gestion',
    'ensenanza',
    'aprendizaje',
    'profesor',
    'estudiante',
    'virtual',
  ]);
  let preg1Pts = 0;
  const p1Findings: string[] = [];
  const p1Alerts: string[] = [];
  if (!bajoTextoExtraido) {
    if (p1Words >= 80 && p1Hits >= 6) {
      preg1Pts = 13;
      p1Findings.push(`Desarrollo amplio y fundamentado (~${p1Words} palabras, ${p1Hits} conceptos clave).`);
    } else if ((p1Words >= 40 || preg1Slice.foundHeading) && p1Hits >= 4) {
      preg1Pts = 9;
      p1Findings.push(`Respuesta correcta pero de amplitud media (~${p1Words} palabras).`);
      p1Alerts.push('Falta profundizar más en qué es teleformación y el enfoque pedagógico de Moodle.');
    } else if (p1Hits >= 3) {
      preg1Pts = 4;
      p1Alerts.push(
        'Respuesta superficial (solo define Moodle/teleformación brevemente sin desarrollar utilidad ni características).'
      );
    } else {
      preg1Pts = 0;
      p1Alerts.push('No se identifica respuesta desarrollada para la Pregunta 1.');
    }
  } else {
    preg1Pts = 0;
    p1Alerts.push('Texto insuficiente para evaluar la Pregunta 1.');
  }

  // 4. PREGUNTA 2: CARACTERÍSTICAS E INTERACTIVIDAD (14 pts — penaliza solo listar "foro, quiz y ya")
  const preg2Slice = sliceSectionWindow(
    fullNorm,
    [
      /\bpregunta\s*2\b/,
      /2[.)]\s*[¿?]?cuales son las caracteristicas/,
      /\bcaracteristicas de moodle\b/,
      /\bmetodos interactivos\b/,
    ],
    [/\bpregunta\s*3\b/, /3[.)]\s*[¿?]?por que su uso en cuba/, /\bbrecha digital\b/]
  );
  const p2Seg = preg2Slice.sectionText || fullNorm;
  const p2Words = countWords(preg2Slice.sectionText);
  const p2ToolsHits = countKeywordHits(p2Seg, [
    'foro',
    'cuestionario',
    'quiz',
    'tarea',
    'chat',
    'glosario',
    'encuesta',
    'taller',
    'wiki',
    'retroalimentacion',
    'evaluacion',
  ]);
  const p2FeatureHits = countKeywordHits(p2Seg, [
    'modular',
    'interfaz',
    'accesib',
    'flexible',
    'personaliz',
    'segur',
    'colaborat',
    'seguimiento',
    'permite',
    'facilita',
    'fomenta',
    'interaccion',
  ]);
  let preg2Pts = 0;
  const p2Findings: string[] = [];
  const p2Alerts: string[] = [];
  if (!bajoTextoExtraido) {
    if (p2Words >= 85 && p2ToolsHits >= 4 && p2FeatureHits >= 4) {
      preg2Pts = 14;
      p2Findings.push(
        `Explica características y métodos interactivos con amplitud (~${p2Words} palabras, ${p2ToolsHits} herramientas explicadas).`
      );
    } else if (p2Words >= 45 && p2ToolsHits >= 3 && p2FeatureHits >= 2) {
      preg2Pts = 9;
      p2Findings.push(`Menciona herramientas interactivas (~${p2Words} palabras).`);
      p2Alerts.push('Conviene explicar mejor para qué sirve cada método interactivo, no solo nombrarlos.');
    } else if (p2ToolsHits >= 2 && p2FeatureHits >= 2) {
      preg2Pts = 5;
      p2Alerts.push(
        'Respuesta telegráfica: enumera métodos ("foro, quiz...") o características sin explicar cómo funcionan.'
      );
    } else {
      preg2Pts = 0;
      p2Alerts.push('No se detecta desarrollo suficiente sobre características ni interactividad de Moodle.');
    }
  } else {
    preg2Pts = 0;
    p2Alerts.push('Texto insuficiente para evaluar la Pregunta 2.');
  }

  // 5. PREGUNTA 3: USO EN CUBA Y BRECHA DIGITAL (13 pts)
  const preg3Slice = sliceSectionWindow(
    fullNorm,
    [/\bpregunta\s*3\b/, /3[.)]\s*[¿?]?por que su uso en cuba/, /\buso en cuba\b/, /\bbrecha digital\b/],
    [/\bpregunta\s*4\b/, /\bconclusiones\b/, /\brecomendaciones\b/]
  );
  const p3Seg = preg3Slice.sectionText || fullNorm;
  const p3Words = countWords(preg3Slice.sectionText);
  const p3Hits = countKeywordHits(p3Seg, [
    'cuba',
    'brecha digital',
    'conectividad',
    'acceso',
    'internet',
    'red nacional',
    'movil',
    'telefono',
    'escuela',
    'universidad',
    'preuniversitario',
    'equidad',
    'desigualdad',
    'recursos',
    'datos',
    'soberania',
  ]);
  let preg3Pts = 0;
  const p3Findings: string[] = [];
  const p3Alerts: string[] = [];
  if (!bajoTextoExtraido) {
    const hasCubaAndBrecha = p3Seg.includes('cuba') && p3Seg.includes('brecha');
    if (p3Words >= 75 && hasCubaAndBrecha && p3Hits >= 5) {
      preg3Pts = 13;
      p3Findings.push(`Análisis contextualizado en Cuba y brecha digital (~${p3Words} palabras).`);
    } else if (hasCubaAndBrecha && p3Hits >= 3) {
      preg3Pts = 9;
      p3Findings.push(`Aborda Cuba y brecha digital (~${p3Words} palabras).`);
      p3Alerts.push('Se puede argumentar más el impacto práctico de la brecha digital y cómo mitigarla.');
    } else if (p3Hits >= 3) {
      preg3Pts = 4;
      p3Alerts.push('Falta desarrollar la relación explícita entre el uso en Cuba y la brecha digital.');
    } else {
      preg3Pts = 0;
      p3Alerts.push('No se detecta respuesta sobre el uso en Cuba ni la brecha digital.');
    }
  } else {
    preg3Pts = 0;
    p3Alerts.push('Texto insuficiente para evaluar la Pregunta 3.');
  }

  // 6. PREGUNTA 4: EVIDENCIA MOODLE (20 pts)
  const p4Findings: string[] = [
    `Nota automática registrada en el Aula Virtual: ${autoPreg4}/20 pts (Quizzes: ${proj.evidencia_moodle.cuestionariosHechos}/6, Tareas: ${proj.evidencia_moodle.tareasEntregadas}/6, Foro: ${proj.evidencia_moodle.mensajesForo}).`,
  ];
  const p4Alerts: string[] = [];
  if (autoPreg4 < 12) {
    p4Alerts.push('Participación incompleta en quizzes/tareas/foro del Aula Virtual.');
  }

  // 7. CONCLUSIONES Y RECOMENDACIONES COHERENTES (10 pts)
  const conclSlice = sliceSectionWindow(
    fullNorm,
    [/\bconclusiones\b/, /\bconclusion\b/],
    [/\brecomendaciones\b/, /\bbibliografia\b/, /\banexos\b/]
  );
  const recomSlice = sliceSectionWindow(
    fullNorm,
    [/\brecomendaciones\b/, /\brecomendacion\b/],
    [/\bbibliografia\b/, /\bfuentes\b/, /\banexos\b/]
  );
  const conclWords = countWords(conclSlice.sectionText);
  const recomWords = countWords(recomSlice.sectionText);
  let conclPts = 0;
  const conclFindings: string[] = [];
  const conclAlerts: string[] = [];
  if (!bajoTextoExtraido) {
    if (conclSlice.foundHeading && recomSlice.foundHeading) {
      if (conclWords >= 28 && recomWords >= 25) {
        conclPts = 10;
        conclFindings.push(
          `Conclusiones (~${conclWords} pal.) y Recomendaciones (~${recomWords} pal.) coherentes y completas.`
        );
      } else {
        conclPts = 7;
        conclFindings.push('Presenta ambos apartados (Conclusiones y Recomendaciones).');
        conclAlerts.push('Alguno de los dos apartados es muy breve para sintetizar bien el tema.');
      }
    } else if (conclSlice.foundHeading || recomSlice.foundHeading) {
      conclPts = 5;
      conclAlerts.push(
        conclSlice.foundHeading
          ? 'Presenta Conclusiones, pero falta el apartado explícito de Recomendaciones.'
          : 'Presenta Recomendaciones, pero falta el apartado explícito de Conclusiones.'
      );
    } else {
      conclPts = 0;
      conclAlerts.push('No se detectan los apartados de Conclusiones ni Recomendaciones.');
    }
  } else {
    conclPts = 0;
    conclAlerts.push('Texto insuficiente para evaluar Conclusiones y Recomendaciones.');
  }

  // 8. ANEXOS (CAPTURAS REALES) Y BIBLIOGRAFÍA (10 pts = igual valor que Introducción y Conclusiones)
  const hasBiblioHeading = /\bbibliografia\b|\bfuentes consultadas\b|\breferencias\b/.test(fullNorm);
  const hasAnexosHeading = /\banexos\b|\banexo\b|\bcapturas\b/.test(fullNorm);
  let anexosPts = 0;
  const anexosFindings: string[] = [];
  const anexosAlerts: string[] = [];
  if (!bajoTextoExtraido) {
    if (extracted.imageCount >= 3) {
      anexosPts += 6;
      anexosFindings.push(`${extracted.imageCount} capturas/imágenes detectadas en el archivo (+6 pts).`);
    } else if (extracted.imageCount === 2) {
      anexosPts += 4;
      anexosFindings.push('2 capturas/imágenes detectadas en el archivo (+4 pts).');
      anexosAlerts.push('Incluye al menos 3 capturas (aula, cuestionario/tarea y foro) para obtener el máximo en Anexos.');
    } else if (extracted.imageCount === 1) {
      anexosPts += 2;
      anexosAlerts.push('Solo se detectó 1 imagen; se recomiendan al menos 3 capturas reales en Anexos.');
    } else {
      anexosAlerts.push('No se detectaron imágenes/capturas incrustadas en los Anexos.');
    }
    if (hasAnexosHeading) {
      anexosPts += 2;
      anexosFindings.push('Apartado explícito de Anexos detectado.');
    } else {
      anexosAlerts.push('Falta el encabezado/sección "Anexos".');
    }
    if (hasBiblioHeading) {
      anexosPts += 2;
      anexosFindings.push('Sección de Bibliografía/Fuentes detectada.');
    } else {
      anexosAlerts.push('Falta el apartado de Bibliografía.');
    }
  } else {
    anexosPts = 0;
    anexosAlerts.push('Texto insuficiente para evaluar Anexos y Bibliografía.');
  }
  anexosPts = Math.min(10, Math.round(anexosPts));

  const secciones: ProjectPatternCheckItem[] = [
    {
      id: 'portada',
      titulo: PROJECT_REFERENCE_PATTERN[0].titulo,
      estado:
        portadaPts >= 9 ? 'completo' : portadaPts >= 5 ? 'parcial' : 'incompleto',
      puntosSugeridos: portadaPts,
      maxPuntos: 10,
      hallazgos: portadaFindings,
      alertas: portadaAlerts,
    },
    {
      id: 'introduccion',
      titulo: PROJECT_REFERENCE_PATTERN[1].titulo,
      estado: introPts >= 9 ? 'completo' : introPts >= 5 ? 'parcial' : 'incompleto',
      puntosSugeridos: introPts,
      maxPuntos: 10,
      hallazgos: introFindings,
      alertas: introAlerts,
    },
    {
      id: 'preg1',
      titulo: PROJECT_REFERENCE_PATTERN[2].titulo,
      estado: preg1Pts >= 11 ? 'completo' : preg1Pts >= 7 ? 'parcial' : 'incompleto',
      puntosSugeridos: preg1Pts,
      maxPuntos: 13,
      hallazgos: p1Findings,
      alertas: p1Alerts,
    },
    {
      id: 'preg2',
      titulo: PROJECT_REFERENCE_PATTERN[3].titulo,
      estado: preg2Pts >= 12 ? 'completo' : preg2Pts >= 7 ? 'parcial' : 'incompleto',
      puntosSugeridos: preg2Pts,
      maxPuntos: 14,
      hallazgos: p2Findings,
      alertas: p2Alerts,
    },
    {
      id: 'preg3',
      titulo: PROJECT_REFERENCE_PATTERN[4].titulo,
      estado: preg3Pts >= 11 ? 'completo' : preg3Pts >= 7 ? 'parcial' : 'incompleto',
      puntosSugeridos: preg3Pts,
      maxPuntos: 13,
      hallazgos: p3Findings,
      alertas: p3Alerts,
    },
    {
      id: 'preg4',
      titulo: PROJECT_REFERENCE_PATTERN[5].titulo,
      estado: autoPreg4 >= 15 ? 'completo' : autoPreg4 >= 9 ? 'parcial' : 'incompleto',
      puntosSugeridos: autoPreg4,
      maxPuntos: 20,
      hallazgos: p4Findings,
      alertas: p4Alerts,
    },
    {
      id: 'conclusiones',
      titulo: PROJECT_REFERENCE_PATTERN[6].titulo,
      estado: conclPts >= 9 ? 'completo' : conclPts >= 5 ? 'parcial' : 'incompleto',
      puntosSugeridos: conclPts,
      maxPuntos: 10,
      hallazgos: conclFindings,
      alertas: conclAlerts,
    },
    {
      id: 'anexos',
      titulo: PROJECT_REFERENCE_PATTERN[7].titulo,
      estado: anexosPts >= 8 ? 'completo' : anexosPts >= 4 ? 'parcial' : 'incompleto',
      puntosSugeridos: anexosPts,
      maxPuntos: 10,
      hallazgos: anexosFindings,
      alertas: anexosAlerts,
    },
  ];

  const suggestedParams100: Record<string, number> = {};
  secciones.forEach((sec) => {
    suggestedParams100[sec.id] = sec.puntosSugeridos;
  });

  const suggestedBase100 =
    Math.round(Object.values(suggestedParams100).reduce((a, b) => a + b, 0) * 10) / 10;
  const suggestedBase40 = Math.round(((suggestedBase100 * 40) / 100) * 10) / 10;

  const allAlerts = secciones.flatMap((s) => s.alertas);
  const suggestedFeedback = bajoTextoExtraido
    ? `Revisión comparativa (${extracted.formato}): archivo con muy poco texto extraíble (${palabrasTotales} palabras, ${extracted.imageCount} imágenes). Verifica en el lector si se trata de un PDF escaneado como imagen.`
    : allAlerts.length > 0
    ? `Comparación contra patrón (${suggestedBase100}/100 → ${suggestedBase40}/40 pts; Preg. 4: ${autoPreg4}/20): ${allAlerts
        .slice(0, 4)
        .join(' ')}`
    : `Excelente cumplimiento del patrón de referencia (${suggestedBase100}/100 → ${suggestedBase40}/40 pts; incluye portada estética, desarrollo amplio, conclusiones, recomendaciones y anexos).`;

  const resumenGeneral = bajoTextoExtraido
    ? `Archivo ${extracted.formato} con texto reducido o basado en imágenes (${palabrasTotales} palabras y ${extracted.imageCount} imágenes detectadas). Revisa visualmente en el lector.`
    : `Analizadas ~${palabrasTotales} palabras y ${extracted.imageCount} imágenes en ${extracted.formato}. Propuesta frente al patrón: ${suggestedBase100}/100 (${suggestedBase40}/40 pts).`;

  return {
    archivoNombre: fileName,
    formatoDetectado: extracted.formato,
    palabrasTotales,
    imagenesDetectadas: extracted.imageCount,
    bajoTextoExtraido,
    portadaChecks: {
      escuela: hasEscuela,
      titulo: hasTitulo,
      grupo: hasGrupo,
      integrantes: hasIntegrantes,
      esteticaDetectada,
      sancionHojaBlancaAplicada,
    },
    secciones,
    suggestedParams100,
    suggestedBase100,
    suggestedBase40,
    suggestedFeedback,
    resumenGeneral,
  };
}

export function decodeBase64FileBytes(base64: string): Uint8Array {
  return base64ToUint8Array(base64);
}
