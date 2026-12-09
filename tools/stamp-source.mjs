// Babel plugin used only in local dev and Vercel preview builds (see vite.config.ts).
// Adds data-src="src/path/File.tsx:LINE" to every plain HTML element written in JSX,
// so the in-page comment toolbar can tell a coding agent exactly where an element lives.
// Production builds never load this plugin, so the public site carries no file paths.
import path from "node:path";

export default function stampSource({ types: t }) {
  return {
    name: "wanderme-stamp-source",
    visitor: {
      JSXOpeningElement(p, state) {
        const name = p.node.name;
        // Only host elements (div, button...) reach the DOM; components may drop unknown props.
        if (name.type !== "JSXIdentifier" || !/^[a-z]/.test(name.name)) return;
        const file = state.filename;
        if (!file || file.includes("node_modules") || !p.node.loc) return;
        const has = p.node.attributes.some(
          (a) => a.type === "JSXAttribute" && a.name && a.name.name === "data-src",
        );
        if (has) return;
        const rel = path
          .relative(state.cwd || process.cwd(), file)
          .split(path.sep)
          .join("/");
        p.node.attributes.push(
          t.jsxAttribute(
            t.jsxIdentifier("data-src"),
            t.stringLiteral(`${rel}:${p.node.loc.start.line}`),
          ),
        );
      },
    },
  };
}
