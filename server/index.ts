import "dotenv/config";
import { createServer } from "node:http";
import { handleAI } from "../src/server/ai";

const port = Number(process.env.PORT || 8787);
const server = createServer(async (req, res) => {
  if (req.method !== "POST" || req.url !== "/api/ai") {
    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Маршрут не найден." }));
    return;
  }
  let raw = "";
  req.on("data", chunk => {
    raw += chunk.toString();
    if (raw.length > 100_000) {
      res.writeHead(413, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Запрос слишком большой." }));
      req.destroy();
    }
  });
  req.on("end", async () => {
    try {
      const input = JSON.parse(raw || "{}");
      const result = await handleAI(input);
      res.writeHead(result.status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(result.body));
    } catch {
      res.writeHead(400, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Некорректный JSON-запрос." }));
    }
  });
});

server.listen(port, "127.0.0.1", () => {
  process.stdout.write(`Local AI API listening on http://127.0.0.1:${port}\n`);
});
