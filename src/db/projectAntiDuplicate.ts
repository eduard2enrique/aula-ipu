import { createHash } from 'node:crypto';
import { inflateRawSync, inflateSync } from 'node:zlib';

export interface ProjectContentFingerprint {
  version: number;
  formato: 'DOCX' | 'PPTX' | 'PDF' | 'LEGACY' | 'UNKNOWN';
  fileSha256: string;
  bodySha256: string;
  bodyChars: number;
  shingles: string[];
  mediaHashes: string[];
}

export interface DuplicateProjectCheckResult {
  isDuplicate: boolean;
  reason?: string;
  matchType?: 'exact_file' | 'exact_body' | 'high_text_similarity' | 'cloned_media';
  similarityPct?: number;
}

const FINGERPRINT_VERSION = 1;
const MAX_SHINGLES = 2500;
const MAX_MEDIA_HASHES = 64;
const MIN_MEDIA_BYTES = 6144;

function sha256Hex(data: Buffer | string): string {
  return createHash('sha256').update(data).digest('hex');
}

function shortShingleHash(shingle: string): string {
  return createHash('sha256').update(shingle).digest('hex').slice(0, 10);
}

function normalizeTextForFingerprint(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function decodeXmlEntities(xml: string): string {
  return xml
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : ' ';
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : ' ';
    });
}

function extractXmlTagsText(xml: string, tagName: string): string {
  const escaped = tagName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}>`, 'gi');
  const parts: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = regex.exec(xml)) !== null) {
    const chunk = decodeXmlEntities(match[1].replace(/<[^>]+>/g, '')).trim();
    if (chunk) parts.push(chunk);
  }
  return parts.join(' ');
}

function parseZipEntriesForFingerprint(
  zipBuf: Buffer,
  shouldKeepTextEntry: (name: string) => boolean,
  shouldKeepMediaEntry: (name: string) => boolean
): {
  textEntries: Array<{ name: string; content: string }>;
  mediaHashes: string[];
} {
  let eocdOffset = -1;
  const minSearch = Math.max(0, zipBuf.length - 65560);
  for (let i = zipBuf.length - 22; i >= minSearch; i--) {
    if (
      zipBuf[i] === 0x50 &&
      zipBuf[i + 1] === 0x4b &&
      zipBuf[i + 2] === 0x05 &&
      zipBuf[i + 3] === 0x06
    ) {
      eocdOffset = i;
      break;
    }
  }

  const textEntries: Array<{ name: string; content: string }> = [];
  const mediaHashSet = new Set<string>();
  if (eocdOffset < 0 || eocdOffset + 22 > zipBuf.length) {
    return { textEntries, mediaHashes: [] };
  }

  const cdSize = zipBuf.readUInt32LE(eocdOffset + 12);
  const cdOffset = zipBuf.readUInt32LE(eocdOffset + 16);
  const cdEnd = Math.min(zipBuf.length, cdOffset + cdSize);

  let pos = cdOffset;
  while (pos + 46 <= cdEnd) {
    if (zipBuf.readUInt32LE(pos) !== 0x02014b50) break;
    const method = zipBuf.readUInt16LE(pos + 10);
    const compressedSize = zipBuf.readUInt32LE(pos + 20);
    const fileNameLen = zipBuf.readUInt16LE(pos + 28);
    const extraLen = zipBuf.readUInt16LE(pos + 30);
    const commentLen = zipBuf.readUInt16LE(pos + 32);
    const localHeaderOffset = zipBuf.readUInt32LE(pos + 42);

    const nameStart = pos + 46;
    if (nameStart + fileNameLen > cdEnd) break;
    const name = zipBuf.subarray(nameStart, nameStart + fileNameLen).toString('utf8');
    pos = nameStart + fileNameLen + extraLen + commentLen;

    const wantText = shouldKeepTextEntry(name);
    const wantMedia = shouldKeepMediaEntry(name) && mediaHashSet.size < MAX_MEDIA_HASHES;
    if (!wantText && !wantMedia) continue;

    if (localHeaderOffset + 30 > zipBuf.length) continue;
    if (zipBuf.readUInt32LE(localHeaderOffset) !== 0x04034b50) continue;

    const lhNameLen = zipBuf.readUInt16LE(localHeaderOffset + 26);
    const lhExtraLen = zipBuf.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + lhNameLen + lhExtraLen;
    const dataEnd = Math.min(zipBuf.length, dataStart + compressedSize);
    if (dataEnd <= dataStart) continue;

    const compressedSlice = zipBuf.subarray(dataStart, dataEnd);
    let rawEntry: Buffer | null = null;
    try {
      if (method === 0) {
        rawEntry = compressedSlice;
      } else if (method === 8) {
        rawEntry = inflateRawSync(compressedSlice);
      }
    } catch {
      rawEntry = null;
    }

    if (!rawEntry || rawEntry.length === 0) continue;

    if (wantMedia && rawEntry.length >= MIN_MEDIA_BYTES) {
      mediaHashSet.add(sha256Hex(rawEntry));
    }
    if (wantText) {
      textEntries.push({ name, content: rawEntry.toString('utf8') });
    }
  }

  return { textEntries, mediaHashes: Array.from(mediaHashSet) };
}

function decodePdfStringLiteral(raw: string): string {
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
    let out = '';
    for (let i = 2; i + 1 < bytes.length; i += 2) {
      out += String.fromCharCode((bytes[i] << 8) | bytes[i + 1]);
    }
    return out;
  }

  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (b >= 32 || b === 10 || b === 13 || b === 9) {
      out += String.fromCharCode(b);
    }
  }
  return out;
}

function parseToUnicodeCMap(cmapStr: string): Map<number, string> {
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

function decodeHexWithFontMap(hex: string, fontMap?: Map<number, string>): string {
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
  if (clean.length % 4 === 0 && clean.startsWith('feff')) {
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

function extractTextFromPdfStream(
  streamStr: string,
  fontMaps?: Map<string, Map<number, string>>
): string {
  let i = 0;
  let outText = '';
  let inText = false;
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
          const decoded = decodeHexWithFontMap(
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

    if (/^ET(?![A-Za-z0-9_])/.test(rest)) {
      if (!hadHexChars && outText && !outText.endsWith(' ')) {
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
          if (outText && !outText.endsWith(' ')) outText += ' ';
        } else if (dx - prevX > thresh || dx < prevX - curFontSize * 0.5) {
          if (outText && !outText.endsWith(' ')) outText += ' ';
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
        if (
          hasPos &&
          (Math.abs(ty - prevY) > 4 || tx < prevX - 10 || tx - prevX > curFontSize * 0.6)
        ) {
          if (outText && !outText.endsWith(' ')) outText += ' ';
        }
        prevX = tx;
        prevY = ty;
        hasPos = true;
      }
      i += tmMatch[0].length;
      continue;
    }

    if (/^T\*(?![A-Za-z0-9_])/.test(rest)) {
      if (outText && !outText.endsWith(' ')) outText += ' ';
      i += 2;
      continue;
    }

    i++;
  }

  return outText.replace(/\s+/g, ' ').trim();
}

function extractPdfContent(pdfBuf: Buffer): { fullText: string; mediaHashes: string[] } {
  const latin1 = pdfBuf.toString('latin1');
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
      if (/\/FlateDecode\b/i.test(header) || body.includes('beginbfchar') || body.includes('beginbfrange')) {
        const absStreamPos = om.index + om[0].indexOf('stream') + 6;
        let sStart = absStreamPos;
        if (pdfBuf[sStart] === 0x0d && pdfBuf[sStart + 1] === 0x0a) sStart += 2;
        else if (pdfBuf[sStart] === 0x0a || pdfBuf[sStart] === 0x0d) sStart += 1;
        let sEnd = om.index + om[0].lastIndexOf('endstream');
        if (sEnd > sStart && pdfBuf[sEnd - 1] === 0x0a) sEnd--;
        if (sEnd > sStart && pdfBuf[sEnd - 1] === 0x0d) sEnd--;
        if (sEnd > sStart) {
          const raw = pdfBuf.subarray(sStart, sEnd);
          let txt = '';
          if (/\/FlateDecode\b/i.test(header)) {
            try {
              txt = inflateSync(raw).toString('latin1');
            } catch {
              try {
                txt = inflateRawSync(raw).toString('latin1');
              } catch {
                txt = '';
              }
            }
          } else {
            txt = raw.toString('latin1');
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
        const parsed = parseToUnicodeCMap(tuStream);
        if (parsed.size > 0) fontMaps.set(fontName, parsed);
      }
    }
  }

  const streamRegex = /(<<[\s\S]{0,1400}?>>)?\s*stream\r?\n([\s\S]*?)\r?\n?endstream/g;
  const extractedTexts: string[] = [];
  const mediaHashSet = new Set<string>();

  let match: RegExpExecArray | null;
  while ((match = streamRegex.exec(latin1)) !== null) {
    const dict = match[1] || '';
    const streamTokenOffset = match[0].indexOf('stream');
    if (streamTokenOffset < 0) continue;

    let start = match.index + streamTokenOffset + 6;
    if (pdfBuf[start] === 0x0d && pdfBuf[start + 1] === 0x0a) start += 2;
    else if (pdfBuf[start] === 0x0a || pdfBuf[start] === 0x0d) start += 1;

    let end = match.index + match[0].lastIndexOf('endstream');
    if (end > start && pdfBuf[end - 1] === 0x0a) end--;
    if (end > start && pdfBuf[end - 1] === 0x0d) end--;
    if (end <= start) continue;

    const rawSlice = pdfBuf.subarray(start, end);

    if (/\/Subtype\s*\/Image\b/i.test(dict)) {
      if (rawSlice.length >= MIN_MEDIA_BYTES && mediaHashSet.size < MAX_MEDIA_HASHES) {
        mediaHashSet.add(sha256Hex(rawSlice));
      }
      continue;
    }

    let streamStr = '';
    if (/\/FlateDecode\b/i.test(dict)) {
      try {
        streamStr = inflateSync(rawSlice).toString('latin1');
      } catch {
        try {
          streamStr = inflateRawSync(rawSlice).toString('latin1');
        } catch {
          streamStr = '';
        }
      }
    } else {
      streamStr = rawSlice.toString('latin1');
    }

    if (streamStr && /\bBT\b[\s\S]*\bET\b/.test(streamStr)) {
      const txt = extractTextFromPdfStream(streamStr, fontMaps);
      if (txt.trim()) extractedTexts.push(txt);
    }
  }

  return {
    fullText: extractedTexts.join(' '),
    mediaHashes: Array.from(mediaHashSet),
  };
}

function extractLegacyOfficeText(buf: Buffer): string {
  const utf16Runs = buf
    .toString('utf16le')
    .match(/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9][A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9 ,.;:()\-_/]{14,}/g);
  const asciiRuns = buf
    .toString('latin1')
    .match(/[A-Za-z0-9][A-Za-z0-9 ,.;:()\-_/]{18,}/g);
  return [...(utf16Runs || []), ...(asciiRuns || [])].join(' ');
}

function buildBodyShingles(normalizedBody: string): string[] {
  const words = normalizedBody.split(' ').filter((w) => w.length >= 2);
  if (words.length < 5) return [];
  const shingleSet = new Set<string>();
  for (let i = 0; i <= words.length - 5; i++) {
    const windowStr = `${words[i]} ${words[i + 1]} ${words[i + 2]} ${words[i + 3]} ${words[i + 4]}`;
    shingleSet.add(shortShingleHash(windowStr));
    if (shingleSet.size >= MAX_SHINGLES) break;
  }
  return Array.from(shingleSet);
}

export function buildProjectFingerprint(buf: Buffer, fileName: string): ProjectContentFingerprint {
  const fileSha256 = sha256Hex(buf);
  const lower = fileName.toLowerCase();
  const isZipMagic = buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b;
  const isPdfMagic =
    buf.length >= 5 && buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46;

  let formato: ProjectContentFingerprint['formato'] = 'UNKNOWN';
  let bodyRawText = '';
  let mediaHashes: string[] = [];

  if (lower.endsWith('.docx') || (isZipMagic && !lower.endsWith('.pptx'))) {
    const parsed = parseZipEntriesForFingerprint(
      buf,
      (name) => name === 'word/document.xml',
      (name) => name.startsWith('word/media/') && !name.endsWith('/')
    );
    const docEntry = parsed.textEntries.find((e) => e.name === 'word/document.xml');
    if (docEntry) {
      formato = 'DOCX';
      const fullText = extractXmlTagsText(docEntry.content, 'w:t');
      const normFull = normalizeTextForFingerprint(fullText);
      // Skip initial cover-page slice when substantial content exists so editing cover names doesn't evade check
      bodyRawText =
        normFull.length >= 900
          ? normFull.slice(Math.min(340, Math.floor(normFull.length * 0.14)))
          : normFull;
      mediaHashes = parsed.mediaHashes;
    }
  }

  if (formato === 'UNKNOWN' && (lower.endsWith('.pptx') || isZipMagic)) {
    const parsed = parseZipEntriesForFingerprint(
      buf,
      (name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name),
      (name) => name.startsWith('ppt/media/') && !name.endsWith('/')
    );
    if (parsed.textEntries.length > 0) {
      formato = 'PPTX';
      parsed.textEntries.sort((a, b) => {
        const na = Number(a.name.match(/slide(\d+)/i)?.[1] || 0);
        const nb = Number(b.name.match(/slide(\d+)/i)?.[1] || 0);
        return na - nb;
      });
      // Skip slide 1 (cover) if presentation has multiple slides
      const bodySlides =
        parsed.textEntries.length > 1 ? parsed.textEntries.slice(1) : parsed.textEntries;
      bodyRawText = normalizeTextForFingerprint(
        bodySlides.map((s) => extractXmlTagsText(s.content, 'a:t')).join(' ')
      );
      mediaHashes = parsed.mediaHashes;
    }
  }

  if (formato === 'UNKNOWN' && (lower.endsWith('.pdf') || isPdfMagic)) {
    formato = 'PDF';
    const pdfParsed = extractPdfContent(buf);
    const normFull = normalizeTextForFingerprint(pdfParsed.fullText);
    bodyRawText =
      normFull.length >= 900
        ? normFull.slice(Math.min(340, Math.floor(normFull.length * 0.14)))
        : normFull;
    mediaHashes = pdfParsed.mediaHashes;
  }

  if (formato === 'UNKNOWN' && (lower.endsWith('.doc') || lower.endsWith('.ppt'))) {
    formato = 'LEGACY';
    const normFull = normalizeTextForFingerprint(extractLegacyOfficeText(buf));
    bodyRawText =
      normFull.length >= 900
        ? normFull.slice(Math.min(280, Math.floor(normFull.length * 0.12)))
        : normFull;
  }

  const bodyChars = bodyRawText.length;
  const bodySha256 = bodyChars >= 220 ? sha256Hex(bodyRawText) : '';
  const shingles = buildBodyShingles(bodyRawText);

  return {
    version: FINGERPRINT_VERSION,
    formato,
    fileSha256,
    bodySha256,
    bodyChars,
    shingles,
    mediaHashes,
  };
}

export function serializeProjectFingerprint(fp: ProjectContentFingerprint): string {
  return JSON.stringify(fp);
}

export function parseProjectFingerprint(raw: string | null | undefined): ProjectContentFingerprint | null {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const parsed = JSON.parse(raw) as Partial<ProjectContentFingerprint>;
    if (!parsed || typeof parsed.fileSha256 !== 'string' || parsed.version !== FINGERPRINT_VERSION) {
      return null;
    }
    return {
      version: FINGERPRINT_VERSION,
      formato: parsed.formato || 'UNKNOWN',
      fileSha256: parsed.fileSha256,
      bodySha256: typeof parsed.bodySha256 === 'string' ? parsed.bodySha256 : '',
      bodyChars: typeof parsed.bodyChars === 'number' ? parsed.bodyChars : 0,
      shingles: Array.isArray(parsed.shingles) ? parsed.shingles.map(String) : [],
      mediaHashes: Array.isArray(parsed.mediaHashes) ? parsed.mediaHashes.map(String) : [],
    };
  } catch {
    return null;
  }
}

export function compareProjectFingerprints(
  incoming: ProjectContentFingerprint,
  existing: ProjectContentFingerprint
): DuplicateProjectCheckResult {
  if (incoming.fileSha256 && existing.fileSha256 && incoming.fileSha256 === existing.fileSha256) {
    return {
      isDuplicate: true,
      matchType: 'exact_file',
      similarityPct: 100,
      reason:
        'Archivo duplicado detectado: este mismo documento ya fue entregado previamente por otro equipo del aula. Cada equipo debe presentar su propio proyecto original.',
    };
  }

  if (
    incoming.bodyChars >= 220 &&
    incoming.bodySha256 &&
    existing.bodySha256 &&
    incoming.bodySha256 === existing.bodySha256
  ) {
    return {
      isDuplicate: true,
      matchType: 'exact_body',
      similarityPct: 100,
      reason:
        'Contenido duplicado detectado: el desarrollo de este archivo coincide íntegramente con otro proyecto ya entregado en el aula (aunque se haya cambiado la portada o el nombre del archivo).',
    };
  }

  let textContainment = 0;
  let textJaccard = 0;
  if (incoming.shingles.length >= 25 && existing.shingles.length >= 25) {
    const existingSet = new Set(existing.shingles);
    let shared = 0;
    for (const sh of incoming.shingles) {
      if (existingSet.has(sh)) shared += 1;
    }
    const minLen = Math.min(incoming.shingles.length, existing.shingles.length);
    const unionLen = incoming.shingles.length + existing.shingles.length - shared;
    textContainment = minLen > 0 ? shared / minLen : 0;
    textJaccard = unionLen > 0 ? shared / unionLen : 0;

    if (textContainment >= 0.55 || textJaccard >= 0.45) {
      const pct = Math.min(99, Math.round(Math.max(textContainment, textJaccard) * 100));
      return {
        isDuplicate: true,
        matchType: 'high_text_similarity',
        similarityPct: pct,
        reason: `Plagio o duplicado detectado (${pct}% de coincidencia textual): el contenido coincide con un proyecto ya entregado por otro equipo del curso. Redacta y sube una versión original.`,
      };
    }
  }

  if (incoming.mediaHashes.length >= 2 && existing.mediaHashes.length >= 2) {
    const existingMediaSet = new Set(existing.mediaHashes);
    let sharedMedia = 0;
    for (const mh of incoming.mediaHashes) {
      if (existingMediaSet.has(mh)) sharedMedia += 1;
    }
    const minMedia = Math.min(incoming.mediaHashes.length, existing.mediaHashes.length);
    const mediaContainment = minMedia > 0 ? sharedMedia / minMedia : 0;

    if (
      (sharedMedia >= 2 && textContainment >= 0.25) ||
      (sharedMedia >= 3 && mediaContainment >= 0.75)
    ) {
      const pct = Math.min(99, Math.round(Math.max(mediaContainment, textContainment) * 100));
      return {
        isDuplicate: true,
        matchType: 'cloned_media',
        similarityPct: pct,
        reason:
          'Anexos o capturas duplicadas detectadas: este documento reutiliza las mismas imágenes y estructura de otro proyecto ya entregado en el aula.',
      };
    }
  }

  return { isDuplicate: false };
}
