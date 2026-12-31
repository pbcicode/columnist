const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const dist = path.join(root, "dist");
const files = ["main.js", "manifest.json", "styles.css"];
const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"));

if (manifest.id !== "professional-reading-mode") {
    throw new Error("The published plugin ID must not change.");
}

if (typeof manifest.version !== "string" ||
    !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(manifest.version)) {
    throw new Error("manifest.json must contain a version in x.y.z format.");
}

// Validate every input before copying. The plugin needs no compilation or bundling.
for (const file of files) {
    const stat = fs.statSync(path.join(root, file));
    if (!stat.isFile() || stat.size === 0) {
        throw new Error(`${file} must be a non-empty file.`);
    }
}

fs.mkdirSync(dist, { recursive: true });
for (const file of files) {
    fs.copyFileSync(path.join(root, file), path.join(dist, file));
}

console.log(`Prepared Columnist ${manifest.version}: ${files.join(", ")}`);
