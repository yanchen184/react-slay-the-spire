import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { withRange } from '../src/range.js';

const BODY = new Uint8Array(Array.from({ length: 100 }, (_, i) => i));
const asset = () => new Response(BODY, { status: 200, headers: { 'content-type': 'video/mp4', etag: '"abc"' } });
const get = (range) => new Request('https://spire.yanchen.app/media/a.mp4', range ? { headers: { range } } : {});
const bytes = async (response) => [...new Uint8Array(await response.arrayBuffer())];

describe('影片的 Range 請求', () => {
  it('沒帶 Range 回 200 全檔，並宣告支援 Range', async () => {
    const response = await withRange(get(), asset());
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('accept-ranges'), 'bytes');
    assert.equal(response.headers.get('content-type'), 'video/mp4');
    assert.equal((await bytes(response)).length, 100);
  });

  it('bytes=0-1 回 206 與前兩個位元組（Safari 播影片前的探測）', async () => {
    const response = await withRange(get('bytes=0-1'), asset());
    assert.equal(response.status, 206);
    assert.equal(response.headers.get('content-range'), 'bytes 0-1/100');
    assert.equal(response.headers.get('content-length'), '2');
    assert.equal(response.headers.get('content-type'), 'video/mp4');
    assert.deepEqual(await bytes(response), [0, 1]);
  });

  it('開放結尾 bytes=90- 回到檔尾', async () => {
    const response = await withRange(get('bytes=90-'), asset());
    assert.equal(response.headers.get('content-range'), 'bytes 90-99/100');
    assert.deepEqual(await bytes(response), [90, 91, 92, 93, 94, 95, 96, 97, 98, 99]);
  });

  it('結尾超過檔長時截到檔尾', async () => {
    const response = await withRange(get('bytes=98-500'), asset());
    assert.equal(response.headers.get('content-range'), 'bytes 98-99/100');
    assert.deepEqual(await bytes(response), [98, 99]);
  });

  it('後綴 bytes=-3 回最後三個位元組', async () => {
    const response = await withRange(get('bytes=-3'), asset());
    assert.equal(response.headers.get('content-range'), 'bytes 97-99/100');
    assert.deepEqual(await bytes(response), [97, 98, 99]);
  });

  it('起點超過檔長回 416', async () => {
    const response = await withRange(get('bytes=100-'), asset());
    assert.equal(response.status, 416);
    assert.equal(response.headers.get('content-range'), 'bytes */100');
  });

  it('看不懂或多段的 Range 照規範忽略，回 200 全檔', async () => {
    for (const range of ['bytes=0-1,5-6', 'items=0-1', 'bytes=5-2']) {
      const response = await withRange(get(range), asset());
      assert.equal(response.status, 200, range);
      assert.equal((await bytes(response)).length, 100, range);
    }
  });

  it('資產不是 200（例如 404）原樣回傳', async () => {
    const missing = new Response('not found', { status: 404 });
    const response = await withRange(get('bytes=0-1'), missing);
    assert.equal(response.status, 404);
  });
});

describe('Worker 路由', () => {
  const env = { ASSETS: { fetch: async () => asset() } };

  it('/media/ 的 Range 請求回 206', async () => {
    const { default: worker } = await import('../src/worker.js');
    const response = await worker.fetch(get('bytes=0-1'), env);
    assert.equal(response.status, 206);
    assert.equal(response.headers.get('content-range'), 'bytes 0-1/100');
  });

  it('/media/ 以外的靜態檔原樣交給資產', async () => {
    const { default: worker } = await import('../src/worker.js');
    const response = await worker.fetch(new Request('https://spire.yanchen.app/index.html', { headers: { range: 'bytes=0-1' } }), env);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('accept-ranges'), null);
  });
});
