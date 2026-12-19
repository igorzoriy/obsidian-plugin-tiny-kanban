import esbuild from "esbuild";
import builtins from "builtin-modules";
import { copyFile, mkdir, rm } from "node:fs/promises";

const prod = process.argv[2] === "production";
const outdir = "dist";

/** Copy manifest.json next to the bundle after every build. */
const copyManifest = {
  name: "copy-manifest",
  setup(build) {
    build.onEnd(async (result) => {
      if (result.errors.length) return;
      await copyFile("manifest.json", `${outdir}/manifest.json`);
    });
  },
};

if (prod) await rm(outdir, { recursive: true, force: true });
await mkdir(outdir, { recursive: true });

const ctx = await esbuild.context({
  entryPoints: [
    { in: "src/main.ts", out: "main" },
    { in: "src/styles.css", out: "styles" },
  ],
  outdir,
  bundle: true,
  external: ["obsidian", "electron", "@codemirror/*", "@lezer/*", ...builtins],
  format: "cjs",
  target: "es2020",
  logLevel: "info",
  sourcemap: prod ? false : "inline",
  treeShaking: true,
  plugins: [copyManifest],
});

if (prod) {
  await ctx.rebuild();
  await ctx.dispose();
} else {
  await ctx.watch();
}
