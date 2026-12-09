// Pure helpers for the agent comment toolbar: read context off a picked element and
// turn saved comments into markdown a coding agent can act on. No React here.

export type AgentComment = {
  id: string;
  createdAt: string;
  comment: string;
  page: string;
  viewport: string;
  build: string;
  tag: string;
  text: string;
  selector: string;
  source: string | null;
  sourceTrail: string[];
  components: string[];
};

export const UI_ATTR = "data-agent-ui";

const TEXT_MAX = 140;

export function elementText(el: Element): string {
  const raw =
    (el as HTMLElement).innerText ??
    el.textContent ??
    el.getAttribute("aria-label") ??
    el.getAttribute("alt") ??
    "";
  const flat = raw.replace(/\s+/g, " ").trim();
  if (flat) return flat.length > TEXT_MAX ? `${flat.slice(0, TEXT_MAX - 1)}…` : flat;
  return el.getAttribute("aria-label") ?? el.getAttribute("title") ?? el.getAttribute("alt") ?? "";
}

export function describeTag(el: Element): string {
  const tag = el.tagName.toLowerCase();
  const id = el.id ? `#${el.id}` : "";
  const role = el.getAttribute("role");
  const aria = el.getAttribute("aria-label");
  const bits = [tag + id];
  if (role) bits.push(`role=${role}`);
  if (aria) bits.push(`aria-label="${aria}"`);
  return bits.join(" ");
}

function cssEscape(s: string): string {
  return typeof CSS !== "undefined" && CSS.escape ? CSS.escape(s) : s.replace(/[^\w-]/g, "\\$&");
}

// Short, readable selector: stops at the first id, otherwise tag:nth-of-type up to 5 levels.
// Tailwind classes are skipped because they are long and shared by many elements.
export function buildSelector(el: Element): string {
  const parts: string[] = [];
  let node: Element | null = el;
  while (node && node.nodeType === 1 && parts.length < 5) {
    const tag = node.tagName.toLowerCase();
    if (tag === "body" || tag === "html") break;
    if (node.id) {
      parts.unshift(`#${cssEscape(node.id)}`);
      break;
    }
    const testId = node.getAttribute("data-testid");
    if (testId) {
      parts.unshift(`[data-testid="${testId}"]`);
      break;
    }
    let part = tag;
    const parent: Element | null = node.parentElement;
    if (parent) {
      const same = Array.from(parent.children).filter((c) => c.tagName === node!.tagName);
      if (same.length > 1) part += `:nth-of-type(${same.indexOf(node) + 1})`;
    }
    parts.unshift(part);
    node = parent;
  }
  return parts.join(" > ");
}

// data-src stamps come from tools/stamp-source.mjs. The element's own stamp says where
// it was written; the trail of distinct parent stamps says which files wrap it.
export function sourceTrail(el: Element, max = 4): string[] {
  const out: string[] = [];
  let node: Element | null = el;
  while (node && out.length < max) {
    const src = node.getAttribute("data-src");
    if (src && !out.some((o) => o.split(":")[0] === src.split(":")[0])) out.push(src);
    else if (src && out.length === 0) out.push(src);
    node = node.parentElement;
  }
  return out;
}

type Fiber = {
  type: unknown;
  return: Fiber | null;
};

function fiberOf(el: Element): Fiber | null {
  const key = Object.keys(el).find((k) => k.startsWith("__reactFiber$"));
  return key ? ((el as unknown as Record<string, Fiber>)[key] ?? null) : null;
}

function nameOf(type: unknown): string | null {
  if (!type) return null;
  if (typeof type === "function") {
    const f = type as { displayName?: string; name?: string };
    return f.displayName || f.name || null;
  }
  if (typeof type === "object") {
    const o = type as { displayName?: string; render?: unknown; type?: unknown };
    return o.displayName || nameOf(o.render) || nameOf(o.type);
  }
  return null;
}

// Library wrappers that tell an agent nothing about our code.
const NOISE =
  /^(Anonymous|Fragment|Suspense|Provider|Consumer|Context|Slot|SlotClone|Primitive\.|Presence|Portal|DismissableLayer|FocusScope|Popper|MatchInner|Match|Outlet|CatchBoundary|ErrorBoundary|QueryClientProvider|RouterProvider|Transitioner|Root|_+)/;

// React component names around the element, closest first, read from React's fiber tree.
// Names survive because agent builds skip minifying (vite.config.ts).
export function componentStack(el: Element, max = 5): string[] {
  const out: string[] = [];
  let f = fiberOf(el);
  while (f && out.length < max) {
    const n = nameOf(f.type);
    if (n && n.length > 1 && !NOISE.test(n) && out[out.length - 1] !== n) out.push(n);
    f = f.return;
  }
  return out;
}

export function captureElement(el: Element): Omit<AgentComment, "id" | "createdAt" | "comment"> {
  const trail = sourceTrail(el);
  return {
    page: `${location.pathname}${location.search}${location.hash}`,
    viewport: `${window.innerWidth}x${window.innerHeight}`,
    build: `${__BUILD_BRANCH__}@${__BUILD_SHA__}`,
    tag: describeTag(el),
    text: elementText(el),
    selector: buildSelector(el),
    source: trail[0] ?? null,
    sourceTrail: trail.slice(1),
    components: componentStack(el),
  };
}

export function toMarkdown(comments: AgentComment[], heading = true): string {
  const lines: string[] = [];
  if (heading) {
    const build = comments[0]?.build ?? "";
    lines.push(`UI comments on WanderMe (${comments.length}), build ${build}`, "");
    lines.push(
      "Each item is a comment left on a live element. Source is file:line of the JSX that rendered it.",
      "",
    );
  }
  comments.forEach((c, i) => {
    lines.push(`### ${i + 1}. ${c.comment.split("\n")[0]}`);
    const rest = c.comment.split("\n").slice(1).join("\n").trim();
    if (rest) lines.push("", rest, "");
    lines.push(
      `- Source: ${c.source ? `\`${c.source}\`` : "unknown (no data-src on this element)"}`,
    );
    if (c.sourceTrail.length)
      lines.push(`- Inside: ${c.sourceTrail.map((s) => `\`${s}\``).join(" < ")}`);
    if (c.components.length) lines.push(`- Components: ${c.components.join(" < ")}`);
    lines.push(`- Element: \`${c.tag}\`${c.text ? ` with text "${c.text}"` : ""}`);
    lines.push(`- Selector: \`${c.selector}\``);
    lines.push(`- Page: \`${c.page}\` at ${c.viewport}`);
    lines.push("");
  });
  return lines.join("\n").trim() + "\n";
}

export const REPO = "kruthikanemana/wanderme";
export const ISSUE_LABEL = "ui-comment";
// GitHub rejects very long new-issue URLs; above this the body goes to the clipboard instead.
const URL_BODY_MAX = 6000;

export function issueUrl(comments: AgentComment[]): { url: string; bodyFits: boolean } {
  const first = comments[0]?.comment.split("\n")[0] ?? "UI comments";
  const title =
    comments.length === 1
      ? `UI: ${first.slice(0, 80)}`
      : `UI: ${comments.length} comments (${first.slice(0, 50)}${first.length > 50 ? "…" : ""})`;
  const md = toMarkdown(comments);
  const bodyFits = md.length <= URL_BODY_MAX;
  const body = bodyFits
    ? md
    : "The comments were copied to your clipboard because they are too long for a link. Paste them here.\n";
  const q = new URLSearchParams({ title, body, labels: ISSUE_LABEL });
  return { url: `https://github.com/${REPO}/issues/new?${q.toString()}`, bodyFits };
}
