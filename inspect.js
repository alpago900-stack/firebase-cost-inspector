const ts = require("typescript"),
  fs = require("node:fs"),
  path = require("node:path");
const { parseArgs } = require("node:util");

function inspect(file, source) {
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  if (tree.parseDiagnostics.length) throw Error("Parse error: " + file);
  const names = new Map(),
    spaces = new Set(),
    findings = [],
    subs = new Map();
  for (const s of tree.statements) {
    if (
      !ts.isImportDeclaration(s) ||
      !/^firebase\/firestore(\/lite)?$/.test(s.moduleSpecifier.text)
    )
      continue;
    const b = s.importClause?.namedBindings;
    if (!b) continue;
    if (ts.isNamespaceImport(b)) spaces.add(b.name.text);
    else
      for (const e of b.elements)
        names.set(e.name.text, (e.propertyName || e.name).text);
  }
  function name(e) {
    if (!e) return;
    if (ts.isIdentifier(e)) return names.get(e.text);
    if (ts.isPropertyAccessExpression(e) && spaces.has(e.expression.getText()))
      return e.name.text;
  }
  function visit(n) {
    if (ts.isCallExpression(n)) {
      const op = name(n.expression),
        arg = n.arguments[0];
      if (
        arg &&
        /^(getDocs?|getDocs?FromServer|onSnapshot|setDoc|updateDoc|addDoc|deleteDoc)$/.test(
          op,
        )
      ) {
        const line = tree.getLineAndCharacterOfPosition(n.getStart()).line + 1;
        const warn = (rule, tip) =>
          findings.push({ file, line, op, rule, tip });
        let scope = n.parent,
          loop = false;
        while (scope && !ts.isFunctionLike(scope)) {
          loop ||= ts.isIterationStatement(scope, false);
          scope = scope.parent;
        }
        if (loop)
          warn(
            "LOOP",
            "Count operations per iteration. Cache repeated lookups.",
          );
        const outer = scope?.parent;
        if (
          outer &&
          ts.isCallExpression(outer) &&
          /^(setInterval|.*\.(map|forEach))$/.test(outer.expression.getText())
        )
          warn(
            "REPEAT",
            "Check callback frequency and whether unchanged data can be skipped.",
          );
        if (op === "onSnapshot") {
          if (ts.isExpressionStatement(n.parent))
            warn(
              "CLEANUP",
              "Keep the unsubscribe function and call it on teardown.",
            );
          const key = (scope?.pos ?? -1) + "|" + arg.getText();
          if (subs.has(key))
            warn(
              "DUPLICATE",
              "Similar subscription at line " +
                subs.get(key) +
                ". Check overlap and lifetime.",
            );
          subs.set(key, line);
        }
        if (
          /^getDocs|^onSnapshot/.test(op) &&
          ts.isCallExpression(arg) &&
          (name(arg.expression) === "collection" ||
            (name(arg.expression) === "query" &&
              !arg.arguments.some(
                (a) =>
                  ts.isCallExpression(a) &&
                  ["limit", "limitToLast"].includes(name(a.expression)),
              )))
        )
          warn(
            "BOUND",
            "No visible result cap. Consider pagination for growing collections.",
          );
      }
    }
    ts.forEachChild(n, visit);
  }
  visit(tree);
  return findings;
}

function estimate({
  users,
  sessions,
  queries,
  docs,
  changes,
  writes,
  freeR,
  freeW,
  rateR,
  rateW,
  days,
}) {
  const reads = users * sessions * (queries * Math.max(1, docs) + changes);
  const dailyWrites = users * sessions * writes;
  const cost =
    (days *
      (Math.max(0, reads - freeR) * rateR +
        Math.max(0, dailyWrites - freeW) * rateW)) /
    100000;
  return { reads, dailyWrites, cost };
}
function report(rows) {
  const escape = (s) =>
    String(s)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;");
  const fields = {
    users: ["일 사용자", 1000],
    sessions: ["인당 세션", 2],
    queries: ["세션당 쿼리", 4],
    docs: ["쿼리당 문서", 25],
    changes: ["세션당 추가 과금 읽기", 0],
    writes: ["세션당 쓰기", 5],
    freeR: ["일 무료 읽기", 0],
    freeW: ["일 무료 쓰기", 0],
    rateR: ["읽기 10만 건당 단가", 0.06],
    rateW: ["쓰기 10만 건당 단가", 0.18],
    days: ["기간(일)", 30],
  };
  return `<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Firestore · 비용 분석</title>
<style>body{max-width:980px;margin:auto;padding:5%;font:16px/1.6 system-ui;background:#f3f6fa;color:#132b43}form{display:grid;grid-template-columns:repeat(auto-fit,minmax(155px,1fr));gap:15px}input{display:block;width:90%;padding:7px;font:inherit;border:1px solid #abc;border-radius:6px}output,article{display:block;background:white;border-radius:10px;padding:16px;margin:12px 0;overflow-wrap:anywhere}output{background:#123550;color:#8af3d3;font-size:20px}b{color:#06745f}</style>
<h1>Firestore 비용 시뮬레이터</h1><p>모든 초기값은 예시입니다. 실제 지역 단가와 남은 무료 한도를 입력하세요. 아래 코드 진단과 독립적으로 계산합니다. 인덱스·저장·삭제·네트워크 비용은 제외합니다.</p>
<form>${Object.entries(fields)
    .map(
      ([k, [title, v]]) =>
        "<label>" +
        title +
        '<input required type=number min=0 step=any name="' +
        k +
        '" value="' +
        v +
        '"></label>',
    )
    .join("")}</form>
<output></output><h2>코드 검토 후보 · ${rows.length}</h2>
${rows.map((r) => "<article><b>" + r.rule + " / " + r.op + "</b> · " + escape(r.file) + ":" + r.line + "<br>" + r.tip + "</article>").join("")}
<script>const f=document.querySelector('form');const estimate=${estimate.toString()};
f.oninput=()=>{const a=Object.fromEntries([...new FormData(f)].map(([k,v])=>[k,Number(v)]))
const x=estimate(a);document.querySelector('output').textContent=f.checkValidity()?'일 읽기 '+x.reads.toLocaleString()+' · 일 쓰기 '+x.dailyWrites.toLocaleString()+' · 기간 예상액 '+x.cost.toFixed(2)+' (입력 통화)':'0 이상의 값을 입력하세요'};f.oninput()</script></html>`;
}
function scan(root) {
  const findings = [];
  let files = 0;
  function walk(p) {
    const stat = fs.lstatSync(p);
    if (stat.isSymbolicLink()) return;
    if (stat.isDirectory()) {
      for (const child of fs.readdirSync(p).sort())
        if (
          !child.startsWith(".") &&
          !["node_modules", "dist", "coverage", "build"].includes(child)
        )
          walk(path.join(p, child));
    } else if (stat.isFile() && /\.[cm]?[jt]sx?$/.test(p)) {
      files++;
      findings.push(...inspect(p, fs.readFileSync(p, "utf8")));
    }
  }
  walk(root);
  if (!files) throw Error("No JS/TS files found");
  return { files, findings };
}
if (require.main === module) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { report: { type: "string" }, fail: { type: "boolean" } },
  });
  const result = scan(positionals[0] || ".");
  console.log(JSON.stringify(result, null, 2));
  if (values.report)
    fs.writeFileSync(values.report, report(result.findings), { flag: "wx" });
  if (values.fail && result.findings.length) process.exitCode = 2;
}
module.exports = { inspect, estimate, report, scan };
