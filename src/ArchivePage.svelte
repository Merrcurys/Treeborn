<script lang="ts">
  import { Images, Files, Download, FileText, Search } from "@lucide/svelte";
  import { type Person, full, photo } from "./tree";
  let {
    mode,
    media,
    open,
    view,
    url,
    save,
  }: {
    mode: string;
    media: { p?: Person; file: File }[];
    open: (p: Person) => void;
    view: (f: File) => void;
    url: (f: File) => string;
    save: (f: File) => void;
  } = $props();
  let query = $state("");
  let pictures = $derived(mode === "Фотографии");
  let items = $derived(
    media.filter(
      (m) =>
        photo(m.file) === pictures &&
        [m.file.name, m.p ? full(m.p) : ""]
          .join(" ")
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
    ),
  );
</script>

<main class="workspace">
  <div class="row wrap">
    <h2>
      {#if pictures}<Images />{:else}<Files />{/if}{mode} · {items.length}
    </h2>
    <label>
      <Search /><input
        placeholder="Найти по имени или файлу"
        bind:value={query}
      />
    </label>
  </div>
  <div class={["collection", { pictures }]}>
    {#each items as item}
      <div class="surface">
        {#if pictures}<button class="picture" onclick={() => view(item.file)}>
            <img loading="lazy" src={url(item.file)} alt={item.file.name} />
          </button>{/if}
        <div class="row">
          {#if !pictures}<FileText />{/if}
          <div class="info">
            <strong>{item.file.name}</strong><small>
              {(item.file.size / 1024).toLocaleString("ru", {
                maximumFractionDigits: 1,
              })} КБ
            </small>
            {#if item.p}<button onclick={() => item.p && open(item.p)}>
                {full(item.p)}
              </button>{:else}<small>Вложение GEDCOM</small>{/if}
          </div>
          <button title="Скачать файл" onclick={() => save(item.file)}>
            <Download />
          </button>
        </div>
      </div>
    {:else}<p>
        Файлы не найдены. Прикрепить фотографии и документы можно в карточке
        человека.
      </p>{/each}
  </div>
</main>

<style>
  label {
    display: flex;
    align-items: center;
    gap: 12px;
    width: min(360px, 100%);
  }
  .collection {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(345px, 100%), 1fr));
    gap: 18px;
    margin-top: 24px;
  }
  .pictures {
    grid-template-columns: repeat(auto-fill, minmax(min(232px, 100%), 1fr));
  }
  .surface {
    padding: 14px;
  }
  .picture {
    width: 100%;
    padding: 0;
    overflow: hidden;
    margin-bottom: 12px;
    background: var(--page);
  }
  img {
    width: 100%;
    aspect-ratio: 4/3;
    object-fit: contain;
  }
  .info {
    flex: 1;
    min-width: 0;
  }
  .info button {
    color: var(--accent);
    padding: 4px 0;
    text-align: left;
  }
</style>
