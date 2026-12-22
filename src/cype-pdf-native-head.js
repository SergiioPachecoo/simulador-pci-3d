// ============================================================================
// LECTOR PDF CYPE 100% NATIVO EN NAVEGADOR (CERO CDN / FUNCIONA OFFLINE Y CSP)
// Descomprime streams FlateDecode con DecompressionStream nativo del navegador,
// decodifica cadenas PDF (octales WinAnsi + hex) y reconstruye la red 3D CYPE
// ============================================================================

async function inflatePdfStreamBytes(rawSlice) {
  // Try 'deflate' (zlib wrapper 0x78) first, then 'deflate-raw' skipping 2-byte header
  const modes = [
    { fmt: 'deflate', data: rawSlice },
    { fmt: 'deflate-raw', data: rawSlice.subarray(2, Math.max(2, rawSlice.length - 4)) },
    { fmt: 'deflate-raw', data: rawSlice.subarray(2) }
  ];
  for (const m of modes) {
    try {
      const ds = new DecompressionStream(m.fmt);
      const writer = ds.writable.getWriter();
      writer.write(m.data).catch(() => {});
      writer.close().catch(() => {});
      const reader = ds.readable.getReader();
      const chunks = [];
      let total = 0;
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        if (value) { chunks.push(value); total += value.length; }
      }
      if (total > 0) {
        const out = new Uint8Array(total);
        let off = 0;
        for (const c of chunks) { out.set(c, off); off += c.length; }
        return new TextDecoder('iso-8859-1').decode(out);
      }
    } catch (_) {}
  }
  return '';
}

function decodePdfLiteralString(s) {
  // Decode octal escapes like \301 -> Á, \363 -> ó, \262 -> ² and standard escapes
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch !== '\\') {
      out += ch;
      continue;
    }
    i++;
    if (i >= s.length) break;
    const nxt = s[i];
    if (nxt >= '0' && nxt <= '7') {
      let oct = nxt;
      if (i + 1 < s.length && s[i + 1] >= '0' && s[i + 1] <= '7') oct += s[++i];
      if (i + 1 < s.length && s[i + 1] >= '0' && s[i + 1] <= '7') oct += s[++i];
      out += String.fromCharCode(parseInt(oct, 8));
    } else if (nxt === 'n') out += '\n';
    else if (nxt === 'r') out += '\r';
    else if (nxt === 't') out += '\t';
    else out += nxt;
  }
  return out;
}

async function parseCypePdfFile(file) {
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  const latin1 = new TextDecoder('iso-8859-1').decode(bytes);

  const chunks = [];
  let pos = 0;
  while (true) {
    const idx = latin1.indexOf('stream', pos);
    if (idx < 0) break;
    let after = idx + 6;
    if (after < latin1.length && (latin1[after] === '\r' || latin1[after] === '\n')) {
      if (latin1[after] === '\r' && latin1[after + 1] === '\n') after += 2;
      else after += 1;
      const endIdx = latin1.indexOf('endstream', after);
      if (endIdx > after) {
        const len = endIdx - after;
        if (len > 6 && len < 650000) {
          let streamContent = '';
          if (bytes[after] === 0x78) {
            streamContent = await inflatePdfStreamBytes(bytes.subarray(after, endIdx));
          } else {
            streamContent = latin1.slice(after, endIdx);
          }
          if (streamContent && (streamContent.includes('Tj') || streamContent.includes('TJ'))) {
            const tjRx = /\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj|\[([^\]]+)\]\s*TJ/g;
            let m;
            let pageTxt = '';
            while ((m = tjRx.exec(streamContent)) !== null) {
              if (m[1] !== undefined) {
                pageTxt += decodePdfLiteralString(m[1]) + ' ';
              } else if (m[2] !== undefined) {
                const subRx = /\(([^()\\]*(?:\\.[^()\\]*)*)\)/g;
                let sm;
                while ((sm = subRx.exec(m[2])) !== null) {
                  pageTxt += decodePdfLiteralString(sm[1]);
                }
                pageTxt += ' ';
              }
            }
            if (pageTxt.trim().length > 0) chunks.push(pageTxt);
          }
        }
        pos = endIdx + 9;
        continue;
      }
    }
    pos = idx + 6;
  }

  const fullText = chunks.join('\n');
  if (!fullText || fullText.length < 40) {
    throw new Error('No se detectó texto vectorial seleccionable en este PDF. Exporta el listado directamente desde CYPE Fire Hydraulic Systems en PDF vectorial.');
  }
  return parseCypeExtractedText(fullText, file.name);
}
