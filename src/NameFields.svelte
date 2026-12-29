<script lang="ts">
  import { untrack } from "svelte";
  import { type Profile, value, drop, ensure } from "./facts";
  import { node, patch } from "./gedcom";
  import { Plus } from "@lucide/svelte";
  let { form, editing }: { form: Profile; editing: boolean } = $props();
  let expanded = $state(untrack(() => !editing));
  const names = $derived(form.rec.children.filter((n) => n.tag === "NAME"));
  const pieces = [
    ["NPFX", "Префикс имени"],
    ["SPFX", "Приставка фамилии"],
    ["NSFX", "Суффикс имени"],
  ];
  const kinds: Record<string, string> = {
    BIRTH: "При рождении",
    MARRIED: "В браке",
    ADOPTIVE: "После усыновления",
    AKA: "Также известен как",
    IMMIGRANT: "После переезда",
    OTHER: "Другое",
  };
  const extra = $derived(names.slice(1));
</script>

{#if editing || extra.length || pieces.some(([key]) => value(names[0], key))}
  <details class="fold" bind:open={expanded}>
    <summary>
      Другие имена и части имени{#if extra.length}
        · {extra.length}{/if}
    </summary>
    <div class="stacked">
      <div class="pair">
        {#each pieces as [tag, title]}
          {#if editing}<label>
              {title}<input
                value={value(names[0], tag)}
                oninput={(e) =>
                  patch(ensure(form.rec, "NAME"), tag, e.currentTarget.value)}
              />
            </label>
          {:else if value(names[0], tag)}<div>
              <small>{title}</small>{value(names[0], tag)}
            </div>{/if}
        {/each}
      </div>
      {#each extra as n (n)}
        {#if editing}
          <div class="pair">
            <label>
              Вариант имени<input
                value={n.value}
                oninput={(e) => {
                  n.value = e.currentTarget.value;
                  const [given, family] = n.value.split("/");
                  if (value(n, "GIVN")) patch(n, "GIVN", given.trim());
                  if (value(n, "SURN") && family !== undefined)
                    patch(n, "SURN", family.trim());
                }}
                placeholder="Имя /Фамилия/"
              />
            </label>
            <label>
              Вид имени<select
                value={value(n, "TYPE")}
                onchange={(e) => patch(n, "TYPE", e.currentTarget.value)}
              >
                <option value="">
                  Не указан
                </option>{#each Object.entries(kinds) as [key, title]}<option
                    value={key}
                  >
                    {title}
                  </option>{/each}
              </select>
            </label>
            <label>
              Когда использовалось<input
                value={value(n, "_PERIOD")}
                oninput={(e) => patch(n, "_PERIOD", e.currentTarget.value)}
              />
            </label>
            <button
              type="button"
              class="remove"
              onclick={() => drop(form.rec, n)}
            >
              Удалить вариант
            </button>
          </div>
        {:else}<div>
            <small>
              {kinds[value(n, "TYPE")] || value(n, "TYPE")}
              {value(n, "_PERIOD")}
            </small>{n.value.replaceAll("/", "")}
          </div>{/if}
      {/each}
      {#if editing}<button
          type="button"
          class="border"
          onclick={() => {
            ensure(form.rec, "NAME");
            form.rec.children.push(node("NAME", "", [node("TYPE", "AKA")]));
            expanded = true;
          }}
        >
          <Plus />Добавить имя
        </button>{/if}
    </div>
  </details>
{/if}
