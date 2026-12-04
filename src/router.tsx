import { QueryClient } from "@tanstack/react-query";
import { createHashHistory, createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

// Hash routing (/#/journey) is for hosts that can't rewrite unknown paths to index.html.
// Real hosts with an SPA rewrite should leave VITE_HASH_ROUTER unset to get clean URLs.
const useHash = import.meta.env["VITE_HASH_ROUTER"] === "1";

export const getRouter = () => {
  const queryClient = new QueryClient();
  return createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreloadStaleTime: 0,
    ...(useHash ? { history: createHashHistory() } : {}),
  });
};
