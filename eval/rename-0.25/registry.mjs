import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { basename } from "node:path";

const PUBLIC = "https://registry.npmjs.org";

export async function startRegistry(tarballs) {
  const files = new Map(tarballs.map(({ file }) => [basename(file), readFileSync(file)]));
  const state = { published: new Set(), deprecated: {}, refuse: null };
  let origin;

  const packument = (name) => {
    const own = tarballs.filter(({ manifest }) => manifest.name === name && state.published.has(`${name}@${manifest.version}`));
    const versions = Object.fromEntries(own.map(({ manifest, file }) => {
      const bytes = files.get(basename(file));
      const dist = { tarball: `${origin}/-files/${basename(file)}`, shasum: createHash("sha1").update(bytes).digest("hex"), integrity: `sha512-${createHash("sha512").update(bytes).digest("base64")}` };
      return [manifest.version, { ...manifest, ...(state.deprecated[name] === undefined ? {} : { deprecated: state.deprecated[name] }), dist }];
    }));
    return { name, "dist-tags": { latest: Object.keys(versions).at(-1) }, versions };
  };

  const server = createServer(async (request, response) => {
    const path = decodeURIComponent(new URL(request.url, origin).pathname);
    const send = (status, type, body) => { response.writeHead(status, { "content-type": type }); response.end(body); };
    try {
      if (state.refuse?.test(path)) return send(503, "application/json", "{\"error\":\"stopped by the trial\"}");
      if (path.startsWith("/-files/")) return send(200, "application/octet-stream", files.get(basename(path)));
      if (tarballs.some(({ manifest }) => path === `/${manifest.name}`)) return send(200, "application/json", JSON.stringify(packument(path.slice(1))));
      const answer = await fetch(`${PUBLIC}${request.url}`, { headers: { accept: request.headers.accept ?? "*/*" } });
      return send(answer.status, answer.headers.get("content-type") ?? "application/octet-stream", Buffer.from(await answer.arrayBuffer()));
    } catch (error) {
      return send(502, "application/json", JSON.stringify({ error: error.message }));
    }
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  origin = `http://127.0.0.1:${server.address().port}`;
  return { origin, state, stop: () => new Promise((done) => { server.closeAllConnections(); server.close(done); }) };
}
