<script lang="ts">
  import Suggestions from "./Suggestions.svelte";
  import { IdCard, HeartPulse } from "@lucide/svelte";
  import { sexText, type Person } from "./tree";
  import type { NameField } from "./names";
  import type { Profile } from "./facts";
  import { first, node } from "./gedcom";
  let {
    draft = $bindable(),
    form = $bindable(),
    onManual,
    onSex,
  }: {
    draft: Person;
    form: Profile;
    onManual: (field: NameField) => void;
    onSex: (code: string) => void;
  } = $props();
  const faiths = [
    "Православие",
    "Римско-католическая",
    "Греко-католическая",
    "Протестантская",
    "Лютеранская",
    "Реформатская / кальвинистская",
    "Иудаизм",
    "Унитарианская",
    "Баптистская",
    "Методистская",
    "Адвентистская",
    "Пятидесятническая",
    "Ислам",
    "Буддизм",
    "Индуизм",
    "Без религии",
  ];
</script>

<div class="block">
  <h3><IdCard />Основные данные</h3>
  <div class="pair">
    <label>Имя<input autocomplete="off" bind:value={draft.name} /></label>
    <label>
      Фамилия<input oninput={() => onManual("last")} bind:value={draft.last} />
    </label>
    <label>
      Отчество<input
        oninput={() => onManual("patronymic")}
        bind:value={draft.patronymic}
      />
    </label>
    <label>Обиходное имя<input bind:value={form.nick} /></label>
  </div>
  <fieldset>
    <legend>Пол</legend>
    <div class="switch">
      {#each ["M", "F", "U"] as code}
        <button
          type="button"
          aria-pressed={(["M", "F"].includes(draft.sex) ? draft.sex : "U") ===
            code}
          onclick={() => onSex(code)}
        >
          {sexText(code)}
        </button>
      {/each}
    </div>
  </fieldset>
  <div class="pair">
    <Suggestions
      label="Вероисповедание"
      options={faiths}
      bind:value={form.faith}
    />
    <label>
      Девичья фамилия<input
        oninput={() => onManual("maiden")}
        bind:value={draft.maiden}
      />
    </label>
  </div>
  <div class="flags">
    <label class="unknown">
      <input type="checkbox" bind:checked={form.outside} />Внебрачный ребёнок
    </label>
    <label class="unknown">
      <input type="checkbox" bind:checked={form.private} />Конфиденциальная
      персона
    </label>
  </div>
  {#if form.private}<small>
      На PNG и JPEG карточка будет скрыта. В приложении, GEDCOM, базе и ZIP
      сведения сохраняются.
    </small>{/if}
</div>
<div class="block">
  <h3><HeartPulse />События жизни</h3>
  <div class="pair">
    <label>
      Дата рождения<input
        placeholder="ДД.ММ.ГГГГ или год"
        bind:value={draft.born}
      />
    </label>
    <label>Место рождения<input bind:value={draft.place} /></label>
    <label>
      Дата смерти<input
        placeholder="ДД.ММ.ГГГГ или год"
        disabled={draft.died === "Y"}
        value={draft.died === "Y" ? "" : draft.died}
        oninput={(e) => (draft.died = e.currentTarget.value)}
      />
    </label>
    <label>Место смерти<input bind:value={draft.deathPlace} /></label>
  </div>
  {#if !draft.died || draft.died === "Y"}<label class="unknown">
      <input
        type="checkbox"
        checked={draft.died === "Y"}
        onchange={(e) => (draft.died = e.currentTarget.checked ? "Y" : "")}
      />Человек умер, дата неизвестна
    </label>{/if}
  <label>
    Профессия<input
      bind:value={draft.job}
      oninput={(e) => {
        const occ = first(form.rec, "OCCU");
        if (occ) occ.value = e.currentTarget.value;
        else if (e.currentTarget.value)
          form.rec.children.push(node("OCCU", e.currentTarget.value));
      }}
    />
  </label>
</div>

<style>
  fieldset {
    margin: 0;
    padding: 0;
    border: 0;
    min-width: 0;
  }
  legend {
    padding: 0 0 5px;
    font-size: 13px;
    font-weight: 600;
  }
  .switch {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    border-radius: 12px;
    border: 1px solid var(--stroke);
    padding: 4px;
    gap: 3px;
  }
  .switch button {
    padding: 8px 0;
    font-size: clamp(11px, 3vw, 14px);
  }
  .switch button[aria-pressed="true"] {
    background: var(--tint);
    color: var(--accent);
    font-weight: 800;
  }
  .flags {
    display: flex;
    flex-wrap: wrap;
    gap: 12px 24px;
  }
  .unknown {
    cursor: pointer;
  }
  .unknown input {
    accent-color: var(--green);
    margin: 0;
    width: 17px;
    height: 17px;
  }
</style>
