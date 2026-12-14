import { createReferenceApi } from "./app";

const port = Number(process.env.PORT ?? 4000);
const app = createReferenceApi();

Bun.serve({ port, fetch: app.fetch });
console.log(`Yatta reference API on http://localhost:${port}`);
console.log("OpenAPI spec: https://yatta.js.org/openapi.json");
