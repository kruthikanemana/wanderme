// In-page comment toolbar for coding agents. Loaded only in local dev and Vercel preview
// builds (see main.tsx and vite.config.ts); production never ships this file.
//
// Flow: press Comment (or Alt+C), tap any element, write a note. Each note keeps the
// element's source file:line, React component names, text and a selector. Notes stay
// in this browser until you file them as one GitHub issue or copy them as markdown.
import { useCallback, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { type AgentComment, UI_ATTR, captureElement, issueUrl, toMarkdown } from "./capture";

const STORE = "wanderme.agentComments.v1";

function load(): AgentComment[] {
  try {
    const raw = localStorage.getItem(STORE);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as AgentComment[]) : [];
  } catch {
    return [];
  }
}

function save(list: AgentComment[]) {
  try {
    localStorage.setItem(STORE, JSON.stringify(list));
  } catch {
    /* storage full or blocked: keep in memory only */
  }
}

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute(UI_ATTR, "");
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  }
}

function isOwnUi(el: Element | null) {
  return !!el?.closest(`[${UI_ATTR}]`);
}

type Mode = "idle" | "picking" | "writing" | "list";

const panel: React.CSSProperties = {
  position: "fixed",
  left: 12,
  bottom: 64,
  width: "min(360px, calc(100vw - 24px))",
  maxHeight: "min(70vh, 560px)",
  overflow: "auto",
  background: "#fffdf8",
  color: "#1f1a14",
  border: "1px solid #d9cdb8",
  borderRadius: 14,
  boxShadow: "0 12px 40px rgba(0,0,0,.25)",
  padding: 14,
  font: "13px/1.45 system-ui, -apple-system, sans-serif",
  zIndex: 2147483646,
};

const btn: React.CSSProperties = {
  border: "1px solid #d9cdb8",
  background: "#fff",
  color: "#1f1a14",
  borderRadius: 999,
  padding: "6px 12px",
  font: "600 12px system-ui, sans-serif",
  cursor: "pointer",
};

const primary: React.CSSProperties = {
  ...btn,
  background: "#1f1a14",
  color: "#fff",
  borderColor: "#1f1a14",
};

const mono: React.CSSProperties = {
  font: "11px/1.4 ui-monospace, SFMono-Regular, Menlo, monospace",
  color: "#5b4f3f",
  wordBreak: "break-all",
};

function Toolbar() {
  const [mode, setMode] = useState<Mode>("idle");
  const [comments, setComments] = useState<AgentComment[]>(load);
  const [hoverBox, setHoverBox] = useState<DOMRect | null>(null);
  const [target, setTarget] = useState<Element | null>(null);
  const [draft, setDraft] = useState("");
  const [toast, setToast] = useState("");
  const textRef = useRef<HTMLTextAreaElement>(null);

  const flash = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(""), 2200);
  }, []);

  const persist = useCallback((next: AgentComment[]) => {
    setComments(next);
    save(next);
  }, []);

  // Alt+C toggles picking, Escape backs out of whatever is open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey && (e.key === "c" || e.key === "ç" || e.code === "KeyC")) {
        e.preventDefault();
        setMode((m) => (m === "picking" ? "idle" : "picking"));
      } else if (e.key === "Escape") {
        setMode((m) => (m === "idle" ? m : "idle"));
        setHoverBox(null);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  // While picking, swallow the page's own pointer events so a tap selects instead of acting.
  useEffect(() => {
    if (mode !== "picking") return;
    const under = (e: PointerEvent | MouseEvent) => document.elementFromPoint(e.clientX, e.clientY);
    const onMove = (e: PointerEvent) => {
      const el = under(e);
      setHoverBox(el && !isOwnUi(el) ? el.getBoundingClientRect() : null);
    };
    const block = (e: Event) => {
      const el = "clientX" in e ? under(e as MouseEvent) : null;
      if (isOwnUi(el ?? (e.target as Element))) return;
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
    };
    const onUp = (e: PointerEvent) => {
      const el = under(e);
      if (!el || isOwnUi(el)) return;
      block(e);
      setTarget(el);
      setHoverBox(el.getBoundingClientRect());
      setDraft("");
      setMode("writing");
    };
    const opts = { capture: true, passive: false } as const;
    document.addEventListener("pointermove", onMove, true);
    document.addEventListener("pointerdown", block, opts);
    document.addEventListener("mousedown", block, opts);
    document.addEventListener("touchstart", block, opts);
    document.addEventListener("click", block, opts);
    document.addEventListener("mouseup", block, opts);
    document.addEventListener("pointerup", onUp, opts);
    document.documentElement.style.cursor = "crosshair";
    return () => {
      document.removeEventListener("pointermove", onMove, true);
      document.removeEventListener("pointerdown", block, opts);
      document.removeEventListener("mousedown", block, opts);
      document.removeEventListener("touchstart", block, opts);
      document.removeEventListener("click", block, opts);
      document.removeEventListener("mouseup", block, opts);
      document.removeEventListener("pointerup", onUp, opts);
      document.documentElement.style.cursor = "";
      // The click that follows the picking tap can land after this cleanup; eat it too.
      document.addEventListener("click", block, opts);
      window.setTimeout(() => document.removeEventListener("click", block, opts), 400);
    };
  }, [mode]);

  useEffect(() => {
    if (mode === "writing") textRef.current?.focus();
    if (mode !== "writing" && mode !== "picking") setHoverBox(null);
  }, [mode]);

  const widen = () => {
    const parent = target?.parentElement;
    if (!parent || parent === document.body) return;
    setTarget(parent);
    setHoverBox(parent.getBoundingClientRect());
  };

  const addComment = () => {
    if (!target || !draft.trim()) return;
    const c: AgentComment = {
      id: Math.random().toString(36).slice(2, 10),
      createdAt: new Date().toISOString(),
      comment: draft.trim(),
      ...captureElement(target),
    };
    persist([...comments, c]);
    setTarget(null);
    setMode("idle");
    flash(`Saved. ${comments.length + 1} waiting to send.`);
  };

  const fileIssue = async () => {
    if (!comments.length) return;
    const { url, bodyFits } = issueUrl(comments);
    if (!bodyFits) await copy(toMarkdown(comments));
    window.open(url, "_blank", "noopener");
    flash(
      bodyFits ? "Opened GitHub. Press Submit there." : "Too long for a link: copied, paste it in.",
    );
  };

  const copyAll = async () => {
    const ok = await copy(toMarkdown(comments));
    flash(ok ? "Copied. Paste into a Claude thread." : "Copy failed.");
  };

  const preview = target ? captureElement(target) : null;

  return (
    <div {...{ [UI_ATTR]: "" }}>
      {hoverBox && (
        <div
          style={{
            position: "fixed",
            left: hoverBox.left - 2,
            top: hoverBox.top - 2,
            width: hoverBox.width + 4,
            height: hoverBox.height + 4,
            border: "2px solid #e0662f",
            background: "rgba(224,102,47,.08)",
            borderRadius: 6,
            pointerEvents: "none",
            zIndex: 2147483645,
            transition: "all 80ms ease-out",
          }}
        />
      )}

      {mode === "writing" && preview && (
        <div style={panel} role="dialog" aria-label="Comment on element">
          <div style={{ fontWeight: 700, marginBottom: 6 }}>Comment on this element</div>
          <div style={mono}>
            {preview.source ?? "no source stamp"}
            {preview.components.length ? ` · ${preview.components.slice(0, 3).join(" < ")}` : ""}
          </div>
          {preview.text && (
            <div style={{ ...mono, marginTop: 4, color: "#1f1a14" }}>"{preview.text}"</div>
          )}
          <textarea
            ref={textRef}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) addComment();
            }}
            placeholder="What should change here?"
            rows={4}
            style={{
              width: "100%",
              marginTop: 10,
              padding: 8,
              borderRadius: 8,
              border: "1px solid #d9cdb8",
              font: "14px/1.4 system-ui, sans-serif",
              resize: "vertical",
              boxSizing: "border-box",
            }}
          />
          <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
            <button style={primary} onClick={addComment} disabled={!draft.trim()}>
              Save comment
            </button>
            <button style={btn} onClick={widen} title="Select the element around this one">
              Bigger area
            </button>
            <button style={btn} onClick={() => setMode("picking")}>
              Re-pick
            </button>
            <button style={btn} onClick={() => setMode("idle")}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {mode === "list" && (
        <div style={panel} role="dialog" aria-label="Saved comments">
          <div style={{ fontWeight: 700, marginBottom: 8 }}>
            {comments.length
              ? `${comments.length} comment${comments.length > 1 ? "s" : ""} to send`
              : "No comments yet"}
          </div>
          {comments.map((c, i) => (
            <div key={c.id} style={{ borderTop: "1px solid #eee3d0", padding: "8px 0" }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                <strong style={{ fontWeight: 600 }}>
                  {i + 1}. {c.comment}
                </strong>
                <button
                  style={{ ...btn, padding: "2px 8px" }}
                  aria-label="Delete comment"
                  onClick={() => persist(comments.filter((x) => x.id !== c.id))}
                >
                  ×
                </button>
              </div>
              <div style={mono}>{c.source ?? c.selector}</div>
              <div style={mono}>{c.page}</div>
            </div>
          ))}
          {comments.length > 0 && (
            <div style={{ display: "flex", gap: 6, marginTop: 10, flexWrap: "wrap" }}>
              <button style={primary} onClick={fileIssue}>
                File GitHub issue
              </button>
              <button style={btn} onClick={copyAll}>
                Copy markdown
              </button>
              <button
                style={btn}
                onClick={() => {
                  persist([]);
                  setMode("idle");
                  flash("Cleared.");
                }}
              >
                Clear all
              </button>
            </div>
          )}
        </div>
      )}

      {toast && (
        <div
          style={{
            ...panel,
            bottom: 64,
            padding: "8px 12px",
            width: "auto",
            maxWidth: "calc(100vw - 24px)",
          }}
          role="status"
        >
          {toast}
        </div>
      )}

      <div
        style={{
          position: "fixed",
          left: 12,
          bottom: 12,
          display: "flex",
          gap: 6,
          zIndex: 2147483646,
        }}
      >
        <button
          style={
            mode === "picking"
              ? { ...primary, background: "#e0662f", borderColor: "#e0662f" }
              : primary
          }
          onClick={() => setMode((m) => (m === "picking" ? "idle" : "picking"))}
          title="Comment on an element (Alt+C)"
        >
          {mode === "picking" ? "Tap an element… (Esc)" : "💬 Comment"}
        </button>
        <button
          style={btn}
          onClick={() => setMode((m) => (m === "list" ? "idle" : "list"))}
          title="Comments waiting to send"
        >
          {comments.length}
        </button>
      </div>
    </div>
  );
}

export function mountAgentComments() {
  if (document.getElementById("agent-comments-root")) return;
  const host = document.createElement("div");
  host.id = "agent-comments-root";
  host.setAttribute(UI_ATTR, "");
  document.body.appendChild(host);
  createRoot(host).render(<Toolbar />);
}
