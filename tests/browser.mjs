import { chromium } from "playwright-core";

export function launchBrowser() {
  // В CI используем версию Chromium из lock-файла, локально — установленный Edge.
  return chromium.launch(
    process.env.TREEBORN_CHROMIUM ? {} : { channel: "msedge" },
  );
}
