import ts from "typescript";

// Reads the app's own code for its texts: every key given to t(), tn() and msg(), and any visible text that skipped them.
// languages.test.ts uses both, so a feature can't ship with text the other languages don't have.

/** Attributes and props whose text people see or hear. */
const SHOWN = new Set(["aria-label", "title", "placeholder", "data-placeholder", "label", "message", "alt", "confirmLabel", "cancelLabel",
  "minusLabel", "plusLabel", "doneLabel", "text", "detail"]);

/** Text that is the same in every language: names, and the keys on a keyboard. ("0" stands for a value in a template.) */
const SAME = new Set(["Korimal", "Korimal Pro", "RezPoint Inc.", "0 RezPoint Inc.", "Claude:", "ChatGPT", "Claude", "Esc", "Enter", "Ctrl", "Alt",
  "Alt+N"]);

/** Whether text needs translating at all: Korean is the same for everyone. */
const letters = (s: string) => /(?!\p{Script=Hangul})\p{L}/u.test(s.replace(/&\w+;/g, ""));

/** Whether a string anywhere in the code reads like text for people: two words with a capital first, or a sentence. */
const readsLikeText = (s: string) => /^[A-Z“][\p{L}'’]*[ ,].*\p{L}/u.test(s) || /\p{L} .*\p{L}[.!?…]$/u.test(s);

export interface CodeTexts {
  /** Each key and the first place it's used. */
  keys: Map<string, string>;
  /** The keys only tn() uses, for one of something: a translation has it under the text for more ("{ one, other }"). */
  ones: Set<string>;
  /** Visible text outside t(), tn() and msg(), with its place. */
  loose: string[];
}

export function textsIn(sources: Record<string, string>): CodeTexts {
  const keys = new Map<string, string>();
  const ones = new Set<string>();
  const loose: string[] = [];
  for (const [file, code] of Object.entries(sources)) {
    const source = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const place = (node: ts.Node) => `${file}:${source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1}`;
    const add = (node: ts.Node, to: (key: string) => void = (key) => { if (!keys.has(key)) keys.set(key, place(node)); }) => {
      // t(short ? "One text" : "Another") has two keys.
      if (ts.isStringLiteralLike(node)) to(node.text);
      else if (ts.isConditionalExpression(node)) { add(node.whenTrue, to); add(node.whenFalse, to); }
      else if (ts.isTemplateExpression(node)) loose.push(`${place(node)} a text put together: ${node.getText(source)}`);
    };
    const flag = (node: ts.Node, text: string) => {
      const plain = text.trim();
      if (letters(plain) && !SAME.has(plain)) loose.push(`${place(node)} ${plain}`);
    };
    /** The strings a shown attribute can be: a literal, a template, either side of a condition. */
    const shown = (node: ts.Node): void => {
      if (ts.isStringLiteralLike(node)) flag(node, node.text);
      else if (ts.isTemplateExpression(node)) {
        flag(node, [node.head.text, ...node.templateSpans.map((s) => s.literal.text)].join(" "));
        node.templateSpans.forEach((s) => shown(s.expression));
      } else if (ts.isConditionalExpression(node)) { shown(node.whenTrue); shown(node.whenFalse); }
      else if (ts.isBinaryExpression(node)) {
        // In a comparison (tab === "notes") the string isn't shown.
        const joins = [ts.SyntaxKind.PlusToken, ts.SyntaxKind.QuestionQuestionToken, ts.SyntaxKind.BarBarToken, ts.SyntaxKind.AmpersandAmpersandToken];
        if (joins.includes(node.operatorToken.kind)) { shown(node.left); shown(node.right); }
      } else if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isNonNullExpression(node)) shown(node.expression);
    };
    const visit = (node: ts.Node): void => {
      if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node) || ts.isTypeNode(node)) return;
      if (ts.isCallExpression(node)) {
        const name = ts.isIdentifier(node.expression) ? node.expression.text : node.expression.getText(source);
        if (name === "t" || name === "msg") add(node.arguments[0]);
        if (name === "tn") { add(node.arguments[1], (key) => ones.add(key)); add(node.arguments[2]); }
        if (/^(t|msg|tn)$/.test(name)) { node.arguments.slice(name === "tn" ? 3 : 1).forEach(visit); if (name !== "tn") visit(node.arguments[0]); return; }
        // What a console or a thrown error says is for developers, and what Amplitude is told (src/site/count.ts) for its charts.
        if (/^(console\.|track$)/.test(name)) return;
      }
      if (ts.isNewExpression(node) && node.expression.getText(source) === "Error") return;
      if (ts.isJsxText(node)) flag(node, node.text);
      else if (ts.isJsxExpression(node) && node.expression && ts.isJsxElement(node.parent)) shown(node.expression);
      else if (ts.isJsxAttribute(node) && SHOWN.has(node.name.getText(source)) && node.initializer) {
        shown(ts.isJsxExpression(node.initializer) ? node.initializer.expression ?? node.initializer : node.initializer);
      } else if (ts.isPropertyAssignment(node) && SHOWN.has(node.name.getText(source))) shown(node.initializer);
      else if (ts.isStringLiteralLike(node) && !inText(node) && readsLikeText(node.text)) flag(node, node.text);
      else if (ts.isTemplateExpression(node) && !inText(node)) {
        const text = [node.head.text, ...node.templateSpans.map((s) => s.literal.text)].join("0");
        if (readsLikeText(text)) flag(node, text);
      }
      ts.forEachChild(node, visit);
    };
    const inText = (node: ts.Node): boolean => {
      for (let up = node.parent; up; up = up.parent) {
        if (ts.isCallExpression(up) && /^(t|tn|msg)$/.test(up.expression.getText(source))) return true;
        if (ts.isFunctionLike(up) || ts.isStatement(up)) return false;
      }
      return false;
    };
    visit(source);
  }
  return { keys, ones: new Set([...ones].filter((key) => !keys.has(key))), loose: [...new Set(loose)] };
}
