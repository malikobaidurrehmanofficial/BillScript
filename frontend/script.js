const SAMPLE = `INVOICE "ABC Electronics"

ITEM "Laptop" PRICE 100000 QTY 2
ITEM "Mouse" PRICE 2000 QTY 3
ITEM "Keyboard" PRICE 3000 QTY 2

DISCOUNT 10%
TAX 5%
SHIPPING 500

GENERATE`;

function money(value) { return Number(value || 0).toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2}); }
function sourceBox() { return document.querySelector("#source"); }
function loadSample() { if (sourceBox()) sourceBox().value = SAMPLE; }
function clearSource() { if (sourceBox()) sourceBox().value = ""; }
async function compileSource() {
  const source = sourceBox()?.value || "";
  const status = document.querySelector("#status");
  if (status) status.textContent = "Compiling…";
  try {
    const response = await fetch("/api/compile", {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({source})});
    const data = await response.json();
    sessionStorage.setItem("billScriptResult", JSON.stringify(data));
    if (status) status.textContent = data.success ? "Compilation successful" : (data.error?.message || "Compilation failed");
    renderCompiler(data);
    renderInvoice(data.success ? data.execution : null);
    renderTree(data.ast);
    return data;
  } catch (error) { if (status) status.textContent = `Backend unavailable: ${error.message}`; }
}
function renderCompiler(data) {
  const tokens = document.querySelector("#tokens");
  if (tokens) tokens.innerHTML = (data.tokens || []).map(t => `<tr><td>${t.type?.name || t.type}</td><td>${t.value ?? ""}</td><td>${t.line}:${t.column}</td></tr>`).join("");
  const ast = document.querySelector("#ast-json"); if (ast) ast.textContent = JSON.stringify(data.ast, null, 2);
  const semantic = document.querySelector("#semantic"); if (semantic) semantic.textContent = data.semantic_valid ? "Semantic analysis passed" : "Not reached";
  const ir = list => (list || []).map((x, i) => `${String(i + 1).padStart(2, "0")}  ${x.result ? x.result + " = " : ""}${x.opcode} ${(x.args || []).join(", ")}`).join("\n");
  document.querySelector("#original-ir")?.replaceChildren(document.createTextNode(ir(data.original_ir)));
  document.querySelector("#optimized-ir")?.replaceChildren(document.createTextNode(ir(data.optimized_ir)));
  const errors = document.querySelector("#errors"); if (errors) errors.textContent = data.error ? `${data.error.stage}: ${data.error.message}` : "";
}
function renderInvoice(invoice) {
  const name = document.querySelectorAll(".invoice-name");
  const rows = document.querySelector("#invoice-items");
  if (!invoice) {
    name.forEach(x => x.textContent = "No invoice generated");
    if (rows) rows.innerHTML = "";
    ["subtotal", "discount", "tax", "shipping", "grand-total"].forEach(id => {
      const el = document.querySelector(`#${id}`);
      if (el) el.textContent = money(0);
    });
    return;
  }
  name.forEach(x => x.textContent = invoice.invoice_name);
  if (rows) rows.innerHTML = invoice.items.map(i => `<tr><td>${i.name}</td><td>${money(i.price)}</td><td>${i.quantity}</td><td>${money(i.line_total)}</td></tr>`).join("");
  [["subtotal", invoice.subtotal],["discount", invoice.discount],["tax", invoice.tax],["shipping", invoice.shipping],["grand-total", invoice.grand_total]].forEach(([id, value]) => { const el = document.querySelector(`#${id}`); if (el) el.textContent = money(value); });
}
function renderTree(ast) {
  const root = document.querySelector("#ast-tree"); if (!root || !ast) return;
  const children = [{label: "Invoice: " + ast.name, children: ast.statements.map(s => ({label: (s.node_type || "Statement") + (s.name ? ": " + s.name : ""), children: []}))}];
  const node = (item) => `<li><span>${item.label}</span>${item.children?.length ? `<ul>${item.children.map(node).join("")}</ul>` : ""}</li>`;
  root.innerHTML = children.map(node).join("");
  const preorder = document.querySelector("#preorder");
  if (preorder) preorder.textContent = [children[0].label, ...children[0].children.map(child => child.label)].join(" → ");
}
function showStoredResult() { const raw = sessionStorage.getItem("billScriptResult"); if (raw) { const data = JSON.parse(raw); renderCompiler(data); renderInvoice(data.success ? data.execution : null); renderTree(data.ast); } }
document.addEventListener("DOMContentLoaded", () => { if (sourceBox() && !sourceBox().value) loadSample(); showStoredResult(); document.querySelector("#compile")?.addEventListener("click", compileSource); document.querySelector("#sample")?.addEventListener("click", loadSample); document.querySelector("#clear")?.addEventListener("click", clearSource); document.querySelector("#print")?.addEventListener("click", () => window.print()); });
