export type Release = { tag: string };

const endpoint =
  "https://api.github.com/repos/Merrcurys/Treeborn/releases/latest";

export function newer(tag: string, installed: string) {
  const match = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(tag);
  if (!match) throw Error("Не удалось распознать версию выпуска.");
  const parts = installed.split(/[+-]/)[0].split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    const n = Number(match[i + 1]);
    if (n !== parts[i]) return n > parts[i];
  }
  return installed.split("+")[0].includes("-");
}

export async function latest(
  installed: string,
  signal: AbortSignal,
): Promise<Release | null> {
  const response = await fetch(endpoint, {
    credentials: "omit",
    referrerPolicy: "no-referrer",
    cache: "no-store",
    signal,
  });
  if (response.status === 404)
    throw Error("Публичных выпусков Treeborn пока нет.");
  if ([403, 429].includes(response.status))
    throw Error("GitHub ограничил запросы. Проверьте обновления позже.");
  if (!response.ok)
    throw Error("GitHub временно недоступен. Попробуйте позже.");
  const data = await response.json();
  if (data.draft || data.prerelease || typeof data.tag_name !== "string")
    throw Error("Не удалось проверить стабильную версию.");
  if (!newer(data.tag_name, installed)) return null;
  if (
    !data.assets?.some((item: { name?: string }) => item.name === "latest.json")
  )
    throw Error("Для этого выпуска ещё нет пакета автообновления.");
  return { tag: data.tag_name };
}
