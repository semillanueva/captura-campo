// Configuración de Vite (la herramienta que arma la app) + modo PWA.
// La PWA hace que la app se pueda instalar en el celular como ícono
// y que abra aunque no haya señal (guarda sus propios archivos).
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate", // cuando subes una versión nueva, el celular la toma solo
      manifest: {
        name: "Captura de campo",
        short_name: "Captura",
        description: "Captura de datos agronómicos en campo",
        lang: "es",
        start_url: "/",
        display: "standalone",
        background_color: "#f4f6f1",
        theme_color: "#2f6b3a",
        icons: [{ src: "icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any maskable" }],
      },
    }),
  ],
});
