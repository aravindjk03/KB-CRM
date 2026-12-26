// Import cycles make load order matter (a module can see a half-initialised import) and hide coupling.
// This builds the real import graph of the server code (src/lib, src/app/api, scripts and all they import; static,
// re-exported and dynamic imports; type-only imports are erased by the compiler, so they don't count) and fails with
// the exact loop if one comes back. The usual cause: feature code importing lib/jobs instead of lib/queue.
import { existsSync, readdirSync, readFileSync, statSync } from "fs";
import path from "path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(__dirname, "../..");
const SRC = path.join(ROOT, "src");

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = path.join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) ? [p] : [];
  });
}

/** Module specifiers this source needs at runtime. */
export function runtimeImports(source: string, file = "x.tsx"): string[] {
  const out: string[] = [];
  const visit = (n: ts.Node) => {
    if (ts.isImportDeclaration(n)) {
      const c = n.importClause;
      const named = c?.namedBindings && ts.isNamedImports(c.namedBindings) ? c.namedBindings.elements : undefined;
      const typeOnly = c?.isTypeOnly || (named?.length && !c?.name && named.every((e) => e.isTypeOnly));
      if (!typeOnly) out.push((n.moduleSpecifier as ts.StringLiteral).text);
    } else if (ts.isExportDeclaration(n) && n.moduleSpecifier && !n.isTypeOnly) out.push((n.moduleSpecifier as ts.StringLiteral).text);
    else if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword && n.arguments[0] && ts.isStringLiteral(n.arguments[0])) out.push(n.arguments[0].text);
    ts.forEachChild(n, visit);
  };
  visit(ts.createSourceFile(file, source, ts.ScriptTarget.Latest, false, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS));
  return out;
}

function resolve(from: string, spec: string): string | null {
  const base = spec.startsWith("@/") ? path.join(SRC, spec.slice(2)) : spec.startsWith(".") ? path.resolve(path.dirname(from), spec) : null;
  if (!base) return null;
  return [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts"), path.join(base, "index.tsx")].find((p) => existsSync(p) && statSync(p).isFile()) ?? null;
}

/** Every distinct loop a depth-first walk from `roots` finds, as a readable "a → b → a" path. */
export function findCycles(graph: Map<string, string[]>, roots = [...graph.keys()]): string[] {
  const state = new Map<string, "open" | "done">();
  const stack: string[] = [];
  const cycles: string[] = [];
  const walk = (n: string) => {
    state.set(n, "open");
    stack.push(n);
    for (const m of graph.get(n) ?? []) {
      if (state.get(m) === "open") cycles.push([...stack.slice(stack.indexOf(m)), m].join(" → "));
      else if (!state.has(m)) walk(m);
    }
    stack.pop();
    state.set(n, "done");
  };
  for (const n of roots) if (!state.has(n)) walk(n);
  return cycles;
}

describe("import graph", () => {
  it("has no import cycles in the server code", () => {
    const rel = (p: string) => path.relative(ROOT, p);
    const graph = new Map(
      [...files(SRC), ...files(path.join(ROOT, "scripts"))].map((f) => [
        rel(f),
        runtimeImports(readFileSync(f, "utf8"), f).map((s) => resolve(f, s)).filter((p): p is string => p !== null).map(rel),
      ]),
    );
    expect(graph.size).toBeGreaterThan(100); // the walk really found the code
    expect(graph.get("src/lib/jobs.ts")).toContain("src/lib/automation.ts"); // and really resolved imports
    const server = [...graph.keys()].filter((f) => /^(src\/lib|src\/app\/api|scripts)\//.test(f));
    expect(findCycles(graph, server)).toEqual([]);
  });

  it("detects a loop, including one closed by a dynamic import, and ignores type-only imports", () => {
    expect(runtimeImports(`import { a } from "./a"; import type { T } from "./t"; import { type U } from "./u"; export * from "./b"; async () => { await import("./c"); }`)).toEqual(["./a", "./b", "./c"]);
    expect(findCycles(new Map([["a", ["b"]], ["b", ["c"]], ["c", ["a"]], ["d", ["a"]]]))).toEqual(["a → b → c → a"]);
  });
});
