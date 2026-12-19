import { createRoot } from "react-dom/client";
import "@fontsource/cormorant-garamond/latin-600.css";
import "@fontsource/inter/latin-400.css";
import "./styles.css";
import { APP_NAME } from "@ptl/shared";
createRoot(document.getElementById("root")!).render(
  <main className="grid min-h-dvh place-items-center bg-[#081429] text-[#ffdda1]">
    <h1 className="text-5xl sm:text-7xl">{APP_NAME}</h1>
  </main>,
);
