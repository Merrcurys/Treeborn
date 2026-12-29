<script lang="ts">
  import { type Tree, type Person, type RecordNode as N } from "./tree";
  import { fileFormat, first, node, patch } from "./gedcom";
  import { value, drop, ensure, createRecord, type Profile } from "./facts";
  import Relationships from "./Relationships.svelte";
  import SourceFields from "./SourceFields.svelte";
  let {
    form,
    record,
    tree,
    draft,
    editing = true,
  }: {
    form: Profile;
    record: N;
    tree: Tree;
    draft: Person;
    editing?: boolean;
  } = $props();
  const fields = [
    ["AGE", "Возраст"],
    ["CAUS", "Причина"],
    ["AGNC", "Организация"],
    ["ADDR", "Адрес"],
    ["RELI", "Вероисповедание"],
  ];
  const family = $derived(
    form.family.some((f) => f.rec.children.includes(record)),
  );
  const hasDate = $derived(
    record.tag === "BIRT"
      ? draft.born
      : record.tag === "DEAT"
        ? draft.died && draft.died !== "Y"
        : value(record, "DATE"),
  );
  let expanded = $state(false);
  let file = $state("");
  function attach() {
    const item = draft.files.find((f) => f.id === file);
    if (!item) return;
    let media = form.library.find(
      (n) => n.tag === "OBJE" && value(n, "_FILEID") === file,
    );
    if (!media) {
      const id = createRecord(form, "OBJE");
      media = form.library.find((n) => n.id === id)!;
      media.children.push(
        node("_FILEID", file),
        node("FILE", item.file.name, [
          node(
            "FORM",
            fileFormat(item.file.type || "application/octet-stream"),
          ),
        ]),
      );
    }
    if (!record.children.some((c) => c.tag === "OBJE" && c.value === media.id))
      record.children.push(node("OBJE", media.id));
    file = "";
  }
</script>

<details class="fold" bind:open={expanded}>
  <summary>Подробности события · участники, источники и файлы</summary>
  {#if expanded}<div class="stacked">
      <div class="pair">
        {#if editing}
          <label>
            Время<input
              disabled={!hasDate && !value(first(record, "DATE"), "TIME")}
              placeholder={hasDate ? "14:30" : "Сначала укажите дату"}
              value={value(first(record, "DATE"), "TIME")}
              oninput={(e) =>
                patch(ensure(record, "DATE"), "TIME", e.currentTarget.value)}
            />
          </label>
        {:else if value(first(record, "DATE"), "TIME")}<div>
            Время · {value(first(record, "DATE"), "TIME")}
          </div>{/if}
        {#each fields as [tag, title]}
          {#if tag === "AGE" && family}
            {#each ["HUSB", "WIFE"] as who}
              {#if editing}<label>
                  {who === "HUSB" ? "Возраст мужа" : "Возраст жены"}<input
                    value={value(first(record, who), "AGE")}
                    oninput={(e) =>
                      patch(ensure(record, who), "AGE", e.currentTarget.value)}
                  />
                </label>
              {:else if value(first(record, who), "AGE")}<div>
                  {who === "HUSB" ? "Возраст мужа" : "Возраст жены"} · {value(
                    first(record, who),
                    "AGE",
                  )}
                </div>{/if}
            {/each}
          {:else if editing}
            <label>
              {tag === "CAUS" && record.tag === "DEAT"
                ? "Причина смерти"
                : title}<input
                value={value(record, tag)}
                oninput={(e) => patch(record, tag, e.currentTarget.value)}
              />
            </label>
          {:else if value(record, tag)}<div>
              <small>{title}</small>{value(record, tag)}
            </div>{/if}
        {/each}
      </div>
      <b>Участники</b>
      <Relationships {form} {tree} {draft} {record} {editing} />
      <b>Источники</b>
      <SourceFields {form} {record} {editing} />
      <b>Фотографии и документы</b>
      {#each record.children.filter((c) => c.tag === "OBJE") as link (link)}
        {const media = $derived(
          form.library.find((n) => n.id === link.value) ?? link,
        )}
        <div class="row wrap">
          {draft.files.find((f) => f.id === value(media, "_FILEID"))?.file
            .name ||
            value(media, "FILE") ||
            link.value}
          {#if editing}<button
              type="button"
              class="remove"
              onclick={() => drop(record, link)}
            >
              Отвязать
            </button>{/if}
        </div>
      {/each}
      {#if editing}
        {#if draft.files.length}
          <div class="inline-fields">
            <label>
              Файл карточки<select aria-label="Файл карточки" bind:value={file}>
                <option value="">
                  Выберите файл
                </option>{#each draft.files as f}<option value={f.id}>
                    {f.file.name}
                  </option>{/each}
              </select>
            </label>
            <button
              class="border"
              type="button"
              disabled={!file}
              onclick={attach}
            >
              Привязать файл
            </button>
          </div>
        {:else}<small>Сначала добавьте вложение во вкладке «Файлы».</small>{/if}
      {/if}
    </div>
  {/if}
</details>
