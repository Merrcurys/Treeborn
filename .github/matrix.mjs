const targets = [
  ["Windows-x64", "windows-2025", "x86_64-pc-windows-msvc", "nsis"],
  ["Windows-arm64", "windows-11-arm", "aarch64-pc-windows-msvc", "nsis"],
  ["Linux-x64", "ubuntu-24.04", "x86_64-unknown-linux-gnu", "deb,appimage"],
  [
    "Linux-arm64",
    "ubuntu-24.04-arm",
    "aarch64-unknown-linux-gnu",
    "deb,appimage",
  ],
  ["macOS-universal", "macos-15", "universal-apple-darwin", "app,dmg"],
];
const selection = process.argv[2] || "all";
const include = targets
  .filter(([name]) => selection === "all" || selection === name)
  .map(([name, os, target, bundles]) => ({ name, os, target, bundles }));
if (!include.length && !["Web", "Docker"].includes(selection))
  throw Error("Неизвестная платформа");
console.log("matrix=" + JSON.stringify({ include }));
console.log("native=" + Boolean(include.length));
