(() => {
    "use strict";

    // Matches JSON tokens in RFC 8259 order: strings (optionally followed by ':' for keys),
    // booleans, null, or numbers.
    const JSON_TOKEN_RE = /("(?:\\u[\da-fA-F]{4}|\\[^u]|[^\\"])*"(?:\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+-]?\d+)?)/g;

    function formatJson(data) {
        if (data === null || data === undefined) {
            return null;
        }
        return JSON.stringify(data, null, 2);
    }

    function makeSpan(cls, text) {
        const span = document.createElement("span");
        span.className = cls;
        span.textContent = text;
        return span;
    }

    function buildHighlightedPre(jsonText) {
        const container = document.createElement("div");
        container.className = "json-lines";

        const lines = jsonText.split("\n");
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            const row = document.createElement("div");
            row.className = "json-line";

            const ln = document.createElement("span");
            ln.className = "json-ln";
            ln.textContent = String(i + 1);
            row.appendChild(ln);

            const code = document.createElement("span");
            code.className = "json-code";

            let lastIndex = 0;
            JSON_TOKEN_RE.lastIndex = 0;
            let match;
            while ((match = JSON_TOKEN_RE.exec(line)) !== null) {
                if (match.index > lastIndex) {
                    code.appendChild(makeSpan("json-punc", line.slice(lastIndex, match.index)));
                }
                const tok = match[0];
                if (tok.startsWith('"')) {
                    if (/:$/.test(tok)) {
                        const colonIdx = tok.lastIndexOf(":");
                        const keyPart = tok.slice(0, colonIdx);
                        const rest = tok.slice(colonIdx);
                        code.appendChild(makeSpan("json-key", keyPart));
                        code.appendChild(makeSpan("json-punc", rest));
                    } else {
                        code.appendChild(makeSpan("json-str", tok));
                    }
                } else if (tok === "true" || tok === "false") {
                    code.appendChild(makeSpan("json-bool", tok));
                } else if (tok === "null") {
                    code.appendChild(makeSpan("json-null", tok));
                } else {
                    code.appendChild(makeSpan("json-num", tok));
                }
                lastIndex = match.index + tok.length;
            }
            if (lastIndex < line.length) {
                code.appendChild(makeSpan("json-punc", line.slice(lastIndex)));
            }

            row.appendChild(code);
            container.appendChild(row);
        }

        return container;
    }

    function copyToClipboard(text, btn) {
        const markCopied = () => {
            const prev = btn.textContent;
            btn.textContent = "Copied!";
            btn.disabled = true;
            setTimeout(() => {
                btn.textContent = prev;
                btn.disabled = false;
            }, 1400);
        };

        if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
            navigator.clipboard.writeText(text).then(markCopied).catch(() => fallbackCopy(text, markCopied));
        } else {
            fallbackCopy(text, markCopied);
        }
    }

    function fallbackCopy(text, onDone) {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.top = "-9999px";
        document.body.appendChild(ta);
        ta.select();
        try {
            document.execCommand("copy");
            onDone();
        } catch (_) {
            // Ignore clipboard errors silently
        }
        document.body.removeChild(ta);
    }

    function downloadFilename(data) {
        const rawName = data?.invoice_name || "";
        const slug = String(rawName)
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "")
            .slice(0, 40);
        return slug ? `billscript-${slug}.json` : "billscript-output.json";
    }

    function triggerDownload(text, filename) {
        const blob = new Blob([text], { type: "application/json;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    function isInvoiceObject(data) {
        return Boolean(
            data
            && typeof data === "object"
            && !Array.isArray(data)
            && ("invoice_name" in data || "grand_total" in data || Array.isArray(data.items))
        );
    }

    function createJsonViewer(data, options = {}) {
        const card = document.createElement("div");
        card.className = "ws-code-card json-viewer-card";

        const jsonText = formatJson(data);
        const head = document.createElement("div");
        head.className = "ws-code-head json-viewer-head";

        const left = document.createElement("div");
        left.className = "json-viewer-title";

        const nameSpan = document.createElement("span");
        nameSpan.textContent = downloadFilename(data);
        left.appendChild(nameSpan);

        if (jsonText !== null) {
            const lineCount = jsonText.split("\n").length;
            const meta = document.createElement("span");
            meta.className = "json-viewer-meta";
            meta.textContent = `${lineCount} lines`;
            left.appendChild(meta);

            if (isInvoiceObject(data)) {
                const statusBadge = document.createElement("span");
                statusBadge.className = "json-badge json-badge-ok";
                statusBadge.textContent = "Invoice generated";
                left.appendChild(statusBadge);
            } else if (data?.success === false || data?.error) {
                const statusBadge = document.createElement("span");
                statusBadge.className = "json-badge json-badge-err";
                statusBadge.textContent = "Compilation failed";
                left.appendChild(statusBadge);
            }
        }

        head.appendChild(left);

        if (jsonText !== null) {
            const actions = document.createElement("div");
            actions.className = "json-viewer-actions";

            const copyBtn = document.createElement("button");
            copyBtn.type = "button";
            copyBtn.className = "ws-code-copy";
            copyBtn.textContent = "Copy JSON";
            copyBtn.addEventListener("click", () => copyToClipboard(jsonText, copyBtn));

            const dlBtn = document.createElement("button");
            dlBtn.type = "button";
            dlBtn.className = "ws-code-copy json-dl-btn";
            dlBtn.textContent = "Download JSON";
            dlBtn.addEventListener("click", () => triggerDownload(jsonText, downloadFilename(data)));

            actions.append(copyBtn, dlBtn);
            head.appendChild(actions);
        }

        card.appendChild(head);

        const scroll = document.createElement("div");
        scroll.className = "json-scroll";

        if (jsonText === null) {
            const empty = document.createElement("div");
            empty.className = "ws-code-empty";
            empty.textContent = options.emptyMessage
                || "No invoice output available yet. Compile a valid BillScript program in the editor first.";
            scroll.appendChild(empty);
        } else {
            scroll.appendChild(buildHighlightedPre(jsonText));
        }

        card.appendChild(scroll);
        return card;
    }

    // Standalone initializer for frontend/invoice.html (no effect on editor.html)
    function initStandaloneInvoicePage() {
        const normalView = document.getElementById("invoice-normal-view");
        const jsonView = document.getElementById("invoice-json-view");
        const tabNormal = document.getElementById("invoice-tab-normal");
        const tabJson = document.getElementById("invoice-tab-json");
        if (!normalView || !jsonView || !tabNormal || !tabJson) return;

        let latestData = null;
        try {
            const raw = sessionStorage.getItem("billScriptResult");
            if (raw) {
                latestData = JSON.parse(raw);
            }
        } catch (_) {
            latestData = null;
        }

        const renderJson = () => {
            const invoice = latestData?.success && latestData?.execution ? latestData.execution : null;
            const emptyMessage = !latestData
                ? "No invoice output available yet. Compile a valid BillScript program in the editor first."
                : latestData.error
                    ? `No invoice JSON generated because compilation failed at the ${latestData.error.stage} stage: ${latestData.error.message}`
                    : "No invoice output available.";
            jsonView.replaceChildren(createJsonViewer(invoice, { emptyMessage }));
        };

        const setMode = (mode) => {
            const isJson = mode === "json";
            normalView.hidden = isJson;
            jsonView.hidden = !isJson;
            tabNormal.classList.toggle("is-active", !isJson);
            tabJson.classList.toggle("is-active", isJson);
            tabNormal.setAttribute("aria-selected", String(!isJson));
            tabJson.setAttribute("aria-selected", String(isJson));
            if (isJson) {
                renderJson();
            }
        };

        tabNormal.addEventListener("click", () => setMode("normal"));
        tabJson.addEventListener("click", () => setMode("json"));

        // Keep view in sync if a compilation updates sessionStorage in another tab
        window.addEventListener("storage", (e) => {
            if (e.key === "billScriptResult") {
                try {
                    latestData = e.newValue ? JSON.parse(e.newValue) : null;
                } catch (_) {
                    latestData = null;
                }
                if (!jsonView.hidden) {
                    renderJson();
                }
            }
        });

        setMode("normal");
    }

    window.BillScriptJsonViewer = { createJsonViewer, formatJson };
    document.addEventListener("DOMContentLoaded", initStandaloneInvoicePage);
})();
