/**
 * Workers 靜態資產對 Range 請求一律回 200 全檔；iOS Safari 播 <video> 要求伺服器回 206。
 * withRange 把一個 200 的資產回應依請求的單段 Range 切成 206，其他情況原樣回傳（RFC 9110 §14）。
 */

/** 解析單段 bytes Range；格式不合或多段回 null（照規範忽略），起點超出檔長回 'unsatisfiable'。 */
export function parseRange(header, size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(String(header ?? '').trim());
  if (!match || (match[1] === '' && match[2] === '')) return null;
  if (match[1] === '') {
    const suffix = Number(match[2]);
    if (suffix === 0) return 'unsatisfiable';
    return { start: Math.max(0, size - suffix), end: size - 1 };
  }
  const start = Number(match[1]);
  const end = match[2] === '' ? size - 1 : Math.min(Number(match[2]), size - 1);
  if (match[2] !== '' && Number(match[2]) < start) return null;
  if (start >= size) return 'unsatisfiable';
  return { start, end };
}

export async function withRange(request, response) {
  if (response.status !== 200) return response;
  const headers = new Headers(response.headers);
  headers.set('accept-ranges', 'bytes');
  const header = request.headers.get('range');
  if (!header) return new Response(response.body, { status: 200, headers });

  const body = await response.arrayBuffer();
  const range = parseRange(header, body.byteLength);
  if (range === null) return new Response(body, { status: 200, headers });
  if (range === 'unsatisfiable') {
    headers.set('content-range', `bytes */${body.byteLength}`);
    headers.delete('content-length');
    return new Response(null, { status: 416, headers });
  }
  const slice = body.slice(range.start, range.end + 1);
  headers.set('content-range', `bytes ${range.start}-${range.end}/${body.byteLength}`);
  headers.set('content-length', String(slice.byteLength));
  return new Response(slice, { status: 206, headers });
}
