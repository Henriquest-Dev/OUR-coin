import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/plus-jakarta-sans/index.css";
import "./index.css";
import App from "./App.tsx";
import { registerPwa } from "./lib/pwa.ts";
import { applyBigText } from "./lib/prefs.ts";

registerPwa();
applyBigText();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
