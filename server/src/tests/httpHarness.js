import { Duplex } from 'node:stream';
import { IncomingMessage, ServerResponse } from 'node:http';
import app from '../app.js';

// Exercise the real Express stack without listening on a network socket.
export function httpRequest(path, { method = 'GET', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const bodyChunks = [];
    const socket = new Duplex({ read() {}, write(chunk, _encoding, callback) { callback(); } });
    socket.remoteAddress = '127.0.0.1';
    const req = new IncomingMessage(socket);
    req.method = method; req.url = path; req.httpVersion = '1.1'; req.httpVersionMajor = 1; req.httpVersionMinor = 1;
    const payload = body === undefined ? undefined : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
    req.headers = { host: 'localhost:5001', connection: 'close', ...headers, ...(payload ? { 'content-length': String(payload.length) } : {}) };
    const res = new ServerResponse(req); res.assignSocket(socket);
    const write = res.write.bind(res), end = res.end.bind(res);
    const capture = (chunk, encoding) => { if (typeof chunk === 'string' || Buffer.isBuffer(chunk)) bodyChunks.push(Buffer.from(chunk, typeof encoding === 'string' ? encoding : undefined)); };
    res.write = (chunk, encoding, callback) => { capture(chunk, encoding); return write(chunk, encoding, callback); };
    res.end = (chunk, encoding, callback) => { capture(chunk, encoding); return end(chunk, encoding, callback); };
    const timer = setTimeout(() => { socket.destroy(); reject(new Error(`In-memory HTTP request timed out: ${method} ${path}`)); }, 5000);
    res.once('finish', () => {
      clearTimeout(timer);
      const bodyBytes = Buffer.concat(bodyChunks);
      const rawBody = bodyBytes.toString();
      let parsed; try { parsed = JSON.parse(rawBody); } catch { parsed = rawBody; }
      const responseHeaders = res.getHeaders();
      if (typeof responseHeaders['set-cookie'] === 'string') responseHeaders['set-cookie'] = [responseHeaders['set-cookie']];
      resolve({ status: res.statusCode, headers: responseHeaders, body: parsed, bodyBytes });
      socket.destroy();
    });
    res.once('error', (error) => { clearTimeout(timer); reject(error); });
    app.handle(req, res);
    if (payload) req.push(payload);
    req.complete = true;
    req.push(null);
  });
}
