(() => {
    "use strict";

    const SVG_NS = "http://www.w3.org/2000/svg";

    const LAYOUT = {
        rootHeight: 44,
        rootMinWidth: 168,
        rootMaxWidth: 320,
        stmtHeight: 36,
        stmtMinWidth: 120,
        stmtMaxWidth: 220,
        leafHeight: 28,
        leafMinWidth: 82,
        leafMaxWidth: 210,
        leafGap: 14,
        stmtGap: 28,
        vGapRoot: 62,
        vGapStmt: 50,
        padding: 40,
        minZoom: 0.2,
        maxZoom: 2.5,
        zoomStep: 1.2,
    };

    const NODE_STYLES = {
        root: {
            fill: "#bfdbfe",
            stroke: "#2563eb",
            strokeWidth: 1.6,
            textColor: "#0f172a",
            font: "700 13px 'DM Sans', 'Segoe UI', sans-serif",
            badgeClass: "badge-root",
            badgeLabel: "Root AST Node",
        },
        structural: {
            fill: "#dbeafe",
            stroke: "#3b82f6",
            strokeWidth: 1.35,
            textColor: "#1e3a8a",
            font: "600 12.5px 'DM Sans', 'Segoe UI', sans-serif",
            badgeClass: "badge-structural",
            badgeLabel: "AST Statement Node",
        },
        literal: {
            fill: "#dcfce7",
            stroke: "#22c55e",
            strokeWidth: 1.2,
            textColor: "#14532d",
            font: "500 11.5px 'JetBrains Mono', monospace",
            badgeClass: "badge-literal",
            badgeLabel: "Attribute Leaf (Literal)",
        },
        mode: {
            fill: "#fef9c3",
            stroke: "#eab308",
            strokeWidth: 1.2,
            textColor: "#713f12",
            font: "600 11.5px 'JetBrains Mono', monospace",
            badgeClass: "badge-mode",
            badgeLabel: "Attribute Leaf (Mode)",
        },
    };

    const state = {
        rawAst: null,
        root: null,
        nodesById: new Map(),
        allNodes: [],
        astNodes: [],
        leafCount: 0,
        collapsedIds: new Set(),
        selectedId: null,
        hoveredId: null,
        viewMode: "tree", // "tree" | "json"
        tx: 0,
        ty: 0,
        scale: 1,
        isPanning: false,
        panStartX: 0,
        panStartY: 0,
        panOriginX: 0,
        panOriginY: 0,
        didDrag: false,
        layoutBounds: { minX: 0, minY: 0, maxX: 1, maxY: 1, width: 1, height: 1 },
    };

    let measureCtx = null;

    function el(id) {
        return document.getElementById(id);
    }

    function svgEl(tag, attrs = {}) {
        const node = document.createElementNS(SVG_NS, tag);
        for (const [k, v] of Object.entries(attrs)) {
            node.setAttribute(k, String(v));
        }
        return node;
    }

    function isPlainObject(value) {
        return value !== null && typeof value === "object" && !Array.isArray(value);
    }

    function measureTextWidth(text, font) {
        try {
            if (!measureCtx) {
                const canvas = document.createElement("canvas");
                measureCtx = canvas.getContext("2d");
            }
            if (measureCtx) {
                measureCtx.font = font;
                return measureCtx.measureText(String(text ?? "")).width;
            }
        } catch (_) {
            // Fall through to deterministic character estimate
        }
        const isMono = font.includes("Mono");
        return String(text ?? "").length * (isMono ? 7.2 : 7.0);
    }

    function fitLabelToWidth(text, maxInnerWidth, font) {
        const full = String(text ?? "");
        if (measureTextWidth(full, font) <= maxInnerWidth) {
            return full;
        }
        let lo = 0;
        let hi = full.length;
        let best = "…";
        while (lo <= hi) {
            const mid = (lo + hi) >> 1;
            const candidate = full.slice(0, mid) + "…";
            if (measureTextWidth(candidate, font) <= maxInnerWidth) {
                best = candidate;
                lo = mid + 1;
            } else {
                hi = mid - 1;
            }
        }
        return best;
    }

    function computeNodeSize(label, kind) {
        const style = NODE_STYLES[kind] || NODE_STYLES.structural;
        const padX = kind === "root" ? 30 : kind === "structural" ? 26 : 22;
        const minW = kind === "root" ? LAYOUT.rootMinWidth : kind === "structural" ? LAYOUT.stmtMinWidth : LAYOUT.leafMinWidth;
        const maxW = kind === "root" ? LAYOUT.rootMaxWidth : kind === "structural" ? LAYOUT.stmtMaxWidth : LAYOUT.leafMaxWidth;
        const height = kind === "root" ? LAYOUT.rootHeight : kind === "structural" ? LAYOUT.stmtHeight : LAYOUT.leafHeight;

        const displayLabel = fitLabelToWidth(label, maxW - padX, style.font);
        const measured = measureTextWidth(displayLabel, style.font);
        const width = Math.ceil(Math.max(minW, Math.min(maxW, measured + padX)));

        return { width, height, displayLabel };
    }

    function formatAstNodeTitle(raw, isRoot) {
        const typeName = typeof raw.node_type === "string" && raw.node_type.length > 0
            ? raw.node_type
            : (isRoot ? "InvoiceNode" : "Statement");

        if (isRoot || typeName === "InvoiceNode") {
            return raw.name !== undefined && raw.name !== null && raw.name !== ""
                ? `${typeName}: ${raw.name}`
                : typeName;
        }
        return typeName;
    }

    function buildAttributeLeaves(raw, typeName) {
        const leaves = [];

        if (typeName === "ItemNode") {
            if (raw.name !== undefined) {
                leaves.push({
                    label: `Name: ${raw.name}`,
                    kind: "literal",
                    field: "name",
                    rawValue: raw.name,
                    displayValue: String(raw.name),
                });
            }
            if (raw.price !== undefined) {
                leaves.push({
                    label: `Price: ${raw.price}`,
                    kind: "literal",
                    field: "price",
                    rawValue: raw.price,
                    displayValue: String(raw.price),
                });
            }
            if (raw.quantity !== undefined) {
                leaves.push({
                    label: `Quantity: ${raw.quantity}`,
                    kind: "literal",
                    field: "quantity",
                    rawValue: raw.quantity,
                    displayValue: String(raw.quantity),
                });
            }
            return leaves;
        }

        if (typeName === "DiscountNode" || typeName === "TaxNode") {
            if (raw.value !== undefined) {
                leaves.push({
                    label: `Value: ${raw.value}`,
                    kind: "literal",
                    field: "value",
                    rawValue: raw.value,
                    displayValue: String(raw.value),
                });
            }
            if (raw.is_percent !== undefined) {
                const modeText = raw.is_percent ? "Percentage" : "Fixed";
                leaves.push({
                    label: `Mode: ${modeText}`,
                    kind: "mode",
                    field: "is_percent",
                    rawValue: raw.is_percent,
                    displayValue: modeText,
                });
            }
            return leaves;
        }

        if (typeName === "ShippingNode") {
            if (raw.value !== undefined) {
                leaves.push({
                    label: `Amount: ${raw.value}`,
                    kind: "literal",
                    field: "value",
                    rawValue: raw.value,
                    displayValue: String(raw.value),
                });
            }
            return leaves;
        }

        if (typeName === "GenerateNode") {
            return [];
        }

        // Generic fallback for any other statement object if AST schema expands
        for (const [k, v] of Object.entries(raw)) {
            if (k === "node_type" || k === "line" || Array.isArray(v) || isPlainObject(v)) continue;
            if (typeof v === "boolean") {
                leaves.push({
                    label: `${k}: ${v ? "Yes" : "No"}`,
                    kind: "mode",
                    field: k,
                    rawValue: v,
                    displayValue: String(v),
                });
            } else {
                leaves.push({
                    label: `${k}: ${v}`,
                    kind: "literal",
                    field: k,
                    rawValue: v,
                    displayValue: String(v),
                });
            }
        }
        return leaves;
    }

    /**
     * Dynamically constructs the academic AST tree model from the serialized
     * parser AST JSON. Real parser AST nodes are clearly separated from
     * visual attribute leaf nodes representing each statement's fields.
     */
    function buildGraphModel(ast) {
        state.nodesById.clear();
        state.allNodes = [];
        state.astNodes = [];
        state.leafCount = 0;
        let counter = 0;

        function createLeafNode(leafSpec, parentNode, depth) {
            const id = `n${++counter}`;
            const { width, height, displayLabel } = computeNodeSize(leafSpec.label, leafSpec.kind);
            const node = {
                id,
                parentId: parentNode.id,
                depth,
                isVisualLeaf: true,
                kind: leafSpec.kind,
                nodeType: "AttributeLeaf",
                title: leafSpec.label,
                displayLabel,
                field: leafSpec.field,
                rawValue: leafSpec.rawValue,
                displayValue: leafSpec.displayValue,
                line: parentNode.line,
                raw: null,
                scalarFields: {},
                hasExplicitType: false,
                width,
                height,
                children: [],
                x: 0,
                y: 0,
                subtreeWidth: width,
                totalDescendants: 0,
            };

            state.nodesById.set(id, node);
            state.allNodes.push(node);
            state.leafCount += 1;
            return node;
        }

        function createAstNode(raw, parentId, depth, keyHint) {
            const id = `n${++counter}`;
            const isRoot = depth === 0;
            const nodeType = typeof raw.node_type === "string" && raw.node_type.length > 0
                ? raw.node_type
                : (isRoot ? "InvoiceNode" : "Statement");
            const kind = isRoot ? "root" : "structural";
            const title = formatAstNodeTitle(raw, isRoot);
            const { width, height, displayLabel } = computeNodeSize(title, kind);

            const scalarFields = {};
            const childEntries = [];

            for (const [k, v] of Object.entries(raw)) {
                if (Array.isArray(v) && v.length > 0 && v.every(isPlainObject)) {
                    for (let i = 0; i < v.length; i++) {
                        childEntries.push({ raw: v[i], keyHint: `${k}[${i}]` });
                    }
                } else if (isPlainObject(v) && ("node_type" in v || "line" in v || "statements" in v)) {
                    childEntries.push({ raw: v, keyHint: k });
                } else {
                    scalarFields[k] = v;
                }
            }

            const node = {
                id,
                parentId,
                depth,
                keyHint,
                isVisualLeaf: false,
                kind,
                nodeType,
                title,
                displayLabel,
                raw,
                scalarFields,
                hasExplicitType: typeof raw.node_type === "string" && raw.node_type.length > 0,
                line: raw.line !== undefined ? raw.line : null,
                width,
                height,
                children: [],
                astChildCount: 0,
                leafChildCount: 0,
                x: 0,
                y: 0,
                subtreeWidth: width,
                totalDescendants: 0,
            };

            state.nodesById.set(id, node);
            state.allNodes.push(node);
            state.astNodes.push(node);

            // Real nested AST children (e.g., InvoiceNode.statements in exact source order)
            for (const entry of childEntries) {
                const childNode = createAstNode(entry.raw, id, depth + 1, entry.keyHint);
                node.children.push(childNode);
                node.astChildCount += 1;
                node.totalDescendants += 1 + childNode.totalDescendants;
            }

            // Visual attribute leaves for non-root statement nodes
            if (!isRoot) {
                const leafSpecs = buildAttributeLeaves(raw, nodeType);
                for (const spec of leafSpecs) {
                    const leafNode = createLeafNode(spec, node, depth + 1);
                    node.children.push(leafNode);
                    node.leafChildCount += 1;
                    node.totalDescendants += 1;
                }
            }

            return node;
        }

        state.root = createAstNode(ast, null, 0, "root");
    }

    function getVisibleChildren(node) {
        if (!node || state.collapsedIds.has(node.id)) return [];
        return node.children;
    }

    function childHorizontalGap(parentNode) {
        return parentNode.children.length > 0 && parentNode.children.every((c) => c.isVisualLeaf)
            ? LAYOUT.leafGap
            : LAYOUT.stmtGap;
    }

    function childVerticalGap(parentNode) {
        return parentNode.kind === "root" ? LAYOUT.vGapRoot : LAYOUT.vGapStmt;
    }

    /**
     * Two-pass top-down hierarchical tree layout:
     * 1. Bottom-up pass computes exact subtree widths from measured node boxes.
     * 2. Top-down pass centers each parent directly over its children span.
     */
    function computeLayout() {
        if (!state.root) return { visibleNodes: [], visibleEdges: [] };

        const visibleNodes = [];
        const visibleEdges = [];

        function measureSubtree(node) {
            const children = getVisibleChildren(node);
            if (children.length === 0) {
                node.subtreeWidth = node.width;
                return node.subtreeWidth;
            }
            const gap = childHorizontalGap(node);
            let childrenSpan = 0;
            children.forEach((child, index) => {
                childrenSpan += measureSubtree(child);
                if (index > 0) childrenSpan += gap;
            });
            node.subtreeWidth = Math.max(node.width, childrenSpan);
            return node.subtreeWidth;
        }

        function assignPositions(node, centerX, topY) {
            node.x = centerX - node.width / 2;
            node.y = topY;
            visibleNodes.push(node);

            const children = getVisibleChildren(node);
            if (children.length === 0) return;

            const gap = childHorizontalGap(node);
            const vGap = childVerticalGap(node);

            let childrenTotalWidth = 0;
            children.forEach((child, index) => {
                childrenTotalWidth += child.subtreeWidth;
                if (index > 0) childrenTotalWidth += gap;
            });

            let cursorX = centerX - childrenTotalWidth / 2;
            const childTopY = topY + node.height + vGap;

            for (const child of children) {
                const childCenterX = cursorX + child.subtreeWidth / 2;
                assignPositions(child, childCenterX, childTopY);
                visibleEdges.push({ from: node, to: child });
                cursorX += child.subtreeWidth + gap;
            }
        }

        measureSubtree(state.root);
        assignPositions(state.root, 0, 0);

        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;

        for (const n of visibleNodes) {
            minX = Math.min(minX, n.x);
            minY = Math.min(minY, n.y);
            maxX = Math.max(maxX, n.x + n.width);
            maxY = Math.max(maxY, n.y + n.height + (n.children.length > 0 ? 12 : 0));
        }

        state.layoutBounds = {
            minX,
            minY,
            maxX,
            maxY,
            width: Math.max(1, maxX - minX),
            height: Math.max(1, maxY - minY),
        };

        return { visibleNodes, visibleEdges };
    }

    function applyCamera() {
        const camera = el("ast-camera");
        if (camera) {
            camera.setAttribute("transform", `translate(${state.tx.toFixed(2)}, ${state.ty.toFixed(2)}) scale(${state.scale.toFixed(4)})`);
        }
        const zoomEl = el("ast-zoom-level");
        if (zoomEl) {
            zoomEl.textContent = `${Math.round(state.scale * 100)}%`;
        }
    }

    function setZoomAt(targetScale, clientX, clientY) {
        const viewport = el("ast-viewport");
        if (!viewport) return;
        const rect = viewport.getBoundingClientRect();
        const clamped = Math.min(LAYOUT.maxZoom, Math.max(LAYOUT.minZoom, targetScale));

        const px = clientX !== undefined ? clientX - rect.left : rect.width / 2;
        const py = clientY !== undefined ? clientY - rect.top : rect.height / 2;

        const worldX = (px - state.tx) / state.scale;
        const worldY = (py - state.ty) / state.scale;

        state.scale = clamped;
        state.tx = px - worldX * state.scale;
        state.ty = py - worldY * state.scale;
        applyCamera();
    }

    function fitToScreen() {
        const viewport = el("ast-viewport");
        if (!viewport || !state.root) return;
        const rect = viewport.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;

        const b = state.layoutBounds;
        const availW = Math.max(100, rect.width - LAYOUT.padding * 2);
        const availH = Math.max(100, rect.height - LAYOUT.padding * 2);

        const fitScale = Math.min(availW / b.width, availH / b.height, 1.15);
        state.scale = Math.min(LAYOUT.maxZoom, Math.max(LAYOUT.minZoom, fitScale));

        const contentCenterX = b.minX + b.width / 2;
        const contentCenterY = b.minY + b.height / 2;

        state.tx = rect.width / 2 - contentCenterX * state.scale;
        state.ty = rect.height / 2 - contentCenterY * state.scale;
        applyCamera();
    }

    function resetView() {
        const viewport = el("ast-viewport");
        if (!viewport || !state.root) return;
        const rect = viewport.getBoundingClientRect();
        state.scale = 1;
        const rootCenterX = state.root.x + state.root.width / 2;
        state.tx = rect.width / 2 - rootCenterX;
        state.ty = 40 - state.root.y;
        applyCamera();
    }

    function centerOnNode(node) {
        const viewport = el("ast-viewport");
        if (!viewport || !node) return;
        const rect = viewport.getBoundingClientRect();
        const cx = node.x + node.width / 2;
        const cy = node.y + node.height / 2;
        state.tx = rect.width / 2 - cx * state.scale;
        state.ty = rect.height / 2 - cy * state.scale;
        applyCamera();
    }

    function renderGraph() {
        const edgesLayer = el("ast-edges");
        const nodesLayer = el("ast-nodes");
        if (!edgesLayer || !nodesLayer || !state.root) return;

        edgesLayer.replaceChildren();
        nodesLayer.replaceChildren();

        const { visibleNodes, visibleEdges } = computeLayout();
        const activeId = state.selectedId || state.hoveredId;

        // Straight parent-to-child connecting lines
        for (const edge of visibleEdges) {
            const isHighlighted = activeId && (edge.from.id === activeId || edge.to.id === activeId);
            const line = svgEl("line", {
                class: "ast-edge" + (isHighlighted ? " is-highlighted" : activeId ? " is-dimmed" : ""),
                x1: (edge.from.x + edge.from.width / 2).toFixed(2),
                y1: (edge.from.y + edge.from.height).toFixed(2),
                x2: (edge.to.x + edge.to.width / 2).toFixed(2),
                y2: edge.to.y.toFixed(2),
                "data-from": edge.from.id,
                "data-to": edge.to.id,
            });
            edgesLayer.appendChild(line);
        }

        // Rectangular academic tree nodes
        for (const node of visibleNodes) {
            const style = NODE_STYLES[node.kind] || NODE_STYLES.structural;
            const isSelected = state.selectedId === node.id;
            const isCollapsed = state.collapsedIds.has(node.id);
            const hasChildren = node.children.length > 0;

            const g = svgEl("g", {
                class: `ast-node node-kind-${node.kind}${node.isVisualLeaf ? " is-leaf" : ""}${isSelected ? " is-selected" : ""}${isCollapsed ? " is-collapsed" : ""}`,
                transform: `translate(${node.x.toFixed(2)}, ${node.y.toFixed(2)})`,
                "data-id": node.id,
                tabindex: "0",
                role: "button",
                "aria-label": node.isVisualLeaf
                    ? `Attribute ${node.title}`
                    : `${node.title}${node.line !== null ? `, Line ${node.line}` : ""}`,
            });

            // Thin outer selection outline
            g.appendChild(svgEl("rect", {
                class: "node-ring",
                x: -3,
                y: -3,
                width: node.width + 6,
                height: node.height + 6,
                rx: 4,
                ry: 4,
            }));

            // Main flat rectangular node box
            g.appendChild(svgEl("rect", {
                class: "node-box",
                x: 0,
                y: 0,
                width: node.width,
                height: node.height,
                rx: 2,
                ry: 2,
                fill: style.fill,
                stroke: style.stroke,
                "stroke-width": style.strokeWidth,
            }));

            // Centered single-line readable label
            const labelEl = svgEl("text", {
                class: "ast-node-label",
                x: (node.width / 2).toFixed(2),
                y: (node.height / 2).toFixed(2),
                "text-anchor": "middle",
                "dominant-baseline": "central",
                fill: style.textColor,
                style: `font: ${style.font}`,
            });
            labelEl.textContent = node.displayLabel;
            g.appendChild(labelEl);

            // Subtle expand/collapse toggle at bottom center
            if (hasChildren) {
                const toggleG = svgEl("g", {
                    class: "ast-toggle",
                    transform: `translate(${(node.width / 2).toFixed(2)}, ${node.height})`,
                    role: "button",
                    "aria-label": isCollapsed
                        ? `Expand ${node.children.length} children`
                        : "Collapse children",
                });
                toggleG.appendChild(svgEl("circle", {
                    cx: 0,
                    cy: 0,
                    r: 8,
                }));
                const toggleLabel = svgEl("text", { x: 0, y: 0.5 });
                toggleLabel.textContent = isCollapsed ? `+${node.children.length}` : "−";
                toggleG.appendChild(toggleLabel);

                toggleG.addEventListener("pointerdown", (e) => e.stopPropagation());
                toggleG.addEventListener("click", (e) => {
                    e.stopPropagation();
                    toggleCollapse(node.id);
                });
                g.appendChild(toggleG);
            }

            // Interactions
            g.addEventListener("pointerenter", (e) => {
                state.hoveredId = node.id;
                updateEdgeHighlights();
                showTooltip(node, e);
            });
            g.addEventListener("pointermove", (e) => {
                positionTooltip(e);
            });
            g.addEventListener("pointerleave", () => {
                state.hoveredId = null;
                updateEdgeHighlights();
                hideTooltip();
            });
            g.addEventListener("click", (e) => {
                if (state.didDrag) return;
                e.stopPropagation();
                selectNode(node.id);
            });
            g.addEventListener("keydown", (e) => {
                if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    selectNode(node.id);
                }
            });

            nodesLayer.appendChild(g);
        }

        updatePreorderBar();
        updateToolbarState();
        applyCamera();
    }

    function updateEdgeHighlights() {
        const activeId = state.selectedId || state.hoveredId;
        const edges = document.querySelectorAll("#ast-edges .ast-edge");
        edges.forEach((edge) => {
            const from = edge.getAttribute("data-from");
            const to = edge.getAttribute("data-to");
            const match = Boolean(activeId && (from === activeId || to === activeId));
            edge.classList.toggle("is-highlighted", match);
            edge.classList.toggle("is-dimmed", Boolean(activeId && !match));
        });
    }

    function showTooltip(node, event) {
        const tip = el("ast-tooltip");
        if (!tip) return;
        tip.replaceChildren();

        const title = document.createElement("div");
        title.className = "ast-tooltip-title";
        title.textContent = node.title;
        tip.appendChild(title);

        const meta = document.createElement("div");
        meta.className = "ast-tooltip-meta";
        if (node.isVisualLeaf) {
            const parentNode = node.parentId ? state.nodesById.get(node.parentId) : null;
            meta.textContent = parentNode
                ? `Visual attribute · ${parentNode.nodeType}`
                : "Visual attribute leaf";
        } else {
            const parts = [node.nodeType];
            if (node.line !== null) parts.push(`Line ${node.line}`);
            if (node.astChildCount > 0) {
                parts.push(`${node.astChildCount} statement${node.astChildCount === 1 ? "" : "s"}`);
            } else if (node.leafChildCount > 0) {
                parts.push(`${node.leafChildCount} attribute${node.leafChildCount === 1 ? "" : "s"}`);
            }
            meta.textContent = parts.join(" · ");
        }
        tip.appendChild(meta);

        if (node.isVisualLeaf) {
            const row = document.createElement("div");
            row.className = "ast-tooltip-row";
            const k = document.createElement("span");
            k.textContent = node.field;
            const v = document.createElement("strong");
            v.textContent = String(node.rawValue);
            row.append(k, v);
            tip.appendChild(row);
        } else {
            for (const [k, v] of Object.entries(node.scalarFields)) {
                if (k === "node_type" || k === "line" || Array.isArray(v)) continue;
                const row = document.createElement("div");
                row.className = "ast-tooltip-row";
                const keySpan = document.createElement("span");
                keySpan.textContent = k;
                const valStrong = document.createElement("strong");
                valStrong.textContent = String(v);
                row.append(keySpan, valStrong);
                tip.appendChild(row);
            }
        }

        tip.hidden = false;
        positionTooltip(event);
    }

    function positionTooltip(event) {
        const tip = el("ast-tooltip");
        const viewport = el("ast-viewport");
        if (!tip || !viewport || tip.hidden) return;
        const rect = viewport.getBoundingClientRect();
        const tipW = tip.offsetWidth || 200;
        const tipH = tip.offsetHeight || 80;

        let x = event.clientX - rect.left + 16;
        let y = event.clientY - rect.top + 16;

        if (x + tipW > rect.width - 10) x = event.clientX - rect.left - tipW - 14;
        if (y + tipH > rect.height - 10) y = event.clientY - rect.top - tipH - 14;
        x = Math.max(8, x);
        y = Math.max(8, y);

        tip.style.left = `${x}px`;
        tip.style.top = `${y}px`;
    }

    function hideTooltip() {
        const tip = el("ast-tooltip");
        if (tip) tip.hidden = true;
    }

    function selectNode(nodeId) {
        state.selectedId = nodeId;
        const node = nodeId ? state.nodesById.get(nodeId) : null;

        document.querySelectorAll("#ast-nodes .ast-node").forEach((n) => {
            n.classList.toggle("is-selected", n.getAttribute("data-id") === nodeId);
        });
        document.querySelectorAll("#preorder .ast-preorder-chip").forEach((chip) => {
            chip.classList.toggle("is-active", chip.getAttribute("data-id") === nodeId);
        });

        updateEdgeHighlights();
        renderInspector(node);
    }

    function renderInspector(node) {
        const badge = el("ast-inspector-badge");
        const body = el("ast-inspector-body");
        if (!badge || !body) return;

        body.replaceChildren();

        if (!node) {
            badge.className = "ast-badge";
            badge.textContent = "None";
            const p = document.createElement("p");
            p.className = "ast-inspector-placeholder";
            p.textContent = "Click any node in the tree to inspect its AST type, attributes, source line, and child relationships.";
            body.appendChild(p);
            return;
        }

        const style = NODE_STYLES[node.kind] || NODE_STYLES.structural;
        badge.className = `ast-badge ${style.badgeClass}`;
        badge.textContent = node.isVisualLeaf
            ? (node.kind === "mode" ? "Mode Leaf" : "Attribute Leaf")
            : node.nodeType;

        const title = document.createElement("h3");
        title.className = "ast-detail-title";
        title.textContent = node.title;
        body.appendChild(title);

        const sub = document.createElement("p");
        sub.className = "ast-detail-sub";
        const parentNode = node.parentId ? state.nodesById.get(node.parentId) : null;
        if (node.isVisualLeaf) {
            sub.textContent = parentNode
                ? `Visual attribute of ${parentNode.nodeType}`
                : "Visual attribute leaf";
        } else {
            sub.textContent = parentNode
                ? `Depth ${node.depth} · Parent: ${parentNode.title}`
                : `Depth 0 · Root AST node`;
        }
        body.appendChild(sub);

        const table = document.createElement("table");
        table.className = "ast-detail-table";
        const tbody = document.createElement("tbody");

        const addRow = (key, val) => {
            const tr = document.createElement("tr");
            const th = document.createElement("th");
            th.textContent = key;
            const td = document.createElement("td");
            td.textContent = String(val);
            tr.append(th, td);
            tbody.appendChild(tr);
        };

        if (node.isVisualLeaf) {
            addRow("Category", node.kind === "mode" ? "Mode attribute" : "Literal attribute");
            addRow("AST field", node.field);
            addRow("Raw value", typeof node.rawValue === "boolean" ? String(node.rawValue) : node.rawValue);
            addRow("Display value", node.displayValue);
            if (node.line !== null) addRow("Source line", `Line ${node.line}`);
        } else {
            addRow("node_type", node.nodeType);
            if (node.line !== null) addRow("Source line", `Line ${node.line}`);
            if (node.astChildCount > 0) {
                addRow("AST children", node.astChildCount);
            }
            if (node.leafChildCount > 0) {
                addRow("Attribute leaves", node.leafChildCount);
            }
            for (const [k, v] of Object.entries(node.scalarFields)) {
                if (k === "node_type" || k === "line") continue;
                if (Array.isArray(v)) {
                    addRow(k, `[${v.length} item${v.length === 1 ? "" : "s"}]`);
                } else {
                    addRow(k, typeof v === "boolean" ? String(v) : v);
                }
            }
        }

        table.appendChild(tbody);
        body.appendChild(table);

        if (node.isVisualLeaf) {
            const note = document.createElement("p");
            note.className = "ast-detail-note";
            note.textContent = "This leaf is a visual representation of an existing field on the parent AST node, not a separate parser node.";
            body.appendChild(note);
        } else if (!node.hasExplicitType) {
            const note = document.createElement("p");
            note.className = "ast-detail-note";
            note.textContent = "This AST object did not include an explicit node_type field in the loaded JSON.";
            body.appendChild(note);
        }

        if (node.children.length > 0) {
            const isCollapsed = state.collapsedIds.has(node.id);
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "secondary ast-detail-btn";
            btn.textContent = isCollapsed
                ? `Expand children (+${node.children.length})`
                : "Collapse children";
            btn.addEventListener("click", () => toggleCollapse(node.id));
            body.appendChild(btn);
        }
    }

    function toggleCollapse(nodeId) {
        if (state.collapsedIds.has(nodeId)) {
            state.collapsedIds.delete(nodeId);
        } else {
            state.collapsedIds.add(nodeId);
            let cursor = state.selectedId ? state.nodesById.get(state.selectedId) : null;
            while (cursor && cursor.parentId) {
                if (cursor.parentId === nodeId) {
                    state.selectedId = nodeId;
                    break;
                }
                cursor = state.nodesById.get(cursor.parentId);
            }
        }
        renderGraph();
        renderInspector(state.selectedId ? state.nodesById.get(state.selectedId) : null);
    }

    function expandAll() {
        state.collapsedIds.clear();
        renderGraph();
        renderInspector(state.selectedId ? state.nodesById.get(state.selectedId) : null);
        fitToScreen();
    }

    function collapseAll() {
        state.collapsedIds.clear();
        for (const node of state.allNodes) {
            if (node.children.length > 0) {
                state.collapsedIds.add(node.id);
            }
        }
        state.selectedId = state.root ? state.root.id : null;
        renderGraph();
        renderInspector(state.root);
        fitToScreen();
    }

    function updateStats() {
        const totalEl = el("ast-stat-total");
        const leavesEl = el("ast-stat-leaves");
        const rootEl = el("ast-stat-root");
        const stmtsEl = el("ast-stat-statements");

        if (!state.root) {
            if (totalEl) totalEl.textContent = "0";
            if (leavesEl) leavesEl.textContent = "0";
            if (rootEl) rootEl.textContent = "—";
            if (stmtsEl) stmtsEl.textContent = "0";
            return;
        }

        const stmtCount = Array.isArray(state.rawAst?.statements)
            ? state.rawAst.statements.length
            : state.root.astChildCount;

        if (totalEl) totalEl.textContent = String(state.astNodes.length);
        if (leavesEl) leavesEl.textContent = String(state.leafCount);
        if (rootEl) {
            rootEl.textContent = state.root.title;
            rootEl.title = state.root.title;
        }
        if (stmtsEl) stmtsEl.textContent = String(stmtCount);
    }

    /**
     * Preorder traversal strictly over actual parser AST nodes
     * (excluding visual attribute leaves).
     */
    function updatePreorderBar() {
        const container = el("preorder");
        if (!container || !state.root) return;
        container.replaceChildren();

        const order = [];
        function walk(node) {
            if (node.isVisualLeaf) return;
            order.push(node);
            for (const child of node.children) {
                walk(child);
            }
        }
        walk(state.root);

        order.forEach((node, index) => {
            if (index > 0) {
                const arrow = document.createElement("span");
                arrow.className = "ast-preorder-arrow";
                arrow.textContent = "→";
                container.appendChild(arrow);
            }
            const chip = document.createElement("button");
            chip.type = "button";
            chip.className = "ast-preorder-chip" + (state.selectedId === node.id ? " is-active" : "");
            chip.setAttribute("data-id", node.id);
            chip.textContent = node.title;
            chip.addEventListener("click", () => {
                if (state.viewMode !== "tree") {
                    setViewMode("tree");
                }
                let curr = node;
                let expandedAny = false;
                while (curr.parentId) {
                    if (state.collapsedIds.has(curr.parentId)) {
                        state.collapsedIds.delete(curr.parentId);
                        expandedAny = true;
                    }
                    curr = state.nodesById.get(curr.parentId);
                }
                state.selectedId = node.id;
                if (expandedAny) {
                    renderGraph();
                } else {
                    selectNode(node.id);
                }
                renderInspector(node);
                centerOnNode(node);
            });
            container.appendChild(chip);
        });
    }

    function renderAstJsonPanel() {
        const pre = el("ast-json-content");
        if (!pre) return;
        if (!state.rawAst) {
            pre.textContent = "No AST JSON available.";
            return;
        }
        pre.textContent = JSON.stringify(state.rawAst, null, 2);
    }

    function setViewMode(mode) {
        const nextMode = mode === "json" ? "json" : "tree";
        state.viewMode = nextMode;

        const bodyWrap = el("ast-tree-body") || document.querySelector(".ast-body");
        const jsonWrap = el("ast-json-panel");
        const btnTree = el("ast-view-tree");
        const btnJson = el("ast-view-json");
        const traversalBar = document.querySelector(".ast-traversal-bar");

        if (bodyWrap) bodyWrap.hidden = nextMode === "json";
        if (traversalBar) traversalBar.hidden = nextMode === "json";
        if (jsonWrap) jsonWrap.hidden = nextMode !== "json";
        if (btnTree) {
            btnTree.classList.toggle("is-active", nextMode === "tree");
            btnTree.setAttribute("aria-selected", String(nextMode === "tree"));
        }
        if (btnJson) {
            btnJson.classList.toggle("is-active", nextMode === "json");
            btnJson.setAttribute("aria-selected", String(nextMode === "json"));
        }

        if (nextMode === "json") {
            renderAstJsonPanel();
        } else if (state.root) {
            requestAnimationFrame(() => fitToScreen());
        }
    }

    function updateToolbarState() {
        const hasAst = Boolean(state.root);
        const hasCollapsible = state.allNodes.some((n) => n.children.length > 0);
        const ids = ["ast-zoom-in", "ast-zoom-out", "ast-fit", "ast-reset"];
        ids.forEach((id) => {
            const btn = el(id);
            if (btn) btn.disabled = !hasAst;
        });
        const expandBtn = el("ast-expand-all");
        const collapseBtn = el("ast-collapse-all");
        if (expandBtn) expandBtn.disabled = !hasCollapsible;
        if (collapseBtn) collapseBtn.disabled = !hasCollapsible;
    }

    function bindInteractions() {
        const viewport = el("ast-viewport");
        if (!viewport) return;

        let activePointerId = null;
        let captured = false;

        viewport.addEventListener("pointerdown", (e) => {
            if (e.button !== 0 && e.pointerType === "mouse") return;
            state.isPanning = true;
            state.didDrag = false;
            activePointerId = e.pointerId;
            captured = false;
            state.panStartX = e.clientX;
            state.panStartY = e.clientY;
            state.panOriginX = state.tx;
            state.panOriginY = state.ty;
        });

        viewport.addEventListener("pointermove", (e) => {
            if (!state.isPanning) return;
            const dx = e.clientX - state.panStartX;
            const dy = e.clientY - state.panStartY;
            if (!state.didDrag && (Math.abs(dx) > 4 || Math.abs(dy) > 4)) {
                state.didDrag = true;
                viewport.classList.add("is-panning");
                hideTooltip();
                if (!captured && activePointerId !== null) {
                    try {
                        viewport.setPointerCapture?.(activePointerId);
                        captured = true;
                    } catch (_) {}
                }
            }
            if (state.didDrag) {
                state.tx = state.panOriginX + dx;
                state.ty = state.panOriginY + dy;
                applyCamera();
            }
        });

        const endPan = () => {
            if (!state.isPanning) return;
            state.isPanning = false;
            if (captured && activePointerId !== null) {
                try {
                    viewport.releasePointerCapture?.(activePointerId);
                } catch (_) {}
            }
            activePointerId = null;
            captured = false;
            viewport.classList.remove("is-panning");
            setTimeout(() => { state.didDrag = false; }, 0);
        };
        viewport.addEventListener("pointerup", endPan);
        viewport.addEventListener("pointercancel", endPan);

        viewport.addEventListener("click", () => {
            if (!state.didDrag) {
                selectNode(null);
            }
        });

        viewport.addEventListener("wheel", (e) => {
            if (!state.root) return;
            e.preventDefault();
            const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
            setZoomAt(state.scale * factor, e.clientX, e.clientY);
        }, { passive: false });

        viewport.addEventListener("keydown", (e) => {
            if (!state.root) return;
            if (e.key === "+" || e.key === "=") {
                e.preventDefault();
                setZoomAt(state.scale * LAYOUT.zoomStep);
            } else if (e.key === "-") {
                e.preventDefault();
                setZoomAt(state.scale / LAYOUT.zoomStep);
            } else if (e.key === "0") {
                e.preventDefault();
                fitToScreen();
            } else if (e.key === "Escape") {
                selectNode(null);
            }
        });

        el("ast-zoom-in")?.addEventListener("click", () => setZoomAt(state.scale * LAYOUT.zoomStep));
        el("ast-zoom-out")?.addEventListener("click", () => setZoomAt(state.scale / LAYOUT.zoomStep));
        el("ast-fit")?.addEventListener("click", fitToScreen);
        el("ast-reset")?.addEventListener("click", resetView);
        el("ast-expand-all")?.addEventListener("click", expandAll);
        el("ast-collapse-all")?.addEventListener("click", collapseAll);

        el("ast-view-tree")?.addEventListener("click", () => setViewMode("tree"));
        el("ast-view-json")?.addEventListener("click", () => setViewMode("json"));
        el("ast-json-copy")?.addEventListener("click", () => {
            if (!state.rawAst) return;
            const btn = el("ast-json-copy");
            const text = JSON.stringify(state.rawAst, null, 2);
            if (navigator.clipboard?.writeText) {
                navigator.clipboard.writeText(text).then(() => {
                    if (btn) {
                        const prev = btn.textContent;
                        btn.textContent = "Copied!";
                        setTimeout(() => { btn.textContent = prev; }, 1400);
                    }
                }).catch(() => {});
            }
        });

        let resizeTimer = null;
        window.addEventListener("resize", () => {
            clearTimeout(resizeTimer);
            resizeTimer = setTimeout(() => {
                if (state.root && state.viewMode === "tree") fitToScreen();
            }, 150);
        });
    }

    function loadAst(ast) {
        const empty = el("ast-empty");
        const edgesLayer = el("ast-edges");
        const nodesLayer = el("ast-nodes");

        if (!ast || typeof ast !== "object") {
            state.rawAst = null;
            state.root = null;
            state.nodesById.clear();
            state.allNodes = [];
            state.astNodes = [];
            state.leafCount = 0;
            state.selectedId = null;
            if (edgesLayer) edgesLayer.replaceChildren();
            if (nodesLayer) nodesLayer.replaceChildren();
            const preorder = el("preorder");
            if (preorder) preorder.textContent = "—";
            renderInspector(null);
            renderAstJsonPanel();
            if (empty) empty.hidden = false;
            updateStats();
            updateToolbarState();
            return;
        }

        if (empty) empty.hidden = true;
        state.rawAst = ast;
        state.collapsedIds.clear();
        state.selectedId = null;
        buildGraphModel(ast);
        updateStats();
        renderGraph();
        renderAstJsonPanel();
        selectNode(state.root.id);
        setViewMode(state.viewMode);
        if (state.viewMode === "tree") {
            requestAnimationFrame(() => fitToScreen());
        }
    }

    function refreshView() {
        if (!state.root) return;
        renderGraph();
        renderAstJsonPanel();
        if (state.viewMode === "tree") {
            requestAnimationFrame(() => fitToScreen());
        }
    }

    function init() {
        if (!el("ast-svg")) return;
        bindInteractions();
        updateToolbarState();

        if (document.body.dataset.astManaged === "workspace") {
            return;
        }

        try {
            const raw = sessionStorage.getItem("billScriptResult");
            if (raw) {
                const data = JSON.parse(raw);
                loadAst(data?.ast || null);
                return;
            }
        } catch (err) {
            console.warn("Unable to read stored BillScript AST:", err);
        }
        loadAst(null);
    }

    window.BillScriptAstGraph = {
        loadAst,
        fitToScreen,
        resetView,
        expandAll,
        collapseAll,
        refreshView,
        setViewMode,
    };
    document.addEventListener("DOMContentLoaded", init);
})();
