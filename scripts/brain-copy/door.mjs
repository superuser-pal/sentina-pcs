import { createServer } from "node:http";
import { connect } from "node:net";

export const CLAUDE_HOSTS = ["api.anthropic.com:443"];

export async function serveDoor({ hosts, log = () => {}, dial = connect }) {
  const sockets = new Set();
  const held = (socket) => { sockets.add(socket); socket.on("error", () => socket.destroy()).on("close", () => sockets.delete(socket)); return socket; };
  const server = createServer((request, response) => { log(`REFUSED ${request.method} by the door`); response.writeHead(403).end(); });
  server.on("connect", (request, inner, head) => {
    held(inner);
    if (!hosts.includes(request.url)) {
      log(`REFUSED a connection to ${JSON.stringify(request.url)}`);
      return inner.end("HTTP/1.1 403 Forbidden\r\nconnection: close\r\n\r\n");
    }
    const at = request.url.lastIndexOf(":");
    const outer = held(dial({ host: request.url.slice(0, at), port: Number(request.url.slice(at + 1)) }));
    outer.once("connect", () => { inner.write("HTTP/1.1 200 Connection Established\r\n\r\n"); outer.write(head); outer.pipe(inner).pipe(outer); });
    outer.once("close", () => inner.destroy());
    inner.once("close", () => outer.destroy());
  });
  await new Promise((done, failed) => server.once("error", failed).listen(0, "127.0.0.1", done));
  const { port } = server.address();
  return { port, url: `http://127.0.0.1:${port}`, close: () => new Promise((done) => { for (const socket of sockets) socket.destroy(); server.close(done); server.closeAllConnections(); }) };
}
