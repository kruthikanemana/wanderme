import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "@tanstack/react-router";
import { getRouter } from "./router";
import "./styles.css";

const router = getRouter();

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element");
createRoot(root).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);

// Comment toolbar for coding agents: local dev and Vercel previews only. In production
// __AGENT_TOOLS__ is false, so this branch and its chunk are dropped from the build.
if (__AGENT_TOOLS__) {
  void import("./agent-comments/AgentComments").then((m) => m.mountAgentComments());
}
