import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsConfigPaths from "vite-tsconfig-paths";
import { nitro } from "nitro/vite";

export default defineConfig({
  plugins: [
    tsConfigPaths({ projects: ["./tsconfig.json"] }),
    tailwindcss(),
    tanstackStart({
      // Route TanStack Start's server entry through src/server.ts (our SSR error wrapper).
      server: { entry: "./src/server.ts" },
    }),
    viteReact(),
    nitro(),
  ],
  resolve: {
    // BlockNote is built on ProseMirror + TipTap. If Vite's dep optimizer ever
    // loads two copies of any of these (which happens with a stale optimize
    // cache on a long-running dev server), the editor throws cryptic errors like
    // "Cannot read properties of undefined (reading 'node')". Forcing a single
    // instance of each package makes the editor resilient to that.
    dedupe: [
      "react",
      "react-dom",
      "@tiptap/core",
      "@tiptap/pm",
      "prosemirror-model",
      "prosemirror-state",
      "prosemirror-view",
      "prosemirror-transform",
      "@blocknote/core",
      "@blocknote/react",
      "@blocknote/mantine",
    ],
  },
  optimizeDeps: {
    // Pre-bundle the editor stack together so it is optimized as one unit and
    // stays consistent across HMR reloads. (@tiptap/* are pulled in transitively
    // and must not be listed directly — @tiptap/pm has no root export.)
    include: ["@blocknote/core", "@blocknote/react", "@blocknote/mantine"],
  },
});
