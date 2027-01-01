import { build } from "esbuild";
import { resolve } from "node:path";
import {
  mkdirSync,
  cpSync,
  writeFileSync,
  readdirSync,
  readFileSync,
} from "node:fs";
const path = resolve(process.argv[2] || "outputs/BriefReady");
mkdirSync(path, { recursive: true });
for (const file of readdirSync("drizzle").filter((s) => s.endsWith(".sql")))
  cpSync("drizzle/" + file, path + "/db/" + file);
cpSync("public", path + "/client", { recursive: true });
const shared = { bundle: true, minify: true, legalComments: "eof" };
await build({
  ...shared,
  platform: "node",
  target: "node24",
  entryPoints: ["desktop/server.mjs"],
  outfile: path + "/server.cjs",
  plugins: [
    {
      name: "local",
      setup(b) {
        b.onResolve({ filter: /^(cloudflare:workers|\.\.\/access)$/ }, () => ({
          path: resolve("desktop/store.mjs"),
        }));
      },
    },
  ],
});
await build({
  ...shared,
  entryPoints: ["desktop/client.jsx"],
  external: ["/ridge.webp"],
  platform: "browser",
  target: "es2022",
  splitting: true,
  format: "esm",
  outdir: path + "/client",
  loader: { ".woff2": "file" },
  define: { "process.env.NODE_ENV": '"production"' },
});
writeFileSync(
  path + "/client/index.html",
  '<!doctype html><html lang="en"><head><title>BriefReady • Team workspace</title><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="icon" href="/favicon.svg"><link rel="stylesheet" href="/client.css"></head><body><div id="root"></div><script type="module" src="/client.js"></script></body></html>',
);
writeFileSync(
  path + "/Start-BriefReady.cmd",
  [
    "@echo off",
    'cd /d "%~dp0"',
    "where node >nul 2>&1 || (echo Install Node.js 24 LTS, then run this file again. & pause & exit /b 1)",
    'node -e "process.exit(Number(process.versions.node.split(\x27.\x27)[0])>=24?0:1)" || (echo Node.js 24 or newer is required. & pause & exit /b 1)',
    'start "" /b cmd /c "timeout /t 2 /nobreak >nul & start http://127.0.0.1:4178/"',
    "node server.cjs",
    "pause",
  ].join("\r\n"),
);
for (let name of [
  "ws",
  "otpauth",
  "@noble/hashes",
  "qrcode",
  "pngjs",
  "dijkstrajs",
  "react",
  "react-dom",
  "lucide-react",
  "i18next",
  "react-i18next",
  "@fontsource-variable/inter",
  "scheduler",
  "@babel/runtime",
  "html-parse-stringify",
  "void-elements",
]) {
  try {
    const f = readdirSync("node_modules/" + name).find((f) =>
      /^licen[cs]e/i.test(f),
    );
    if (f)
      cpSync(
        "node_modules/" + name + "/" + f,
        path + "/licenses/" + name.replace("/", "-") + ".txt",
      );
  } catch {}
}
cpSync("desktop/GUIDE.md", path + "/README.md");

await build({
  platform: "node",
  format: "esm",
  target: "node24",
  entryPoints: ["desktop/verify.mjs"],
  bundle: true,
  banner: {
    js: "import {createRequire} from 'node:module';const require=createRequire(import.meta.url);",
  },
  outfile: path + "/verify.mjs",
});
