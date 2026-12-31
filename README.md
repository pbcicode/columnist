# Obsidian Columnist

**Professional Reading Mode for Obsidian**

Read your notes like a book. Columnist transforms Obsidian's Reading view into a continuous, horizontally scrolling, multi-column layout designed for comfortable reading of long documents.

Instead of scrolling down a single column, you read across successive columns that automatically adapt to the available space. This makes better use of wide displays while keeping line lengths comfortable.

Columnist works with your existing Markdown notes. No custom syntax, frontmatter, or changes to your documents are required.

## Features

- **Multi-column reading:** Text flows from the bottom of one column to the top of the next, with additional columns extending to the right.
- **Smooth horizontal navigation:** Move through a document with your keyboard, mouse wheel, or horizontal scrolling.
- **Adjustable column width:** Choose the target column width to suit your screen and reading preferences.
- **Warm paper tint:** Optionally give your reading area a subtle paper-like background in both light and dark mode.
- **Theme-aware appearance:** Uses Obsidian's theme colors, with an option to extend the paper tint to the active tab and view header.
- **Tab focus indicator:** The selected Markdown tab's title dims when focus moves to another pane or sidebar, making it easier to tell when reading and editing shortcuts apply.

## Getting started

Once Columnist is installed and enabled, simply open a Markdown note and switch to **Reading view**. There is no separate document format or special command to learn. Editing modes retain their normal layout.

### Navigation

| Input | Action |
| --- | --- |
| Right arrow or Down arrow | Scroll right |
| Left arrow or Up arrow | Scroll left |
| Page Down | Advance by one column |
| Page Up | Go back by one column |
| Vertical mouse wheel | Scroll horizontally, when redirection is enabled |
| Horizontal scrolling | Navigate naturally across the columns |

### Settings

Open **Settings > Columnist** to customize your reading experience.

| Setting | Description |
| --- | --- |
| Warm paper tint | Adds a subtle warm tint to the reading background. |
| Tint active tab & header | Extends the paper tint to the active tab and view header. Requires Warm paper tint. |
| Column width | Adjusts the target width of the reading columns from 280 to 560 pixels. The default is 380 pixels. |
| Redirect vertical mouse wheel | Allows a standard mouse wheel to navigate horizontally through the document. |

## Installation

### From the Obsidian Community directory

Find [Columnist in the Obsidian Community directory](https://community.obsidian.md/plugins/professional-reading-mode). In Obsidian, open **Settings > Community plugins > Browse** and search for **Columnist**.

### Manual installation

1. Download `main.js`, `manifest.json`, and `styles.css` from the latest GitHub release.
2. In your vault's Obsidian configuration folder (normally `.obsidian`), create a folder named `plugins/professional-reading-mode`.
3. Place the three files directly inside that folder.
4. Reload Obsidian if necessary, open **Settings > Community plugins**, and enable **Columnist**.

## Compatibility

Columnist is designed for desktop Reading view. Its layout uses Obsidian's theme variables and has been developed with the default and Minimal themes in mind. Themes or other plugins that modify the Reading view may interact with the layout differently.

Mobile devices, pop-out windows, and compatibility with older Obsidian versions have not yet been fully verified.

### Technical notes

Columnist uses native CSS multi-column layout to provide a continuous, horizontally scrolling reading experience. Although automated compatibility checks may flag partial browser support for the broader CSS multi-column specification, the functionality used by Columnist has been tested successfully in Obsidian.

Some CSS declarations intentionally use `!important` to override Obsidian's default layout and maintain consistent behavior across different themes. Unnecessary overrides are avoided where possible.

Columnist has been tested with the Default and Minimal themes.

## Privacy and design

Columnist runs locally. It does not require an account, access the internet, collect telemetry, or modify your Markdown files. Your personal preferences are stored locally using Obsidian's plugin settings mechanism.

The plugin is written in plain JavaScript and CSS, without runtime dependencies, bundling or compilation. The release packaging process validates and copies the original files unchanged.

## Development and releases

The root files `main.js`, `styles.css`, and `manifest.json` remain the source of truth. The packaging command `node --check main.js && node scripts/build.cjs` checks the JavaScript syntax and copies these three files unchanged into `dist/`. It uses only Node.js built-in modules on the build machine; no package manager or external dependencies are required.

To prepare a new release:

1. Update `version` in `manifest.json` and commit the changes to `main`.
2. Open **Actions > Release Columnist > Run workflow** and select `main`.
3. The workflow packages and attests the three files and creates a draft GitHub release for that exact commit. The tag and release title are derived from the manifest version.
4. Review the draft, its assets and release notes, then publish it. Obsidian detects the published release automatically.

For a packaging test without creating a release, select **Validate and copy files only**. Existing release versions and tags are never overwritten.

## Feedback and contributions

Feedback, bug reports, and contributions are welcome. Please use GitHub Issues to report problems or suggest improvements. When reporting a layout issue, include your Obsidian version, operating system, active theme, and a screenshot if possible.

## License

Columnist is open-source software released under the [MIT License](LICENSE).
