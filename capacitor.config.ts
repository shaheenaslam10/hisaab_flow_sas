import type { CapacitorConfig } from "@capacitor/cli";

const serverUrl =
  process.env.CAPACITOR_SERVER_URL?.trim() || "https://hisab.creamcloud.org";

const config: CapacitorConfig = {
  appId: "com.hisaabflow.app",
  appName: "HisaabFlow",
  webDir: "capacitor-web",
  server: {
    url: serverUrl,
    cleartext: serverUrl.startsWith("http://"),
    androidScheme: "https",
  },
  android: {
    allowMixedContent: false,
    appendUserAgent: " HisaabFlowClient",
    backgroundColor: "#FAF8F4",
  },
};

export default config;
