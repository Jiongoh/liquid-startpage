import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { GlassEffects } from "@/components/glass/glass-effects";
import { ThemeProvider } from "@/components/theme-provider";
import "./index.css";
import App from "./App";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ThemeProvider defaultTheme="system" storageKey="safari-homepage-theme">
      <GlassEffects />
      <App />
    </ThemeProvider>
  </StrictMode>
);
