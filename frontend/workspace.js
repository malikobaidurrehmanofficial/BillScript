(() => {
    "use strict";

    const SOURCE_KEY = "billScriptSource";
    const RESULT_KEY = "billScriptResult";

    const STAGES = [
        {
            id: "lexer",
            num: "01",
            name: "Lexical Analysis",
            shortName: "Lexer",
            desc: "Scans raw source characters into categorized tokens with line and column positions.",
            icon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="4" y1="6" x2="20" y2="6"></line><line x1="4" y1="12" x2="14" y2="12"></line><line x1="4" y1="18" x2="18" y2="18"></line></svg>`,
        },
        {
            id: "parser",
            num: "02",
            name: "Syntax Analysis",
            shortName: "Parser",
            desc: "Validates token order using BillScript's LL(1) recursive-descent parser and builds the AST directly (no separate concrete parse tree is generated).",
            icon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="16 18 22 12 16 6"></polyline><polyline points="8 6 2 12 8 18"></polyline></svg>`,
        },
        {
            id: "ast",
            num: "03",
            name: "Abstract Syntax Tree",
            shortName: "AST",
            desc: "Interactive hierarchical graph representing the actual InvoiceNode and statement objects produced by the parser.",
            icon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="2" width="6" height="5" rx="1"></rect><rect x="2" y="17" width="6" height="5" rx="1"></rect><rect x="16" y="17" width="6" height="5" rx="1"></rect><path d="M12 7v5m0 0H5v5m7-5h7v5"></path></svg>`,
        },
        {
            id: "semantic",
            num: "04",
            name: "Semantic Analysis",
            shortName: "Semantic",
            desc: "Checks domain rules including finite non-negative values, whole-number quantities, unique optional clauses, percentage bounds, and fixed discount limits.",
            icon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path><polyline points="9 12 11 14 15 10"></polyline></svg>`,
        },
        {
            id: "ir",
            num: "05",
            name: "Intermediate Representation",
            shortName: "IR",
            desc: "Original linear three-address-like instructions generated from the validated AST before optimization.",
            icon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"></rect><polyline points="7 9 10 12 7 15"></polyline><line x1="12" y1="15" x2="17" y2="15"></line></svg>`,
        },
        {
            id: "optimizer",
            num: "06",
            name: "Code Optimization",
            shortName: "Optimizer",
            desc: "Applies local constant folding, constant propagation, copy propagation, and algebraic identities while preserving the interpreter instruction contract.",
            icon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg>`,
        },
        {
            id: "output",
            num: "07",
            name: "Final Output",
            shortName: "Output",
            desc: "Invoice calculation produced directly by executing the optimized IR in BillScript's Decimal-based interpreter.",
            icon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="8" y1="13" x2="16" y2="13"></line><line x1="8" y1="17" x2="14" y2="17"></line></svg>`,
        },
    ];

    const KEYWORD_TOKENS = new Set([
        "INVOICE", "ITEM", "PRICE", "QTY", "DISCOUNT", "TAX", "SHIPPING", "GENERATE", "FIXED",
    ]);
    const LITERAL_TOKENS = new Set(["STRING", "NUMBER"]);
    const SYMBOL_TOKENS = new Set(["PERCENT", "MINUS"]);

    const ERROR_STAGE_MAP = {
        input: "lexer",
        lexical: "lexer",
        syntax: "parser",
        semantic: "semantic",
        execution: "output",
        compiler: "lexer",
    };

    const wsState = {
        view: "editor",
        activeStage: "lexer",
        result: null,
        tokenSearch: "",
        tokenCategory: "ALL",
        optMode: "side-by-side", // "side-by-side" | "optimized" | "original"
        outputMode: "normal", // "normal" | "json"
        astLoadedForResult: null,
    };

    function el(id) {
        return document.getElementById(id);
    }

    function h(tag, attrs = {}, children = []) {
        const node = document.createElement(tag);
        for (const [k, v] of Object.entries(attrs)) {
            if (v === null || v === undefined || v === false) continue;
            if (k === "class") node.className = v;
            else if (k === "text") node.textContent = String(v);
            else if (k === "html") node.innerHTML = v;
            else if (k.startsWith("on") && typeof v === "function") node.addEventListener(k.slice(2), v);
            else node.setAttribute(k, v === true ? "" : String(v));
        }
        for (const child of Array.isArray(children) ? children : [children]) {
            if (child === null || child === undefined || child === false) continue;
            node.appendChild(typeof child === "string" ? document.createTextNode(child) : child);
        }
        return node;
    }

    function formatMoney(value) {
        if (typeof window.money === "function") {
            return window.money(value);
        }
        return Number(value || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }

    function tokenTypeName(token) {
        return token?.type?.name || token?.type || "";
    }

    function tokenCategory(typeName) {
        if (KEYWORD_TOKENS.has(typeName)) return "KEYWORD";
        if (LITERAL_TOKENS.has(typeName)) return "LITERAL";
        if (SYMBOL_TOKENS.has(typeName)) return "SYMBOL";
        return "SPECIAL";
    }

    function countAstNodes(ast) {
        if (!ast || typeof ast !== "object") return 0;
        let total = 1;
        for (const val of Object.values(ast)) {
            if (Array.isArray(val) && val.length > 0 && val.every((v) => v && typeof v === "object" && !Array.isArray(v))) {
                for (const item of val) total += countAstNodes(item);
            } else if (val && typeof val === "object" && !Array.isArray(val) && ("node_type" in val || "line" in val)) {
                total += countAstNodes(val);
            }
        }
        return total;
    }

    function formatInstruction(ins) {
        if (!ins) return "";
        const args = (ins.args || []).join(", ");
        return ins.result ? `${ins.result} = ${ins.opcode} ${args}` : `${ins.opcode} ${args}`;
    }

    function irDiffMeta(orig, opt) {
        if (!orig && opt) return { changed: true, tag: "ADDED" };
        if (orig && !opt) return { changed: true, tag: "REMOVED" };
        if (!orig && !opt) return { changed: false, tag: "" };

        const same = orig.opcode === opt.opcode
            && (orig.result || null) === (opt.result || null)
            && JSON.stringify(orig.args || []) === JSON.stringify(opt.args || []);
        if (same) return { changed: false, tag: "" };

        if (opt.opcode === "LOAD_CONST" && orig.opcode !== "LOAD_CONST") {
            return { changed: true, tag: "FOLDED" };
        }
        if (opt.opcode === "MOVE" && orig.opcode !== "MOVE") {
            return { changed: true, tag: "SIMPLIFIED" };
        }
        return { changed: true, tag: "CHANGED" };
    }

    function countIrDiffs(origList, optList) {
        const len = Math.max((origList || []).length, (optList || []).length);
        let changed = 0;
        for (let i = 0; i < len; i++) {
            if (irDiffMeta(origList?.[i], optList?.[i]).changed) changed++;
        }
        return changed;
    }

    function computeStageStatuses(data) {
        const statuses = {};
        if (!data) {
            STAGES.forEach((s) => { statuses[s.id] = "unavailable"; });
            return statuses;
        }
        const errStage = data.error?.stage || null;
        const hasTokens = Array.isArray(data.tokens) && data.tokens.length > 0;
        const hasAst = Boolean(data.ast);
        const hasOrigIr = Array.isArray(data.original_ir) && data.original_ir.length > 0;
        const hasOptIr = Array.isArray(data.optimized_ir) && data.optimized_ir.length > 0;
        const hasExec = Boolean(data.execution);

        statuses.lexer = errStage === "lexical" || errStage === "input"
            ? "failed"
            : (hasTokens ? "completed" : "unavailable");

        statuses.parser = errStage === "syntax"
            ? "failed"
            : (hasAst ? "completed" : "unavailable");

        statuses.ast = hasAst ? "completed" : "unavailable";

        statuses.semantic = errStage === "semantic"
            ? "failed"
            : (data.semantic_valid ? "completed" : "unavailable");

        statuses.ir = hasOrigIr ? "completed" : "unavailable";

        statuses.optimizer = hasOptIr ? "completed" : "unavailable";

        statuses.output = errStage === "execution"
            ? "failed"
            : (hasExec ? "completed" : "unavailable");

        if (errStage === "compiler") {
            const firstIncomplete = STAGES.find((s) => statuses[s.id] !== "completed");
            if (firstIncomplete) statuses[firstIncomplete.id] = "failed";
        }
        return statuses;
    }

    function stageStatusLabel(status) {
        if (status === "completed") return "Completed";
        if (status === "failed") return "Failed";
        return "Unavailable";
    }

    function statusPillClass(status) {
        if (status === "completed") return "ws-pill ws-pill-ok";
        if (status === "failed") return "ws-pill ws-pill-err";
        return "ws-pill ws-pill-neutral";
    }

    function copyText(text, btn) {
        if (!navigator.clipboard) return;
        navigator.clipboard.writeText(text).then(() => {
            const prev = btn.textContent;
            btn.textContent = "Copied!";
            setTimeout(() => { btn.textContent = prev; }, 1400);
        }).catch(() => {});
    }

    /* ---------- Editor Gutter & Meta ---------- */

    function updateEditorMeta() {
        const textarea = el("source");
        const gutter = el("editor-gutter");
        const linesEl = el("editor-meta-lines");
        const charsEl = el("editor-meta-chars");
        if (!textarea) return;

        const val = textarea.value;
        const lineCount = Math.max(1, val.split("\n").length);
        if (linesEl) linesEl.textContent = `${lineCount} line${lineCount === 1 ? "" : "s"}`;
        if (charsEl) charsEl.textContent = `${val.length} char${val.length === 1 ? "" : "s"}`;

        if (gutter) {
            const nums = [];
            for (let i = 1; i <= lineCount; i++) nums.push(i);
            gutter.textContent = nums.join("\n");
            gutter.scrollTop = textarea.scrollTop;
        }
    }

    function saveDraftSource() {
        const textarea = el("source");
        if (!textarea) return;
        try {
            sessionStorage.setItem(SOURCE_KEY, textarea.value);
        } catch (_) {}
    }

    /* ---------- View Switching ---------- */

    function switchView(viewName, updateHash = true) {
        wsState.view = viewName === "workspace" ? "workspace" : "editor";
        const editorView = el("view-editor");
        const wsView = el("view-workspace");
        const navEditor = el("nav-editor");
        const navWs = el("nav-workspace");

        const isWs = wsState.view === "workspace";
        if (editorView) editorView.hidden = isWs;
        if (wsView) wsView.hidden = !isWs;
        navEditor?.classList.toggle("is-active", !isWs);
        navWs?.classList.toggle("is-active", isWs);

        if (updateHash) {
            const targetHash = isWs ? "#workspace" : "#editor";
            if (window.location.hash !== targetHash) {
                history.replaceState(null, "", targetHash);
            }
        }

        if (isWs) {
            renderWorkspace();
            if (wsState.activeStage === "ast" && wsState.result?.ast) {
                ensureAstGraphLoaded(true);
            }
        } else {
            updateEditorQuickButtons();
            updateEditorMeta();
        }
    }

    function updateEditorQuickButtons() {
        const btn = el("btn-open-last");
        if (btn) btn.hidden = !wsState.result;
    }

    /* ---------- Error Banners ---------- */

    function renderErrorBanner(prefix, error, onJump) {
        const banner = el(`${prefix}-error-banner`);
        if (!banner) return;
        if (!error) {
            banner.hidden = true;
            return;
        }
        banner.hidden = false;
        const stageEl = el(`${prefix}-error-stage`);
        const lineEl = el(`${prefix}-error-line`);
        const msgEl = el(`${prefix}-error-message`);
        if (stageEl) stageEl.textContent = `${String(error.stage || "compiler").toUpperCase()} ERROR`;
        if (lineEl) lineEl.textContent = error.line ? `Line ${error.line}` : "";
        if (msgEl) msgEl.textContent = error.message || "Compilation failed.";
        if (typeof onJump === "function") {
            const btn = prefix === "editor" ? el("btn-inspect-error") : el("btn-jump-error-stage");
            if (btn) btn.onclick = onJump;
        }
    }

    /* ---------- Main Workspace Renderer ---------- */

    function renderWorkspace() {
        const data = wsState.result;
        const empty = el("ws-empty");
        const shell = el("ws-stage-shell");
        const statusPill = el("ws-status-pill");
        const statuses = computeStageStatuses(data);

        // Overview strip
        const completedCount = STAGES.filter((s) => statuses[s.id] === "completed").length;
        const tokenCount = data?.tokens?.length || 0;
        const astNodeCount = data?.ast ? countAstNodes(data.ast) : null;
        const errCount = data?.error ? 1 : 0;
        const diffCount = (data?.original_ir?.length && data?.optimized_ir?.length)
            ? countIrDiffs(data.original_ir, data.optimized_ir)
            : null;

        el("ov-status").textContent = !data ? "—" : (data.success ? "Success" : "Failed");
        el("ov-status").className = !data ? "" : (data.success ? "text-ok" : "text-err");
        el("ov-stages").textContent = `${completedCount} / ${STAGES.length}`;
        el("ov-tokens").textContent = data ? String(tokenCount) : "0";
        el("ov-ast-nodes").textContent = astNodeCount !== null ? String(astNodeCount) : "—";
        el("ov-errors").textContent = String(errCount);
        el("ov-errors").className = errCount > 0 ? "text-err" : "";
        el("ov-opt").textContent = diffCount !== null ? `${diffCount} changed` : "—";

        if (statusPill) {
            if (!data) {
                statusPill.className = "ws-pill ws-pill-neutral";
                statusPill.textContent = "No compilation";
            } else if (data.success) {
                statusPill.className = "ws-pill ws-pill-ok";
                statusPill.textContent = "Compiled successfully";
            } else {
                statusPill.className = "ws-pill ws-pill-err";
                statusPill.textContent = `Failed · ${data.error?.stage || "error"}`;
            }
        }

        renderErrorBanner("ws", data?.error || null, () => {
            const target = ERROR_STAGE_MAP[data?.error?.stage] || "lexer";
            setActiveStage(target);
        });

        renderStepper(statuses);

        const ovBtn = el("btn-overview");
        if (ovBtn) {
            ovBtn.setAttribute("aria-pressed", String(wsState.activeStage === "overview"));
            ovBtn.classList.toggle("is-active", wsState.activeStage === "overview");
        }

        if (!data) {
            if (empty) empty.hidden = false;
            if (shell) shell.hidden = true;
            return;
        }

        if (empty) empty.hidden = true;
        if (shell) shell.hidden = false;
        renderActiveStage(statuses);
    }

    function renderStepper(statuses) {
        const stepper = el("ws-stepper");
        if (!stepper) return;
        stepper.replaceChildren();

        STAGES.forEach((stage) => {
            const status = statuses[stage.id];
            const isActive = wsState.activeStage === stage.id;
            const symbol = status === "completed" ? "✓" : status === "failed" ? "!" : "—";

            const btn = h("button", {
                type: "button",
                class: `ws-step is-${status}${isActive ? " is-selected" : ""}`,
                "aria-current": isActive ? "step" : false,
                onclick: () => setActiveStage(stage.id),
            }, [
                h("div", { class: "ws-step-top" }, [
                    h("span", { class: "ws-step-num", text: stage.num }),
                    h("span", { class: "ws-step-state", text: symbol, title: stageStatusLabel(status) }),
                ]),
                h("div", { class: "ws-step-body" }, [
                    h("span", { class: "ws-step-icon", html: stage.icon }),
                    h("span", { class: "ws-step-name", text: stage.shortName }),
                ]),
            ]);

            stepper.appendChild(btn);
        });
    }

    function setActiveStage(stageId) {
        wsState.activeStage = stageId;
        if (wsState.result) {
            renderWorkspace();
            if (stageId === "ast" && wsState.result.ast) {
                ensureAstGraphLoaded(true);
            }
        }
    }

    function ensureAstGraphLoaded(refit) {
        const api = window.BillScriptAstGraph;
        if (!api || !wsState.result?.ast) return;
        if (wsState.astLoadedForResult !== wsState.result) {
            wsState.astLoadedForResult = wsState.result;
            api.loadAst(wsState.result.ast);
        } else if (refit && typeof api.refreshView === "function") {
            requestAnimationFrame(() => api.refreshView());
        }
    }

    function renderActiveStage(statuses) {
        const data = wsState.result;
        const stageId = wsState.activeStage;

        // Hide all stage panels first
        document.querySelectorAll(".ws-stage-panel").forEach((p) => { p.hidden = true; });

        const numBadge = el("stage-num-badge");
        const titleEl = el("stage-title");
        const descEl = el("stage-desc");
        const statusBadge = el("stage-status-badge");
        const prevBtn = el("btn-prev-stage");
        const nextBtn = el("btn-next-stage");
        const progressEl = el("stage-progress-text");

        if (stageId === "overview") {
            numBadge.textContent = "OV";
            titleEl.textContent = "Compilation Overview";
            descEl.textContent = "Summary of every stage executed for the current BillScript source code.";
            statusBadge.className = data.success ? "ws-pill ws-pill-ok" : "ws-pill ws-pill-err";
            statusBadge.textContent = data.success ? "All stages passed" : "Stopped on error";
            renderOverviewPanel(data, statuses);
            el("panel-overview").hidden = false;
            prevBtn.disabled = true;
            nextBtn.disabled = false;
            nextBtn.textContent = "01 · Lexical Analysis →";
            nextBtn.onclick = () => setActiveStage("lexer");
            progressEl.textContent = "Overview";
            return;
        }

        const idx = STAGES.findIndex((s) => s.id === stageId);
        const stage = STAGES[idx] || STAGES[0];
        const status = statuses[stage.id];

        numBadge.textContent = stage.num;
        titleEl.textContent = stage.name;
        descEl.textContent = stage.desc;
        statusBadge.className = statusPillClass(status);
        statusBadge.textContent = stageStatusLabel(status);

        if (idx === 0) {
            prevBtn.disabled = false;
            prevBtn.textContent = "← Overview";
            prevBtn.onclick = () => setActiveStage("overview");
        } else {
            prevBtn.disabled = false;
            prevBtn.textContent = `← ${STAGES[idx - 1].num} ${STAGES[idx - 1].shortName}`;
            prevBtn.onclick = () => setActiveStage(STAGES[idx - 1].id);
        }

        if (idx === STAGES.length - 1) {
            nextBtn.disabled = true;
            nextBtn.textContent = "End of Pipeline";
            nextBtn.onclick = null;
        } else {
            nextBtn.disabled = false;
            nextBtn.textContent = `${STAGES[idx + 1].num} ${STAGES[idx + 1].shortName} →`;
            nextBtn.onclick = () => setActiveStage(STAGES[idx + 1].id);
        }
        progressEl.textContent = `Stage ${idx + 1} of ${STAGES.length}`;

        if (stage.id === "lexer") {
            el("panel-lexer").hidden = false;
            renderLexerPanel(data);
        } else if (stage.id === "parser") {
            el("panel-parser").hidden = false;
            renderParserPanel(data, status);
        } else if (stage.id === "ast") {
            el("panel-ast").hidden = false;
            const emptyOverlay = el("ast-empty");
            if (data.ast) {
                if (emptyOverlay) emptyOverlay.hidden = true;
                ensureAstGraphLoaded(true);
            } else {
                if (emptyOverlay) emptyOverlay.hidden = false;
                el("ws-ast-empty-msg").textContent = data.error
                    ? `AST was not produced because compilation failed at the ${data.error.stage} stage.`
                    : "No Abstract Syntax Tree data is available.";
                window.BillScriptAstGraph?.loadAst(null);
            }
        } else if (stage.id === "semantic") {
            el("panel-semantic").hidden = false;
            renderSemanticPanel(data, status);
        } else if (stage.id === "ir") {
            el("panel-ir").hidden = false;
            renderIrPanel(data);
        } else if (stage.id === "optimizer") {
            el("panel-optimizer").hidden = false;
            renderOptimizerPanel(data);
        } else if (stage.id === "output") {
            el("panel-output").hidden = false;
            renderOutputPanel(data, status);
        }
    }

    /* ---------- Stage Renderers ---------- */

    function renderOverviewPanel(data, statuses) {
        const panel = el("panel-overview");
        panel.replaceChildren();

        const grid = h("div", { class: "ws-overview-grid" });
        STAGES.forEach((stage) => {
            const st = statuses[stage.id];
            let detail = "Not reached";
            if (stage.id === "lexer") detail = `${data.tokens?.length || 0} tokens scanned`;
            else if (stage.id === "parser") detail = data.ast ? `${data.ast.statements?.length || 0} statements parsed` : (st === "failed" ? data.error?.message : "Not reached");
            else if (stage.id === "ast") detail = data.ast ? `${countAstNodes(data.ast)} total AST nodes` : "No AST available";
            else if (stage.id === "semantic") detail = data.semantic_valid ? "All semantic checks passed" : (st === "failed" ? data.error?.message : "Not reached");
            else if (stage.id === "ir") detail = data.original_ir?.length ? `${data.original_ir.length} instructions emitted` : "No IR generated";
            else if (stage.id === "optimizer") detail = data.optimized_ir?.length ? `${countIrDiffs(data.original_ir, data.optimized_ir)} of ${data.optimized_ir.length} instructions transformed` : "No optimization output";
            else if (stage.id === "output") detail = data.execution ? `Grand total: ${formatMoney(data.execution.grand_total)}` : (st === "failed" ? data.error?.message : "Not reached");

            grid.appendChild(h("button", {
                type: "button",
                class: `ws-ov-card is-${st}`,
                onclick: () => setActiveStage(stage.id),
            }, [
                h("div", { class: "ws-ov-card-head" }, [
                    h("span", { class: "ws-stage-num-sm", text: stage.num }),
                    h("span", { class: statusPillClass(st), text: stageStatusLabel(st) }),
                ]),
                h("strong", { text: stage.name }),
                h("p", { text: detail }),
                h("span", { class: "ws-ov-open", text: "Open stage →" }),
            ]));
        });

        panel.appendChild(grid);
    }

    function renderLexerPanel(data) {
        const tbody = el("ws-tokens-body");
        const pillsWrap = el("token-filter-pills");
        const countLabel = el("token-count-label");
        const emptyMsg = el("ws-tokens-empty");
        if (!tbody || !pillsWrap) return;

        const tokens = data.tokens || [];

        const counts = { ALL: tokens.length, KEYWORD: 0, LITERAL: 0, SYMBOL: 0, SPECIAL: 0 };
        tokens.forEach((t) => {
            counts[tokenCategory(tokenTypeName(t))]++;
        });

        pillsWrap.replaceChildren();
        ["ALL", "KEYWORD", "LITERAL", "SYMBOL", "SPECIAL"].forEach((cat) => {
            const pill = h("button", {
                type: "button",
                class: `ws-filter-pill${wsState.tokenCategory === cat ? " is-active" : ""}`,
                text: `${cat === "ALL" ? "All" : cat[0] + cat.slice(1).toLowerCase()} (${counts[cat]})`,
                onclick: () => {
                    wsState.tokenCategory = cat;
                    renderLexerPanel(data);
                },
            });
            pillsWrap.appendChild(pill);
        });

        const q = wsState.tokenSearch.trim().toLowerCase();
        const filtered = tokens.map((t, i) => ({ t, index: i + 1 })).filter(({ t }) => {
            const type = tokenTypeName(t);
            const cat = tokenCategory(type);
            if (wsState.tokenCategory !== "ALL" && cat !== wsState.tokenCategory) return false;
            if (!q) return true;
            const hay = `${type} ${t.value ?? ""} ${t.lexeme ?? ""} ${t.line}:${t.column}`.toLowerCase();
            return hay.includes(q);
        });

        tbody.replaceChildren();
        filtered.forEach(({ t, index }) => {
            const type = tokenTypeName(t);
            const cat = tokenCategory(type).toLowerCase();
            tbody.appendChild(h("tr", {}, [
                h("td", { class: "ws-col-num", text: String(index).padStart(2, "0") }),
                h("td", {}, h("span", { class: `tok-badge tok-${cat}`, text: type })),
                h("td", { class: "ws-mono", text: t.value === null || t.value === undefined ? "null" : String(t.value) }),
                h("td", { class: "ws-mono ws-muted", text: t.lexeme ?? "" }),
                h("td", { class: "ws-mono ws-muted", text: `${t.line}:${t.column}` }),
            ]));
        });

        countLabel.textContent = `Showing ${filtered.length} of ${tokens.length}`;
        if (tokens.length === 0) {
            emptyMsg.hidden = false;
            emptyMsg.textContent = data.error?.stage === "lexical"
                ? `Lexical analysis failed: ${data.error.message}`
                : "No tokens were generated.";
        } else if (filtered.length === 0) {
            emptyMsg.hidden = false;
            emptyMsg.textContent = "No tokens match your current filter.";
        } else {
            emptyMsg.hidden = true;
        }
    }

    function renderUnavailableBox(title, message) {
        return h("div", { class: "ws-unavail-box" }, [
            h("strong", { text: title }),
            h("p", { text: message }),
        ]);
    }

    function renderParserPanel(data, status) {
        const panel = el("panel-parser");
        panel.replaceChildren();

        if (status === "failed") {
            panel.appendChild(h("div", { class: "ws-inline-error" }, [
                h("strong", { text: "Syntax error detected" }),
                h("p", { text: data.error?.message || "Parsing failed." }),
            ]));
            return;
        }
        if (!data.ast) {
            panel.appendChild(renderUnavailableBox(
                "Parser output unavailable",
                "Compilation did not reach syntax analysis."
            ));
            return;
        }

        const stmts = Array.isArray(data.ast.statements) ? data.ast.statements : [];
        panel.appendChild(h("div", { class: "ws-info-note" }, [
            h("strong", { text: "Direct AST construction: " }),
            "BillScript's recursive-descent parser does not emit a separate concrete parse tree; it constructs the ",
            h("code", { text: "InvoiceNode" }),
            " AST directly. Below is the structured parser output summary.",
        ]));

        const cards = h("div", { class: "ws-kv-grid" }, [
            h("div", { class: "ws-kv" }, [h("span", { text: "Root node type" }), h("strong", { class: "ws-mono", text: data.ast.node_type || "InvoiceNode" })]),
            h("div", { class: "ws-kv" }, [h("span", { text: "Invoice name" }), h("strong", { text: data.ast.name || "—" })]),
            h("div", { class: "ws-kv" }, [h("span", { text: "Header line" }), h("strong", { class: "ws-mono", text: data.ast.line !== undefined ? `Line ${data.ast.line}` : "—" })]),
            h("div", { class: "ws-kv" }, [h("span", { text: "Parsed statements" }), h("strong", { class: "ws-mono", text: String(stmts.length) })]),
        ]);
        panel.appendChild(cards);

        const wrap = h("div", { class: "ws-table-wrap" });
        const tbody = h("tbody");
        stmts.forEach((s, i) => {
            const fields = Object.entries(s)
                .filter(([k]) => k !== "line" && k !== "node_type")
                .map(([k, v]) => `${k}: ${v}`)
                .join("  ·  ") || "No extra fields";
            tbody.appendChild(h("tr", {}, [
                h("td", { class: "ws-col-num", text: String(i + 1).padStart(2, "0") }),
                h("td", {}, h("span", { class: "tok-badge tok-keyword", text: s.node_type || "Statement" })),
                h("td", { class: "ws-mono", text: fields }),
                h("td", { class: "ws-mono ws-muted", text: s.line !== undefined ? `Line ${s.line}` : "—" }),
            ]));
        });
        wrap.appendChild(h("table", { class: "ws-table" }, [
            h("thead", {}, h("tr", {}, [
                h("th", { text: "#" }),
                h("th", { text: "Node" }),
                h("th", { text: "Parsed Fields" }),
                h("th", { text: "Source Line" }),
            ])),
            tbody,
        ]));
        panel.appendChild(wrap);

        const actions = h("div", { class: "ws-panel-actions" }, [
            h("button", {
                type: "button",
                class: "secondary",
                text: "Open Interactive AST Graph →",
                onclick: () => setActiveStage("ast"),
            }),
        ]);
        panel.appendChild(actions);
    }

    function renderSemanticPanel(data, status) {
        const panel = el("panel-semantic");
        panel.replaceChildren();

        if (status === "failed") {
            panel.appendChild(h("div", { class: "ws-inline-error" }, [
                h("strong", { text: "Semantic validation failed" }),
                h("p", { text: data.error?.message || "A semantic rule was violated." }),
                data.error?.line ? h("span", { class: "ws-mono ws-muted", text: `Reported at source line ${data.error.line}` }) : null,
            ]));
        } else if (data.semantic_valid) {
            panel.appendChild(h("div", { class: "ws-inline-ok" }, [
                h("strong", { text: "Semantic analysis passed" }),
                h("p", { text: "The existing semantic analyzer returned valid for the parsed AST with zero errors." }),
            ]));
        } else {
            panel.appendChild(renderUnavailableBox(
                "Semantic analysis not reached",
                data.error ? `Compilation stopped earlier at the ${data.error.stage} stage.` : "Semantic validation did not run."
            ));
        }

        if (data.ast) {
            const jsonText = JSON.stringify(data.ast, null, 2);
            const copyBtn = h("button", { type: "button", class: "ws-code-copy", text: "Copy JSON" });
            copyBtn.addEventListener("click", () => copyText(jsonText, copyBtn));

            panel.appendChild(h("div", { class: "ws-subhead" }, [
                h("h3", { text: "Validated AST data (JSON)" }),
            ]));
            panel.appendChild(h("div", { class: "ws-code-card" }, [
                h("div", { class: "ws-code-head" }, [
                    h("span", { text: "ast.json" }),
                    copyBtn,
                ]),
                h("pre", { class: "ws-code-pre", text: jsonText }),
            ]));
        }
    }

    function renderHighlightedIrLine(ins) {
        const line = h("span", { class: "ir-line-code" });
        if (!ins) {
            line.textContent = "—";
            return line;
        }
        if (ins.result) {
            line.appendChild(h("span", { class: "ir-res", text: ins.result }));
            line.appendChild(h("span", { class: "ir-eq", text: " = " }));
        }
        line.appendChild(h("span", { class: "ir-op", text: ins.opcode }));
        const args = ins.args || [];
        if (args.length) {
            line.appendChild(document.createTextNode(" "));
            args.forEach((arg, idx) => {
                if (idx > 0) line.appendChild(h("span", { class: "ir-sep", text: ", " }));
                const str = String(arg);
                const isNum = /^-?\d+(\.\d+)?$/.test(str);
                line.appendChild(h("span", { class: isNum ? "ir-num" : "ir-arg", text: str }));
            });
        }
        return line;
    }

    function buildIrViewer(title, instructions, emptyText) {
        const list = instructions || [];
        const plainText = list.map((x, i) => `${String(i + 1).padStart(2, "0")}  ${formatInstruction(x)}`).join("\n");
        const copyBtn = h("button", { type: "button", class: "ws-code-copy", text: "Copy IR" });
        copyBtn.addEventListener("click", () => copyText(plainText, copyBtn));

        const body = h("div", { class: "ws-code-lines" });
        if (!list.length) {
            body.appendChild(h("div", { class: "ws-code-empty", text: emptyText }));
        } else {
            list.forEach((ins, i) => {
                body.appendChild(h("div", { class: "ir-row" }, [
                    h("span", { class: "ir-ln", text: String(i + 1).padStart(2, "0") }),
                    renderHighlightedIrLine(ins),
                    ins.line ? h("span", { class: "ir-src-line", text: `L${ins.line}` }) : null,
                ]));
            });
        }

        return h("div", { class: "ws-code-card" }, [
            h("div", { class: "ws-code-head" }, [
                h("span", { text: `${title} (${list.length} instruction${list.length === 1 ? "" : "s"})` }),
                list.length ? copyBtn : null,
            ]),
            body,
        ]);
    }

    function renderIrPanel(data) {
        const panel = el("panel-ir");
        panel.replaceChildren();
        if (!data.original_ir?.length) {
            panel.appendChild(renderUnavailableBox(
                "Intermediate representation unavailable",
                data.error ? `Compilation stopped at the ${data.error.stage} stage before IR generation.` : "No IR instructions were generated."
            ));
            return;
        }
        panel.appendChild(buildIrViewer("Original IR", data.original_ir, "No IR generated."));
    }

    function renderOptimizerPanel(data) {
        const panel = el("panel-optimizer");
        panel.replaceChildren();

        const orig = data.original_ir || [];
        const opt = data.optimized_ir || [];

        if (!opt.length) {
            panel.appendChild(renderUnavailableBox(
                "Optimization output unavailable",
                data.error ? `Compilation stopped at the ${data.error.stage} stage before optimization.` : "No optimized IR instructions are available."
            ));
            return;
        }

        const diffCount = countIrDiffs(orig, opt);
        const unchanged = Math.max(orig.length, opt.length) - diffCount;

        const bar = h("div", { class: "ws-opt-bar" }, [
            h("div", { class: "ws-segmented", role: "tablist", "aria-label": "IR comparison mode" }, [
                ["side-by-side", "Side-by-side"],
                ["optimized", "Optimized IR"],
                ["original", "Original IR"],
            ].map(([mode, label]) => h("button", {
                type: "button",
                role: "tab",
                "aria-selected": String(wsState.optMode === mode),
                class: `ws-seg-btn${wsState.optMode === mode ? " is-active" : ""}`,
                text: label,
                onclick: () => {
                    wsState.optMode = mode;
                    renderOptimizerPanel(data);
                },
            }))),
            h("div", { class: "ws-opt-summary" }, [
                h("span", { class: "ws-pill ws-pill-ok", text: `${diffCount} modified` }),
                h("span", { class: "ws-pill ws-pill-neutral", text: `${unchanged} unchanged` }),
                h("span", { class: "ws-tool-meta", text: `${orig.length} → ${opt.length} instructions` }),
            ]),
        ]);
        panel.appendChild(bar);

        if (wsState.optMode === "original") {
            panel.appendChild(buildIrViewer("Original IR", orig, "No original IR."));
            return;
        }
        if (wsState.optMode === "optimized") {
            panel.appendChild(buildIrViewer("Optimized IR", opt, "No optimized IR."));
            return;
        }

        // Side-by-side accurate diff table
        const plainOpt = opt.map((x, i) => `${String(i + 1).padStart(2, "0")}  ${formatInstruction(x)}`).join("\n");
        const copyBtn = h("button", { type: "button", class: "ws-code-copy", text: "Copy Optimized" });
        copyBtn.addEventListener("click", () => copyText(plainOpt, copyBtn));

        const maxLen = Math.max(orig.length, opt.length);
        const listEl = h("div", { class: "ws-diff-body" });
        for (let i = 0; i < maxLen; i++) {
            const left = orig[i];
            const right = opt[i];
            const meta = irDiffMeta(left, right);
            listEl.appendChild(h("div", { class: `ws-diff-row${meta.changed ? " is-changed" : ""}` }, [
                h("div", { class: "ws-diff-cell" }, [
                    h("span", { class: "ir-ln", text: left ? String(i + 1).padStart(2, "0") : "--" }),
                    renderHighlightedIrLine(left),
                ]),
                h("div", { class: "ws-diff-cell ws-diff-right" }, [
                    h("span", { class: "ir-ln", text: right ? String(i + 1).padStart(2, "0") : "--" }),
                    renderHighlightedIrLine(right),
                    meta.changed ? h("span", { class: "ws-diff-tag", text: meta.tag }) : null,
                ]),
            ]));
        }

        panel.appendChild(h("div", { class: "ws-code-card" }, [
            h("div", { class: "ws-code-head ws-diff-head" }, [
                h("span", { text: "Original IR (left) vs Optimized IR (right)" }),
                copyBtn,
            ]),
            listEl,
        ]));
    }

    function renderOutputPanel(data, status) {
        const panel = el("panel-output");
        panel.replaceChildren();

        const bar = h("div", { class: "output-view-bar no-print" }, [
            h("div", { class: "ws-segmented", role: "tablist", "aria-label": "Final output view mode" }, [
                ["normal", "Normal Output"],
                ["json", "JSON Output"],
            ].map(([mode, label]) => h("button", {
                type: "button",
                role: "tab",
                "aria-selected": String(wsState.outputMode === mode),
                class: `ws-seg-btn${wsState.outputMode === mode ? " is-active" : ""}`,
                text: label,
                onclick: () => {
                    if (wsState.outputMode === mode) return;
                    wsState.outputMode = mode;
                    renderOutputPanel(data, status);
                },
            }))),
            wsState.outputMode === "json"
                ? h("span", { class: "ws-tool-meta", text: "Final generated invoice (JSON)" })
                : null,
        ]);
        panel.appendChild(bar);

        if (wsState.outputMode === "json") {
            const invoice = data?.success ? data.execution : null;
            if (!invoice) {
                panel.appendChild(renderUnavailableBox(
                    status === "failed" ? "Execution failed" : "Final output unavailable",
                    data?.error?.message || "No invoice was generated."
                ));
                return;
            }

            if (window.BillScriptJsonViewer?.createJsonViewer) {
                panel.appendChild(
                    window.BillScriptJsonViewer.createJsonViewer(invoice)
                );
            } else {
                panel.appendChild(h("pre", {
                    class: "ws-code-pre",
                    text: JSON.stringify(invoice, null, 2),
                }));
            }
            return;
        }

        if (status === "failed") {
            panel.appendChild(h("div", { class: "ws-inline-error" }, [
                h("strong", { text: "Execution failed" }),
                h("p", { text: data.error?.message || "Interpreter failed during execution." }),
            ]));
            return;
        }
        const inv = data?.success ? data.execution : null;
        if (!inv) {
            panel.appendChild(renderUnavailableBox(
                "Final output unavailable",
                data.error ? `Compilation stopped at the ${data.error.stage} stage before execution.` : "No invoice result was produced."
            ));
            return;
        }

        const header = h("div", { class: "ws-invoice-head" }, [
            h("div", {}, [
                h("p", { class: "eyebrow", text: "Interpreter execution result" }),
                h("h3", { class: "ws-invoice-title", text: inv.invoice_name || "Invoice" }),
            ]),
            h("button", {
                type: "button",
                class: "secondary no-print",
                text: "Print invoice",
                onclick: () => window.print(),
            }),
        ]);

        const tbody = h("tbody");
        (inv.items || []).forEach((item) => {
            tbody.appendChild(h("tr", {}, [
                h("td", { text: item.name }),
                h("td", { class: "ws-mono", text: formatMoney(item.price) }),
                h("td", { class: "ws-mono", text: String(item.quantity) }),
                h("td", { class: "ws-mono", text: formatMoney(item.line_total) }),
            ]));
        });

        const tableWrap = h("div", { class: "ws-table-wrap" }, [
            h("table", { class: "ws-table" }, [
                h("thead", {}, h("tr", {}, [
                    h("th", { text: "Item" }),
                    h("th", { text: "Price" }),
                    h("th", { text: "Qty" }),
                    h("th", { text: "Line total" }),
                ])),
                tbody,
            ]),
        ]);

        const totals = h("div", { class: "totals ws-totals" }, [
            ["Subtotal", inv.subtotal],
            ["Discount", inv.discount],
            ["Taxable amount", inv.taxable_amount],
            ["Tax", inv.tax],
            ["Shipping", inv.shipping],
        ].map(([label, val]) => h("div", { class: "total-line" }, [
            h("span", { text: label }),
            h("strong", { class: "ws-mono", text: formatMoney(val) }),
        ])));
        totals.appendChild(h("div", { class: "total-line grand" }, [
            h("span", { text: "Grand total" }),
            h("strong", { class: "ws-mono", text: formatMoney(inv.grand_total) }),
        ]));

        panel.appendChild(h("div", { class: "ws-invoice-card" }, [header, tableWrap, totals]));
    }

    /* ---------- Compilation Flow (reuses window.compileSource) ---------- */

    async function handleCompile() {
        const compileBtn = el("ws-compile");
        const recompileBtn = el("btn-recompile");
        if (compileBtn) compileBtn.disabled = true;
        if (recompileBtn) recompileBtn.disabled = true;
        saveDraftSource();

        try {
            // Reuses the exact existing compileSource() in frontend/script.js
            const data = await window.compileSource();
            if (!data) return;

            wsState.result = data;
            wsState.astLoadedForResult = null;
            wsState.tokenSearch = "";
            wsState.tokenCategory = "ALL";
            const searchInput = el("token-search");
            if (searchInput) searchInput.value = "";

            updateEditorQuickButtons();

            if (data.success) {
                renderErrorBanner("editor", null);
                wsState.activeStage = "lexer";
                switchView("workspace");
            } else {
                renderErrorBanner("editor", data.error, () => {
                    wsState.activeStage = ERROR_STAGE_MAP[data.error?.stage] || "lexer";
                    switchView("workspace");
                });
                if (wsState.view === "workspace") {
                    wsState.activeStage = ERROR_STAGE_MAP[data.error?.stage] || "lexer";
                    renderWorkspace();
                }
            }
        } finally {
            if (compileBtn) compileBtn.disabled = false;
            if (recompileBtn) recompileBtn.disabled = false;
        }
    }

    /* ---------- Init ---------- */

    function init() {
        if (!el("view-editor") || !el("view-workspace")) return;

        const textarea = el("source");

        // Restore draft source if available (otherwise script.js pre-loaded SAMPLE)
        try {
            const savedSource = sessionStorage.getItem(SOURCE_KEY);
            if (textarea && savedSource !== null) {
                textarea.value = savedSource;
            }
        } catch (_) {}

        // Restore latest compilation result without discarding it
        try {
            const savedResult = sessionStorage.getItem(RESULT_KEY);
            if (savedResult) {
                wsState.result = JSON.parse(savedResult);
                if (wsState.result?.error) {
                    renderErrorBanner("editor", wsState.result.error, () => {
                        wsState.activeStage = ERROR_STAGE_MAP[wsState.result.error?.stage] || "lexer";
                        switchView("workspace");
                    });
                }
            }
        } catch (_) {}

        updateEditorMeta();
        updateEditorQuickButtons();

        // Sync editor gutter & draft persistence
        textarea?.addEventListener("input", () => {
            updateEditorMeta();
            saveDraftSource();
        });
        textarea?.addEventListener("scroll", () => {
            const gutter = el("editor-gutter");
            if (gutter) gutter.scrollTop = textarea.scrollTop;
        });
        textarea?.addEventListener("keydown", (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                e.preventDefault();
                handleCompile();
            }
        });

        // Navigation buttons
        el("nav-editor")?.addEventListener("click", () => switchView("editor"));
        el("nav-workspace")?.addEventListener("click", () => switchView("workspace"));
        el("btn-back-editor")?.addEventListener("click", () => switchView("editor"));
        el("btn-empty-editor")?.addEventListener("click", () => switchView("editor"));
        el("btn-open-last")?.addEventListener("click", () => switchView("workspace"));
        el("btn-overview")?.addEventListener("click", () => {
            if (wsState.result) setActiveStage("overview");
        });

        // Editor actions (reusing existing helpers from script.js)
        el("ws-compile")?.addEventListener("click", handleCompile);
        el("btn-recompile")?.addEventListener("click", handleCompile);
        el("ws-sample")?.addEventListener("click", () => {
            window.loadSample?.();
            renderErrorBanner("editor", null);
            const status = el("status");
            if (status) status.textContent = "Sample invoice loaded";
            updateEditorMeta();
            saveDraftSource();
        });
        el("ws-clear")?.addEventListener("click", () => {
            window.clearSource?.();
            renderErrorBanner("editor", null);
            const status = el("status");
            if (status) status.textContent = "";
            updateEditorMeta();
            saveDraftSource();
        });

        // Token search
        el("token-search")?.addEventListener("input", (e) => {
            wsState.tokenSearch = e.target.value || "";
            if (wsState.result) renderLexerPanel(wsState.result);
        });

        // Respect hash on load & back/forward navigation
        window.addEventListener("hashchange", () => {
            switchView(window.location.hash === "#workspace" ? "workspace" : "editor", false);
        });

        if (window.location.hash === "#workspace") {
            switchView("workspace", false);
        } else {
            switchView("editor", false);
        }
    }

    document.addEventListener("DOMContentLoaded", init);
})();
