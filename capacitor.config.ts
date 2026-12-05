import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "org.jaimalharpratisthan.jaipdftools",
  appName: "Jai PDF Tools",
  webDir: "out",
  bundledWebRuntime: false,
  server: {
    androidScheme: "https"
  }
};

export default config;
