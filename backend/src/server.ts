import Fastify from "fastify";
import fastifyStatic from "@fastify/static";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { registerApi } from "./routes.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

const app = Fastify({
  logger: true,
  bodyLimit: 20 * 1024 * 1024, // 20 MB, damit grössere CSV-Importe durchgehen
});

await registerApi(app);

// Frontend-Build (frontend/dist) mit ausliefern -> ein einziger Prozess auf dem Raspi.
const frontendDist = join(__dirname, "..", "..", "frontend", "dist");
if (existsSync(frontendDist)) {
  await app.register(fastifyStatic, { root: frontendDist });

  // SPA-Fallback: alles, was nicht /api ist, liefert index.html.
  app.setNotFoundHandler((req, reply) => {
    if (req.raw.url?.startsWith("/api")) {
      reply.code(404).send({ error: "Not found" });
      return;
    }
    reply.sendFile("index.html");
  });
} else {
  app.log.warn(
    `Frontend-Build nicht gefunden (${frontendDist}). Zuerst 'npm run build' ausführen. Im Dev-Modus liefert Vite das Frontend.`,
  );
}

const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? "0.0.0.0"; // 0.0.0.0 -> im ganzen (W)LAN erreichbar

app
  .listen({ port, host })
  .then(() => app.log.info(`index-card läuft auf http://${host}:${port}`))
  .catch((err) => {
    app.log.error(err);
    process.exit(1);
  });
