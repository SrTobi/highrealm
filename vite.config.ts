import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const pages = mode === "pages";
  if (pages) {
    const server = loadEnv(mode, process.cwd()).VITE_GAME_SERVER_URL;
    if (server) {
      const url = new URL(server);
      if (
        url.protocol !== "https:" ||
        (server !== url.origin && server !== url.origin + "/")
      ) {
        throw new Error(
          "VITE_GAME_SERVER_URL must be an HTTPS origin without a path or credentials.",
        );
      }
    }
  }
  return {
    // Relative URLs work on both user sites and project sites under /repo/.
    base: pages ? "./" : "/",
    build: {
      outDir: pages ? "dist-pages" : "dist",
      license: { fileName: "THIRD-PARTY-NOTICES.md" },
    },
  };
});
