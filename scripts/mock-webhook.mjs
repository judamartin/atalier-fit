// Stand-in for the n8n webhook. Returns image1 as the "composed" image.
// Switch behaviour while it runs: curl localhost:4545/mode/<success|slow|json|500|empty>
import http from "node:http";

const PORT = Number(process.env.MOCK_PORT ?? 4545);
const MODES = ["success", "slow", "json", "500", "empty"];
let mode = "success";

http
  .createServer(async (req, res) => {
    const wanted = req.url?.match(/^\/mode\/(\w+)$/)?.[1];
    if (wanted) {
      if (MODES.includes(wanted)) mode = wanted;
      return res.end(`mode: ${mode}\n`);
    }
    if (req.method !== "POST") return res.writeHead(405).end();

    try {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const form = await new Response(Buffer.concat(chunks), {
        headers: { "content-type": req.headers["content-type"] ?? "" },
      }).formData();
      const summary = [...form].map(([k, v]) => `${k}=${v.type ?? "text"}:${v.size ?? v.length}`);
      const secret = req.headers["x-atelier-secret"] ? "present" : "missing";
      console.log(`[${mode}] ${summary.join(" ")} secret=${secret}`);

      res.on("close", () => {
        if (!res.writableFinished) console.log("client disconnected before the reply");
      });

      if (mode === "json") {
        return res.writeHead(200, { "content-type": "application/json" }).end('{"ok":true}');
      }
      if (mode === "500") return res.writeHead(500).end("workflow failed");
      const image = form.get("image1");
      const type = { "content-type": image.type };
      if (mode === "empty") return res.writeHead(200, { ...type, "content-length": 0 }).end();

      await new Promise((r) => setTimeout(r, mode === "slow" ? 15_000 : 1_500));
      if (res.destroyed) return;
      res.writeHead(200, type).end(Buffer.from(await image.arrayBuffer()));
    } catch (err) {
      console.error(err);
      if (!res.headersSent) res.writeHead(400).end();
    }
  })
  .listen(PORT, "localhost", () => console.log(`Mock webhook on http://localhost:${PORT}`));
