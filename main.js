const { Plugin, PluginSettingTab, Setting, MarkdownView } = require("obsidian");

const DEFAULT_SETTINGS = {
    enableWarmTint: true,
    tintHeader: true,
    columnWidth: 380,
    redirectWheel: true
};

module.exports = class ProfessionalReadingMode extends Plugin {
    async onload() {
        await this.loadSettings();

        this.running = true;
        this.readingViews = new Map();
        this.scrollAnimations = new Map();
        this.layoutFrame = null;
        this.readingLeaves = new Set();
        this.readingTabs = new Set();
        this.unfocusedTabs = new Set();
        this.tabStateTargets = new Set();

        // Watch only leaf and tab elements, not every class change in the vault.
        this.tabStateObserver = new MutationObserver(records => {
            if (records.some(record => {
                if (record.attributeName !== "class") return true;
                const flag = record.target.matches(".workspace-leaf") ? "mod-active" : "is-active";
                const wasActive = (record.oldValue || "").split(/\s+/).includes(flag);
                return wasActive !== record.target.classList.contains(flag);
            })) this.scheduleLayout();
        });

        // A section can overflow horizontally without changing its own box size.
        // Observe both geometry and changes to the rendered Markdown.
        this.resizeObserver = new ResizeObserver(() => this.scheduleLayout());
        this.domObserver = new MutationObserver(records => {
            if (records.some(record => this.affectsReadingView(record))) {
                this.scheduleLayout();
            }
        });
        this.domObserver.observe(document.body, {
            subtree: true,
            childList: true,
            attributes: true,
            attributeFilter: ["data-mode"]
        });

        this.registerEvent(this.app.workspace.on("layout-change", () => this.scheduleLayout()));
        this.registerEvent(this.app.workspace.on("active-leaf-change", () => this.scheduleLayout()));
        this.registerEvent(this.app.workspace.on("file-open", () => this.scheduleLayout()));
        this.registerMarkdownPostProcessor(() => this.scheduleLayout());

        this.registerDomEvent(document, "load", event => {
            if (event.target.closest?.(".markdown-preview-view")) this.scheduleLayout();
        }, true);

        if (document.fonts) {
            this.registerDomEvent(document.fonts, "loadingdone", () => this.scheduleLayout());
        }

        this.registerDomEvent(window, "resize", () => this.scheduleLayout());

        this.applySettings();
        this.addSettingTab(new ProfessionalReadingModeSettingTab(this.app, this));

        this.registerDomEvent(document, "keydown", event => this.handleKeyDown(event), true);
        this.registerDomEvent(document, "wheel", event => this.handleWheel(event), { passive: false });
        this.registerDomEvent(document, "pointerdown", event => {
            const container = event.target.closest?.(".markdown-preview-view");
            if (container) this.stopScroll(container);
        }, true);

        this.app.workspace.onLayoutReady(() => this.scheduleLayout());
    }

    onunload() {
        this.running = false;
        if (this.layoutFrame != null) cancelAnimationFrame(this.layoutFrame);
        this.layoutFrame = null;

        this.domObserver?.disconnect();
        this.resizeObserver?.disconnect();
        this.tabStateObserver?.disconnect();
        this.updateClassSet(this.readingLeaves, new Set(), "prm-reading-leaf");
        this.updateClassSet(this.readingTabs, new Set(), "prm-reading-tab");
        this.updateClassSet(this.unfocusedTabs, new Set(), "prm-unfocused-tab");
        this.tabStateTargets.clear();

        for (const container of this.readingViews?.keys() ?? []) {
            this.removeReadingView(container);
        }
        for (const container of this.scrollAnimations?.keys() ?? []) {
            this.stopScroll(container);
        }

        document.body.classList.remove("prm-warm-tint", "prm-tint-header");
        document.body.style.removeProperty("--prm-column-width");
    }

    async loadSettings() {
        this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
    }

    async saveSettings() {
        await this.saveData(this.settings);
        this.applySettings();
    }

    applySettings() {
        if (!this.running) return;
        document.body.classList.toggle("prm-warm-tint", this.settings.enableWarmTint);
        document.body.classList.toggle("prm-tint-header", this.settings.enableWarmTint && this.settings.tintHeader);
        document.body.style.setProperty("--prm-column-width", `${this.settings.columnWidth}px`);
        this.scheduleLayout();
    }

    // Only react to relevant structural changes in the rest of the workspace.
    affectsReadingView(record) {
        if (record.type === "attributes") return true; // data-mode
        if (record.target.closest?.(".markdown-preview-view")) return true;
        return [...record.addedNodes, ...record.removedNodes].some(node =>
            node.nodeType === 1 && (
                node.matches(".markdown-preview-view, .markdown-reading-view") ||
                node.querySelector(".markdown-preview-view")
            )
        );
    }

    scheduleLayout() {
        if (!this.running || this.layoutFrame != null) return;
        this.layoutFrame = requestAnimationFrame(() => {
            this.layoutFrame = null;
            if (this.running) this.updateReadingViews();
        });
    }

    getReadingView(view) {
        if (!(view instanceof MarkdownView) || view.getMode() !== "preview") return null;
        return view.containerEl.querySelector(".markdown-reading-view .markdown-preview-view")
            || view.containerEl.querySelector(".markdown-preview-view");
    }

    getActiveReadingView() {
        return this.getReadingView(this.app.workspace.getActiveViewOfType(MarkdownView));
    }

    updateReadingViews() {
        const current = new Map();
        const leaves = this.app.workspace.getLeavesOfType("markdown");
        this.updateTabAppearance(leaves);

        for (const leaf of leaves) {
            const container = this.getReadingView(leaf.view);
            const section = container?.querySelector(".markdown-preview-section");
            if (container && section) current.set(container, section);
        }

        for (const [container, state] of this.readingViews) {
            if (current.get(container) !== state.section) this.removeReadingView(container);
        }

        for (const [container, section] of current) {
            let state = this.readingViews.get(container);
            if (!state) {
                const spacer = container.ownerDocument.createElement("div");
                spacer.className = "prm-end-spacer";
                spacer.setAttribute("aria-hidden", "true");
                container.appendChild(spacer);

                const observer = new MutationObserver(records => {
                    // Ignore updates to the spacer itself.
                    if (records.some(record => record.target !== spacer)) this.scheduleLayout();
                });
                observer.observe(container, {
                    subtree: true,
                    childList: true,
                    characterData: true,
                    attributes: true,
                    attributeFilter: ["class", "style", "hidden", "open"]
                });

                state = { section, spacer, observer };
                this.readingViews.set(container, state);
                this.resizeObserver.observe(container);
                this.resizeObserver.observe(section);
            }

            // Obsidian can rebuild a preview and remove the spacer.
            if (state.spacer.parentElement !== container) container.appendChild(state.spacer);
            this.updateEndSpacer(container, state);
        }
    }

    // The selected tab in a pane group can remain visible even when focus moves
    // to the file explorer, another split or a sidebar. Track both separately.
    updateTabAppearance(leaves) {
        const readingLeaves = new Set();
        const readingTabs = new Set();
        const unfocusedTabs = new Set();
        const targets = new Set();
        const groups = new Map();

        for (const leaf of leaves) {
            const view = leaf.view;
            if (!(view instanceof MarkdownView)) continue;

            const leafEl = view.containerEl.closest(".workspace-leaf");
            if (!leafEl) continue;

            targets.add(leafEl);
            const isReading = view.getMode() === "preview";
            if (isReading) readingLeaves.add(leafEl);

            const group = leafEl.closest(".workspace-tabs");
            if (!group || !leafEl.getClientRects().length) continue;

            if (!groups.has(group)) {
                const headers = [...group.querySelectorAll(".workspace-tab-header")]
                    .filter(header => header.closest(".workspace-tabs") === group);
                const panes = [...leafEl.parentElement.children]
                    .filter(pane => pane.matches(".workspace-leaf"));
                const visible = panes.filter(pane => pane.getClientRects().length);
                groups.set(group, { headers, panes, visible });
                for (const header of headers) targets.add(header);
            }

            const { headers, panes, visible } = groups.get(group);
            // Ordinary tabs: the visible leaf belongs to the selected header.
            // If several leaves are visible (stacked tabs), match by DOM order.
            const header = visible.length === 1 && visible[0] === leafEl
                ? headers.find(tab => tab.classList.contains("is-active"))
                : headers.length === panes.length
                    ? headers[panes.indexOf(leafEl)]
                    : null;
            if (!header?.classList.contains("is-active")) continue;

            if (isReading) readingTabs.add(header);
            if (!leafEl.classList.contains("mod-active")) unfocusedTabs.add(header);
        }

        this.readingLeaves = this.updateClassSet(this.readingLeaves, readingLeaves, "prm-reading-leaf");
        this.readingTabs = this.updateClassSet(this.readingTabs, readingTabs, "prm-reading-tab");
        this.unfocusedTabs = this.updateClassSet(this.unfocusedTabs, unfocusedTabs, "prm-unfocused-tab");

        if (targets.size !== this.tabStateTargets.size ||
            [...targets].some(target => !this.tabStateTargets.has(target))) {
            this.tabStateObserver.disconnect();
            for (const target of targets) {
                this.tabStateObserver.observe(target, {
                    attributes: true,
                    attributeOldValue: true,
                    attributeFilter: ["class", "style", "hidden"]
                });
            }
            this.tabStateTargets = targets;
        }
    }

    updateClassSet(previous, current, className) {
        for (const element of previous) {
            if (!current.has(element)) element.classList.remove(className);
        }
        for (const element of current) {
            if (!element.classList.contains(className)) element.classList.add(className);
        }
        return current;
    }

    updateEndSpacer(container, { section, spacer }) {
        if (!container.clientWidth || !section.getClientRects().length) return;

        // Multi-column overflow is included in section.scrollWidth even when
        // the section's own CSS width stays unchanged. Translate its right edge
        // into the scroll container's coordinate system (independent of scrollLeft).
        const sectionStart = section.getBoundingClientRect().left
            - container.getBoundingClientRect().left
            - container.clientLeft + container.scrollLeft;
        const end = Math.ceil(sectionStart + Math.max(section.scrollWidth, section.offsetWidth));
        const left = `${Math.max(0, end)}px`;

        if (spacer.style.left !== left) spacer.style.left = left;
    }

    removeReadingView(container) {
        const state = this.readingViews.get(container);
        if (!state) return;
        state.observer.disconnect();
        this.resizeObserver.unobserve(container);
        this.resizeObserver.unobserve(state.section);
        state.spacer.remove();
        this.readingViews.delete(container);
        this.stopScroll(container);
    }

    handleKeyDown(event) {
        const readingView = this.getActiveReadingView();
        if (!readingView || event.defaultPrevented || event.isComposing ||
            event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;

        const focused = document.activeElement;
        if (focused?.isContentEditable || focused?.closest?.(
            "input, textarea, select, button, [role='textbox'], .modal-container, .suggestion-container, .menu"
        )) return;

        // Use the actual column width when the viewport distributes the
        // available space over multiple columns.
        const section = readingView.querySelector(".markdown-preview-section");
        const style = section ? getComputedStyle(section) : null;
        const width = Number.parseFloat(style?.columnWidth) || this.settings.columnWidth;
        const gap = Number.parseFloat(style?.columnGap) || 55;
        const available = section?.clientWidth || width;
        const count = Math.max(1, Math.floor((available + gap) / (width + gap)));
        const columnStep = (available + gap) / count;
        const arrowStep = 160;

        let delta = 0;
        if (event.key === "PageDown") delta = columnStep;
        else if (event.key === "PageUp") delta = -columnStep;
        else if (event.key === "ArrowDown" || event.key === "ArrowRight") delta = arrowStep;
        else if (event.key === "ArrowUp" || event.key === "ArrowLeft") delta = -arrowStep;

        if (delta && readingView.scrollWidth > readingView.clientWidth) {
            event.preventDefault();
            event.stopPropagation();
            this.smoothScrollBy(readingView, delta);
        }
    }

    handleWheel(event) {
        const container = event.target.closest?.(".markdown-preview-view");
        if (!container || !this.readingViews.has(container)) return;
        if (event.defaultPrevented || event.ctrlKey || event.metaKey) return;

        if (!this.settings.redirectWheel || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) {
            this.stopScroll(container);
            return;
        }

        if (container.scrollWidth <= container.clientWidth) return;

        let delta = event.deltaY;
        if (event.deltaMode === 1) delta *= 16; // lines
        if (event.deltaMode === 2) delta *= container.clientWidth; // pages

        event.preventDefault();
        this.smoothScrollBy(container, delta * 1.2);
    }

    // Keep a separate animation for each pane; never scroll a stale pane.
    smoothScrollBy(container, delta) {
        let state = this.scrollAnimations.get(container);
        if (!state) {
            state = { target: container.scrollLeft, frame: null };
            this.scrollAnimations.set(container, state);
        }

        const clamp = value => Math.max(0, Math.min(container.scrollWidth - container.clientWidth, value));
        state.target = clamp(state.target + delta);
        if (state.frame != null) return;

        const animate = () => {
            if (!this.running || !container.isConnected || !container.clientWidth) {
                this.stopScroll(container);
                return;
            }

            state.target = clamp(state.target);
            const diff = state.target - container.scrollLeft;
            if (Math.abs(diff) < 3) {
                container.scrollLeft = state.target;
                this.scrollAnimations.delete(container);
                return;
            }

            // Avoid getting stuck when Chromium rounds fractional scroll offsets.
            container.scrollLeft += Math.sign(diff) * Math.max(1, Math.abs(diff) * 0.22);
            state.frame = requestAnimationFrame(animate);
        };

        state.frame = requestAnimationFrame(animate);
    }

    stopScroll(container) {
        const state = this.scrollAnimations.get(container);
        if (!state) return;
        if (state.frame != null) cancelAnimationFrame(state.frame);
        this.scrollAnimations.delete(container);
    }
};

class ProfessionalReadingModeSettingTab extends PluginSettingTab {
    constructor(app, plugin) {
        super(app, plugin);
        this.plugin = plugin;
    }

    display() {
        const { containerEl } = this;
        containerEl.empty();

        const isWarmTintEnabled = this.plugin.settings.enableWarmTint;

        new Setting(containerEl)
            .setName("Warm paper tint")
            .setDesc("Subtly blends a warm paper tone into your active theme's background during Reading View.")
            .addToggle(toggle => toggle
                .setValue(isWarmTintEnabled)
                .onChange(async (value) => {
                    this.plugin.settings.enableWarmTint = value;
                    await this.plugin.saveSettings();
                    this.display();
                }));

        const headerTintSetting = new Setting(containerEl)
            .setName("Tint active tab & header")
            .setDesc("Extends the warm paper tint seamlessly to the active tab and view header.")
            .addToggle(toggle => toggle
                .setValue(isWarmTintEnabled && this.plugin.settings.tintHeader)
                .setDisabled(!isWarmTintEnabled)
                .onChange(async (value) => {
                    this.plugin.settings.tintHeader = value;
                    await this.plugin.saveSettings();
                }));

        if (!isWarmTintEnabled) {
            headerTintSetting.settingEl.style.opacity = "0.5";
            headerTintSetting.settingEl.style.pointerEvents = "none";
        }

        new Setting(containerEl)
            .setName("Column width")
            .setDesc("Minimum width of each reading column in pixels.")
            .addSlider(slider => slider
                .setLimits(280, 560, 10)
                .setValue(this.plugin.settings.columnWidth)
                .setDynamicTooltip()
                .onChange(async (value) => {
                    this.plugin.settings.columnWidth = value;
                    await this.plugin.saveSettings();
                }));

        new Setting(containerEl)
            .setName("Redirect vertical mouse wheel")
            .setDesc("Scroll horizontally across columns using a standard vertical mouse wheel.")
            .addToggle(toggle => toggle
                .setValue(this.plugin.settings.redirectWheel)
                .onChange(async (value) => {
                    this.plugin.settings.redirectWheel = value;
                    await this.plugin.saveSettings();
                }));
    }
}
