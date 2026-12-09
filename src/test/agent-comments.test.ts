import {
  buildSelector,
  issueUrl,
  sourceTrail,
  toMarkdown,
  type AgentComment,
} from "@/agent-comments/capture";

const sample = (over: Partial<AgentComment> = {}): AgentComment => ({
  id: "a1",
  createdAt: "2026-12-09T10:00:00Z",
  comment: "Make the badge warmer\nand larger on phones",
  page: "/journey?mode=sample",
  viewport: "390x844",
  build: "preview@abc1234",
  tag: "small",
  text: "2 places",
  selector: "button > span > small",
  source: "src/components/journey/JourneyMap.tsx:353",
  sourceTrail: ["src/components/journey/JourneyViewer.tsx:343"],
  components: ["Button"],
  ...over,
});

describe("agent comments", () => {
  it("writes markdown an agent can act on", () => {
    const md = toMarkdown([sample()]);
    expect(md).toContain("### 1. Make the badge warmer");
    expect(md).toContain("and larger on phones");
    expect(md).toContain("`src/components/journey/JourneyMap.tsx:353`");
    expect(md).toContain("Inside: `src/components/journey/JourneyViewer.tsx:343`");
    expect(md).toContain('with text "2 places"');
    expect(md).toContain("390x844");
  });

  it("builds a labelled GitHub issue link and falls back when too long", () => {
    const { url, bodyFits } = issueUrl([sample()]);
    expect(bodyFits).toBe(true);
    const u = new URL(url);
    expect(u.pathname).toBe("/kruthikanemana/wanderme/issues/new");
    expect(u.searchParams.get("labels")).toBe("ui-comment");
    expect(u.searchParams.get("title")).toBe("UI: Make the badge warmer");
    const long = Array.from({ length: 40 }, (_, i) =>
      sample({ id: String(i), comment: "x".repeat(200) }),
    );
    expect(issueUrl(long).bodyFits).toBe(false);
  });

  it("reads source stamps and a short selector from the DOM", () => {
    document.body.innerHTML = `<main data-src="src/A.tsx:1"><div data-src="src/B.tsx:5"><p>one</p><p data-src="src/B.tsx:9">two</p></div></main>`;
    const el = document.querySelectorAll("p")[1]!;
    expect(sourceTrail(el)).toEqual(["src/B.tsx:9", "src/A.tsx:1"]);
    expect(buildSelector(el)).toBe("main > div > p:nth-of-type(2)");
  });
});
