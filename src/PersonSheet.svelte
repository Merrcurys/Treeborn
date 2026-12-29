<script lang="ts">
  import { admin, writable } from "./server";
  import { type Snippet, tick, onMount } from "svelte";
  import {
    UserRound,
    UsersRound,
    NotebookPen,
    Files,
    BookOpen,
    CalendarDays,
    History,
    Baby,
    Heart,
    GraduationCap,
    BriefcaseBusiness,
    MapPin,
    Cross,
    IdCard,
    Plus,
    Pencil,
    Focus,
    Trash2,
    X,
    Check,
    Paperclip,
    Crop as CropIcon,
    UserRoundPlus,
    Download,
    ChevronRight,
    Network,
  } from "@lucide/svelte";
  import {
    full,
    photo,
    sexText,
    attachment,
    avatarFile,
    centered,
    type Attachment,
    type Person,
    type Tree,
  } from "./tree";
  import { parentsOf } from "./relatives";
  import { isAdopted, adoptiveRole } from "./kinship";
  import { nameSuggestions, type NameField } from "./names";
  import AvatarCrop from "./AvatarCrop.svelte";
  import MediaDialog from "./MediaDialog.svelte";
  import { type FileEdit, type MediaEntry } from "./media";
  import { life, maidenLine } from "./view";
  import {
    closeFamily,
    timeline,
    references,
    value,
    type Profile,
  } from "./facts";
  import { details, locations, pointer } from "./gedcom";
  import { bounds, localDate, lifeDates, visibleDate } from "./dates";
  import PersonalFields from "./PersonalFields.svelte";
  import NameFields from "./NameFields.svelte";
  import SourceFields from "./SourceFields.svelte";
  import Relationships from "./Relationships.svelte";
  import SharedNotes from "./SharedNotes.svelte";
  import NoteTools from "./NoteTools.svelte";
  import ProfileFields from "./ProfileFields.svelte";

  let {
    tree,
    current,
    draft = $bindable(),
    form = $bindable(),
    relation = $bindable(),
    partner = $bindable(),
    editing,
    creating,
    roleLabel,
    personTitle,
    isRoot,
    open,
    edit,
    invite,
    addRelative,
    close,
    media,
    avatar,
    url,
    save,
    focus,
    anchor,
    remove,
    viewFile,
  }: {
    tree: Tree;
    current?: Person;
    draft: Person;
    form: Profile;
    relation: string;
    partner: string;
    editing: boolean;
    creating: boolean;
    roleLabel: string;
    personTitle: (p: Person) => string;
    isRoot: boolean;
    open: (p: Person) => void;
    edit: (p?: Person) => void;
    invite: () => void;
    addRelative: (group?: string) => void;
    close: () => void;
    media: Map<string, MediaEntry>;
    avatar: Snippet<[Person]>;
    url: (f: File) => string;
    save: (edits: FileEdit[]) => void;
    focus: () => void;
    anchor: () => void;
    remove: () => void;
    viewFile: (f: import("./tree").Attachment) => void;
  } = $props();

  const tabs = [
    ["Обзор", UserRound],
    ["События", CalendarDays],
    ["Факты", IdCard],
    ["Хронология", History],
    ["Семья", UsersRound],
    ["Заметки", NotebookPen],
    ["Источники", BookOpen],
    ["Файлы", Files],
  ] as const;
  let tab = $state<string>("Обзор");
  let body: HTMLDivElement;
  let family = $derived(closeFamily(tree, current?.id || ""));
  let parents = $derived(current ? parentsOf(tree, current, false) : []);
  let adoptive = $derived(current ? parentsOf(tree, current, true) : []);
  let chosenParents = $derived(
    relation === "Приёмный родитель" ? adoptive : parents,
  );
  let childLink = $derived(
    relation === "Ребёнок" || relation === "Приёмный ребёнок",
  );
  let parentLink = $derived(
    relation === "Родитель" || relation === "Приёмный родитель",
  );
  const selectedRole = $derived.by(() => {
    if (!creating || !relation) return "";
    if (relation === "Приёмный родитель" || relation === "Приёмный ребёнок")
      return adoptiveRole(draft, parentLink);
    if (!["M", "F"].includes(draft.sex)) return relation;
    const female = draft.sex === "F";
    if (childLink) return female ? "Дочь" : "Сын";
    if (parentLink) return female ? "Мать" : "Отец";
    if (relation === "Брат или сестра") return female ? "Сестра" : "Брат";
    return female ? "Жена или партнёрша" : "Муж или партнёр";
  });
  function adoption(p: Person) {
    if (!current) return;
    if (adoptive.includes(p)) return adoptiveRole(p, true);
    if (
      tree.families.some(
        (f) =>
          f.parents.includes(current!.id) &&
          f.children.includes(p.id) &&
          isAdopted(p, f),
      )
    )
      return adoptiveRole(p, false);
  }
  // Карточка пересоздаётся при смене draft.id. Ручной ввод, в том числе
  // очистка поля, имеет приоритет до закрытия карточки.
  const manual = new Set<NameField>();
  let sexChosen = false;
  let autofill = $state(true);
  function suggest() {
    if (!creating || !current) return;
    const other =
      relation === "Брат или сестра"
        ? parents.find((p) => p.sex === "M")
        : tree.people.find((p) => p.id === partner);
    const values = nameSuggestions(relation, draft.sex, current, other);
    for (const key of Object.keys(values) as NameField[]) {
      if (!manual.has(key)) draft[key] = autofill ? values[key] : "";
    }
  }
  function chooseRelation(value: string) {
    relation = value;
    const spouses = family[2].people;
    partner = childLink && spouses.length === 1 ? spouses[0].id : "";
    if (!sexChosen) {
      const known =
        parentLink && chosenParents.length === 1 ? chosenParents[0].sex : "";
      draft.sex = known === "M" ? "F" : known === "F" ? "M" : "U";
    }
    suggest();
  }
  function choosePartner(id: string) {
    partner = id;
    suggest();
  }
  function chooseSex(code: string) {
    sexChosen = true;
    draft.sex = code;
    suggest();
  }
  onMount(() => {
    if (creating && current) {
      sexChosen = draft.sex === "F" || draft.sex === "M";
      chooseRelation(relation);
    }
  });
  let dates = $derived(lifeDates(draft.born, draft.died));
  const events = $derived.by(() => {
    if (!editing) return current ? timeline(current, tree) : [];
    const families = form.family.map(({ i, rec }) => ({
      ...tree.families[i],
      record: rec,
      sites: locations(rec, true),
    }));
    return timeline(
      { ...draft, record: form.rec, sites: locations(form.rec, false) },
      { ...tree, families },
    );
  });
  const icons = {
    BIRT: Baby,
    DEAT: Cross,
    BURI: Cross,
    MARR: Heart,
    OCCU: BriefcaseBusiness,
    EDUC: GraduationCap,
    GRAD: GraduationCap,
    RESI: MapPin,
    EMIG: MapPin,
    IMMI: MapPin,
  } as Record<string, typeof Baby>;
  const birth = $derived(bounds(draft.born));
  const plural = new Intl.PluralRules("ru");
  function ageAt(date: string) {
    const end = bounds(date);
    if (!birth || birth.lo !== birth.hi || !end || end.lo !== end.hi) return "";
    const years = Math.floor((end.lo - birth.lo) / 10000);
    if (years < 1) return "";
    const unit = plural.select(years);
    return (
      years + " " + (unit === "one" ? "год" : unit === "few" ? "года" : "лет")
    );
  }

  let notes = $derived(
    references(tree, form, "NOTE").filter(
      (l) => !editing || l.context !== "Карточка",
    ),
  );

  function placeOutsidePreview(tag: string, place?: string) {
    return place &&
      events
        .slice(0, 4)
        .some((event) => event.tag === tag && event.text === place)
      ? ""
      : place;
  }
  let facts = $derived(
    [
      ["Обиходное имя", form.nick],
      ["Вероисповедание", form.faith],
      ["Профессия", draft.job],
      ["Место рождения", placeOutsidePreview("BIRT", draft.place)],
      ["Место смерти", placeOutsidePreview("DEAT", draft.deathPlace)],
    ].filter(([_, v]) => v),
  );

  let cropping = $state<Attachment>();
  let firstCrop = $state(false);
  let properties = $state<FileEdit>();
  let sharing = $state<Record<string, string[]>>({});
  function owners(item: Attachment) {
    return (
      sharing[item.id] ?? [
        draft.id,
        ...(media.get(item.id)?.people ?? [])
          .filter((p) => p.id !== draft.id)
          .map((p) => p.id),
      ]
    );
  }
  function attach(list: FileList | null) {
    const added = Array.from(list ?? [], attachment);
    draft.files = [...draft.files, ...added];
    const picture = added.find((a) => photo(a.file));
    if (picture && !avatarFile(draft)) {
      firstCrop = true;
      cropping = picture;
    }
  }
  function detach(id: string) {
    draft.files = draft.files.filter((a) => a.id !== id);
    if (draft.portrait?.id === id) delete draft.portrait;
  }
  function updateFile({ item, ids }: FileEdit) {
    sharing[item.id] = ids;
    draft.files = draft.files.map((a) => (a.id === item.id ? item : a));
    properties = undefined;
  }

  async function select(label: string) {
    tab = label;
    await tick();
    body?.scrollTo(0, 0);
  }
  function changeMode() {
    sharing = {};
    if (editing) {
      if (current && !creating) open(current);
      else close();
    } else edit(current);
    body.scrollTop = 0;
  }
</script>

{#snippet linkFields()}
  {#if current}
    <div class="block relationship">
      <h3><UsersRound />Родство</h3>
      <div class="links">
        <label>
          Связь с персоной «{personTitle(current)}»
          <select
            value={relation}
            onchange={(e) => chooseRelation(e.currentTarget.value)}
          >
            <option value="">Без связи</option>
            {#if parents.length < 2}<option>Родитель</option>{/if}
            <option>Брат или сестра</option>
            <option>Ребёнок</option><option>Супруги</option>
            {#if adoptive.length < 2}<option>Приёмный родитель</option>{/if}
            <option>Приёмный ребёнок</option>
          </select>
        </label>
        {#if childLink && family[2].people.length}
          <label>
            Второй родитель<select
              value={partner}
              onchange={(e) => choosePartner(e.currentTarget.value)}
            >
              <option value="">Неизвестно</option>
              {#each family[2].people as person}<option value={person.id}>
                  {personTitle(person)}
                </option>{/each}
            </select>
          </label>
        {:else if parentLink && chosenParents.length === 1}
          {const known = $derived(chosenParents[0])}
          <label>
            {known.sex === "M"
              ? "Супруг"
              : known.sex === "F"
                ? "Супруга"
                : "Супруг или супруга"}
            <select
              value={partner}
              onchange={(e) => choosePartner(e.currentTarget.value)}
            >
              <option value="">Не связывать как супругов</option>
              <option value={known.id}>{personTitle(known)}</option>
            </select>
          </label>
          <small class="wide">
            {partner
              ? "Родители появятся друг у друга в разделе «Супруги»."
              : "У ребёнка будут указаны оба родителя без супружеской связи."}
          </small>
        {/if}
      </div>
      {#if relation === "Брат или сестра"}
        <small>
          {parents.length
            ? "Общие родители — " + parents.map(personTitle).join(", ")
            : "Связь сохранится и без указания родителей."}
        </small>
      {/if}
      {#if relation === "Ребёнок" || relation === "Родитель" || relation === "Брат или сестра"}
        <label class="unknown">
          <input
            type="checkbox"
            checked={autofill}
            onchange={(e) => {
              autofill = e.currentTarget.checked;
              suggest();
            }}
          />
          {relation !== "Родитель"
            ? "Подставлять фамилию и отчество при выборе пола"
            : "Подставлять фамилию при выборе пола"}
        </label>
      {/if}
    </div>
  {:else}<div class="block">
      Это первый человек в дереве. Родственников можно добавить после
      сохранения.
    </div>{/if}
{/snippet}

{#snippet history(limit?: number)}
  <div class="block">
    <h3><History />Хронология <span class="count">{events.length}</span></h3>
    <ol class="timeline">
      {#each events.slice(0, limit) as event}
        {const Icon = $derived(icons[event.tag] ?? CalendarDays)}
        {const age = $derived(
          ["BIRT", "BURI", "CREM"].includes(event.tag) ? "" : ageAt(event.date),
        )}
        <li>
          <div class="when">
            {visibleDate(event.date)
              ? localDate(event.date, event.dateText)
              : ""}
            {#if age}<small>{age}</small>{/if}
          </div>
          <span
            class={[
              "marker",
              { muted: ["DEAT", "BURI", "CREM"].includes(event.tag) },
            ]}
          >
            <Icon />
          </span>
          <div class="what">
            <b>{event.title}</b>
            {#if event.text}<span>{event.text}</span>{/if}
          </div>
        </li>
      {:else}
        <li class="empty">
          Событий пока нет. {editing
            ? "Добавьте запись на вкладке «События»."
            : "Нажмите «Изменить», чтобы добавить первое событие."}
        </li>
      {/each}
    </ol>
    {#if limit && events.length > limit}<button
        type="button"
        class="more"
        onclick={() => select("Хронология")}
      >
        Все события ({events.length})<ChevronRight />
      </button>{/if}
  </div>
{/snippet}

<article
  class="sheet"
  aria-label={creating
    ? "Добавить человека"
    : editing
      ? "Редактировать"
      : "Карточка"}
>
  <div class="top">
    <div class="identity">
      {#if full(draft) || avatarFile(draft)}{@render avatar(draft)}{:else}<span
          class="avatar"
        >
          <UserRound />
        </span>{/if}
      <div class="name">
        <h2>
          {!editing && current
            ? personTitle(current)
            : full(draft) || (creating ? "Новый человек" : "Без имени")}
        </h2>
        {#if maidenLine(draft)}<i class="maiden">{maidenLine(draft)}</i>{/if}
        <div class="chips">
          {#if !creating && roleLabel}<span>{roleLabel}</span>{/if}
          {#if !editing}<span>{sexText(draft.sex)}</span>{/if}
          {#if dates}<small>{dates}</small>{/if}
          {#if selectedRole}<span>{selectedRole}</span>{:else if editing}<small>
              {creating ? "Добавление в дерево" : "Редактирование"}
            </small>{/if}
        </div>
      </div>
      {#if !editing && writable()}
        <button
          type="button"
          class="primary modify"
          aria-label="Изменить"
          onclick={changeMode}
        >
          <Pencil /><span>Изменить</span>
        </button>
      {/if}
      <button type="button" class="close" title="Закрыть" onclick={close}>
        <X />
      </button>
    </div>
    <div class="tabs" role="group" aria-label="Разделы карточки">
      {#each tabs as [label, Icon]}
        <button
          type="button"
          aria-label={label}
          aria-pressed={tab === label}
          onclick={() => select(label)}
        >
          <Icon /><span>
            {label}{#if label === "Файлы" && draft.files.length}
              · {draft.files.length}{/if}
          </span>
        </button>
      {/each}
    </div>
  </div>
  <form
    onsubmit={(e) => {
      e.preventDefault();
      if (editing && !cropping && !properties)
        save(
          draft.files
            .filter(
              (a) =>
                sharing[a.id] || media.get(a.id)?.item.document !== a.document,
            )
            .map((item) => ({ item, ids: owners(item) })),
        );
    }}
  >
    <div class="body" bind:this={body}>
      {#if tab === "Обзор"}
        {#if editing}
          {#if creating && current}{@render linkFields()}{/if}
          {#if creating && relation && !full(draft)}
            <small>
              Можно оставить ФИО пустым. В дереве появится подпись по родству.
            </small>
          {/if}
          <PersonalFields
            bind:draft
            bind:form
            onManual={(field) => manual.add(field)}
            onSex={chooseSex}
          />
        {:else}
          <div class="tools-row">
            <button class="border" type="button" onclick={focus}>
              <Focus />На дереве
            </button>
            {#if writable()}<button class="border" type="button" onclick={() => addRelative()}>
              <Plus />Родственник
            </button>{/if}
            {#if admin()}<button class="border" type="button" onclick={invite}><Plus />Создать аккаунт</button>{/if}
            {#if !isRoot}<button type="button" onclick={anchor}>
                <Network />Считать родство от этого человека
              </button>{/if}
            {#if writable()}<button
              type="button"
              class="danger"
              title="Удалить"
              onclick={remove}
            >
              <Trash2 />
            </button>{/if}
          </div>
          {#if facts.length || form.private || form.outside || draft.note || draft.died === "Y"}
            <div class="block">
              <h3><IdCard />Основные данные</h3>
              {#if facts.length}<div class="pair">
                  {#each facts as [label, text]}
                    <div><small>{label}</small><strong>{text}</strong></div>
                  {/each}
                </div>{/if}
              {#if form.private || form.outside || draft.died === "Y"}
                <div class="chips">
                  {#if draft.died === "Y"}<span>Нет в живых</span>{/if}
                  {#if form.outside}<span>Внебрачный ребёнок</span>{/if}
                  {#if form.private}<span>Конфиденциальная персона</span>{/if}
                </div>{/if}
              {#if draft.note}<button
                  type="button"
                  class="excerpt"
                  onclick={() => select("Заметки")}
                >
                  <NotebookPen /><span>{draft.note}</span><ChevronRight />
                </button>{/if}
            </div>
          {/if}
          <NameFields {form} editing={false} />
          {#if form.biography}<div class="block">
              <h3><NotebookPen />Биография</h3>
              <p>{form.biography}</p>
            </div>{/if}
          {@render history(4)}
        {/if}
      {:else if tab === "Хронология"}
        {#if editing}<small>
            Предпросмотр с учётом несохранённых изменений
          </small>{/if}
        {@render history()}
      {:else if tab === "События" || tab === "Факты" || (tab === "Заметки" && editing)}
        {#if tab === "События" && !editing}{@render history()}{/if}
        <div class="block">
          {#if tab === "События"}<h3>
              <CalendarDays />События жизни
            </h3>
            <button type="button" class="more" onclick={() => select("Обзор")}>
              Рождение и смерть на вкладке «Обзор»<ChevronRight />
            </button>
          {:else if tab === "Факты"}<h3><IdCard />Факты и характеристики</h3>
          {:else}<h3><NotebookPen />Заметки</h3>{/if}
          {#key tab}
            <ProfileFields
              {draft}
              {editing}
              {tab}
              {tree}
              bind:form
              bind:job={draft.job}
              bind:note={draft.note}
            />{/key}
        </div>
        {#if tab === "Заметки"}<SharedNotes
            bind:form
            {draft}
            {tree}
          />{@render linkedNotes(true)}{/if}
      {:else if tab === "Семья"}
        {#if creating}{@render linkFields()}{:else}
          {#if editing}<small>
              Чтобы перейти к родственнику или добавить нового, сначала
              сохраните изменения.
            </small>{/if}
          {#each family as group}
            {#if group.people.length || group.add}
              <div class="block">
                <div class="row">
                  <h3><UsersRound />{group.title}</h3>
                  {#if !editing && writable() && group.add}<button
                      type="button"
                      class="more"
                      onclick={() => addRelative(group.add)}
                    >
                      <Plus />Добавить
                    </button>{/if}
                </div>
                {#each group.people as p}
                  <button
                    class="relative"
                    type="button"
                    disabled={editing}
                    onclick={() => open(p)}
                  >
                    {@render avatar(p)}<span>
                      {personTitle(p)}{#if adoption(p)}<small>
                          {adoption(p)}
                        </small>{/if}{#if life(p)}<small>{life(p)}</small>{/if}
                    </span>{#if !editing}<ChevronRight />{/if}
                  </button>
                {:else}<small>Нет записей</small>{/each}
              </div>
            {/if}
          {/each}
        {/if}
        <div class="block">
          <h3><UsersRound />Другие связи</h3>
          <Relationships {form} {draft} {tree} record={form.rec} {editing} />
        </div>
      {:else if tab === "Заметки"}
        {@render linkedNotes(false)}
      {:else if tab === "Источники"}
        <div class="block">
          <h3><BookOpen />Источники</h3>
          <SourceFields {form} record={form.rec} library {editing} />
          {#each references(tree, form, "SOUR").filter((l) => !form.rec.children.includes(l.citation)) as link}
            <div><small>{link.context}</small>{link.text}</div>
          {/each}
          {#if !editing && current}
            <details>
              <summary>События, заметки и источники GEDCOM</summary>
              <p>{details(tree, current)}</p>
            </details>
          {/if}
        </div>
      {:else if tab === "Файлы"}
        <div class="block">
          <h3><Files />Фотографии и документы</h3>
          {#if editing}
            <label class="drop">
              <Paperclip />Перетащите файлы сюда или нажмите, чтобы выбрать
              <input
                aria-label="Прикрепить фотографии и документы"
                type="file"
                multiple
                onchange={(e) => {
                  attach(e.currentTarget.files);
                  e.currentTarget.value = "";
                }}
              />
            </label>
          {:else if writable()}<button type="button" class="border" onclick={changeMode}>
              <Plus />Добавить файлы
            </button>{/if}
          {#each draft.files as item (item.id)}
            {const f = $derived(item.file)}
            {const currentAvatar = $derived(draft.portrait?.id === item.id)}
            <div class="attachment">
              <div class="row">
                <button
                  class="file"
                  type="button"
                  onclick={() => viewFile(item)}
                >
                  {#if photo(f)}<img alt="" src={url(f)} />{:else}<Download
                    />{/if}
                  <span>
                    {f.name}{#if item.info}<small>
                        {[item.info.date, item.info.place]
                          .filter(Boolean)
                          .join(" · ")}
                      </small>{/if}{#if item.note}<small>
                        {item.note}
                      </small>{/if}<small>
                      {item.document ? "Документ" : "Фотография"}{currentAvatar
                        ? " · Аватар"
                        : ""} · Связано с людьми — {owners(item).length}
                    </small>
                  </span>
                </button>
                {#if editing}
                  <button
                    type="button"
                    title="Убрать из этой карточки"
                    onclick={() => detach(item.id)}
                  >
                    <X />
                  </button>
                {/if}
              </div>
              {#if editing}
                <div class="file-actions">
                  {#if photo(f)}
                    <label>
                      <input
                        type="checkbox"
                        checked={item.document}
                        onchange={(e) =>
                          updateFile({
                            item: {
                              ...item,
                              document: e.currentTarget.checked,
                            },
                            ids: owners(item),
                          })}
                      />Документ
                    </label>
                    <button
                      type="button"
                      onclick={() => {
                        firstCrop = false;
                        cropping = item;
                      }}
                    >
                      <CropIcon />{currentAvatar ? "Кадрировать" : "На аватар"}
                    </button>
                  {/if}
                  <button
                    type="button"
                    onclick={() => (properties = { item, ids: owners(item) })}
                  >
                    <UserRoundPlus />Привязать людей
                  </button>
                </div>
                {#if item.document && photo(f)}<small>
                    Снимок будет в «Документах» у всех отмеченных людей. Кадр
                    аватара у каждого свой.
                  </small>{/if}
              {/if}
            </div>
          {:else}<small>Вложений пока нет.</small>{/each}
        </div>
      {/if}
    </div>
    {#if editing}
      <div class="buttons">
        <button type="button" onclick={changeMode}>Отмена</button>
        <button type="submit" class="primary"><Check />Сохранить</button>
      </div>
    {/if}
  </form>
</article>

{#if cropping}
  <AvatarCrop
    src={url(cropping.file)}
    initial={draft.portrait?.id === cropping.id
      ? draft.portrait
      : centered(cropping.id)}
    first={firstCrop}
    apply={(crop) => {
      draft.portrait = crop;
      cropping = undefined;
    }}
    cancel={() => (cropping = undefined)}
  />
{/if}
{#if properties}
  <MediaDialog
    initial={properties}
    people={tree.people}
    title={personTitle}
    {url}
    locked={draft}
    apply={updateFile}
    close={() => (properties = undefined)}
  />
{/if}

{#snippet linkedNotes(extra: boolean)}
  {#if notes.length || !extra}
    <div class="block">
      <h3><NotebookPen />{extra ? "Связанные заметки" : "Заметки"}</h3>
      {#each notes as link}<div>
          <small>
            {link.context}{pointer(link.citation.value)
              ? " · Общая заметка"
              : ""}
          </small>
          <NoteTools
            record={form.library.find((n) => n.id === link.citation.value) ??
              link.citation}
            editing={false}
          />
        </div>
      {:else}<small>Заметок пока нет.</small>{/each}
    </div>
  {/if}
{/snippet}

<style>
  .sheet {
    width: min(920px, 96vw);
    height: min(880px, 94dvh);
    padding: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    border: 1px solid var(--stroke);
    border-radius: 20px;
  }
  .top {
    background: var(--surface);
    border-bottom: 1px solid var(--stroke);
  }
  .identity,
  .chips,
  .tabs,
  .buttons,
  .tools-row {
    display: flex;
    align-items: center;
  }
  .identity {
    padding: 20px 20px 10px;
    gap: 12px;
  }
  .identity :global(.avatar) {
    width: 60px;
    height: 60px;
    background: var(--tint);
    color: var(--accent);
    font-size: 20px;
  }
  .name {
    flex: 1;
    min-width: 0;
  }
  h2 {
    font-size: clamp(18px, 3vw, 23px);
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .chips {
    gap: 6px;
    flex-wrap: wrap;
  }
  .name .chips {
    margin-top: 5px;
  }
  .name .chips small {
    max-height: 2.8em;
    overflow: hidden;
  }
  .chips span {
    padding: 3px 8px;
    border-radius: 8px;
    font-size: 12px;
    font-weight: 700;
    color: var(--accent);
    background: var(--tint);
  }
  .sheet small {
    font-size: 13px;
  }
  .tabs {
    display: grid;
    grid-template-columns: repeat(8, minmax(0, 1fr));
    padding: 0 12px;
    gap: 2px;
    overflow-x: auto;
    scrollbar-width: thin;
  }
  .tabs button {
    border-radius: 8px 8px 0 0;
    padding: 12px 2px;
    flex-direction: column;
    flex: 1;
    gap: 6px;
    border-bottom: 3px solid transparent;
    font-size: 13px;
  }
  .tabs button[aria-pressed="true"] {
    color: var(--accent);
    border-bottom-color: var(--accent);
    font-weight: 800;
  }
  .tabs span {
    white-space: nowrap;
  }
  form {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-height: 0;
    gap: 0;
  }
  .body {
    display: flex;
    flex-direction: column;
    flex: 1;
    overflow: auto;
    overscroll-behavior: contain;
    background: var(--page);
    gap: 14px;
    padding: 18px;
    scrollbar-width: thin;
  }
  .body :global(.block) {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 15px;
    padding: 18px;
    background: var(--surface);
    border-radius: 16px;
    border: 1px solid var(--stroke);
    box-shadow: var(--soft);
  }
  .body :global(h3) {
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 17px;
    margin: 0;
  }
  .body :global(h3 svg) {
    width: 32px;
    height: 32px;
    padding: 6px;
    border-radius: 10px;
    stroke-width: 1.9;
    background: var(--tint);
    color: var(--accent);
    flex: none;
  }
  .body :global(input:not([type="checkbox"])),
  .body :global(select),
  .body :global(textarea) {
    font-size: 14px;
    font-weight: 500;
  }
  .body :global(textarea) {
    min-height: 120px;
    resize: vertical;
  }
  .body :global(label) {
    min-width: 0;
  }
  .links {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 235px), 1fr));
    gap: 10px 12px;
    align-items: end;
  }
  .wide {
    grid-column: 1 / -1;
  }
  .body .relationship {
    gap: 10px;
  }
  .tools-row {
    gap: 6px;
    flex-wrap: wrap;
  }
  .tools-row button {
    font-size: 13px;
    padding: 9px;
  }
  .danger {
    margin-left: auto;
  }
  .danger:hover {
    color: #c4584e;
  }
  .buttons {
    gap: 12px;
    padding: 12px 20px;
    border-top: 1px solid var(--stroke);
    justify-content: flex-end;
  }
  .relative,
  .excerpt {
    justify-content: flex-start;
    gap: 12px;
    text-align: left;
    padding: 6px;
  }
  .relative span,
  .excerpt span {
    flex: 1;
  }
  .relative:disabled {
    opacity: 1;
    cursor: default;
  }
  .excerpt {
    background: var(--page);
    padding: 10px;
  }
  .excerpt span {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .more {
    color: var(--accent);
    justify-self: start;
    padding: 5px;
  }
  .count {
    color: var(--accent);
    background: var(--tint);
    border-radius: 20px;
    padding: 3px 9px;
    font-size: 13px;
  }
  .timeline {
    margin: 0;
    padding: 0;
    list-style: none;
    line-height: 1.45;
    overflow-wrap: anywhere;
  }
  .timeline li:not(.empty) {
    display: grid;
    grid-template-columns: 24% 36px minmax(0, 1fr);
    gap: 16px;
    position: relative;
    padding: 10px 0;
  }
  .marker {
    display: grid;
    place-items: center;
    color: var(--accent);
    background: var(--tint);
    border-radius: 50%;
    height: 36px;
  }
  .marker.muted {
    color: inherit;
    background: var(--page);
    border: 1px solid var(--stroke);
  }
  li:not(:last-child) .marker::after {
    content: "";
    position: absolute;
    top: 50px;
    bottom: -6px;
    width: 2px;
    background: var(--stroke);
  }
  .when,
  .what {
    padding-top: 6px;
  }
  .when {
    text-align: right;
    color: var(--accent);
    font-size: 14px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }
  .when small,
  .what span {
    display: block;
    font-weight: 400;
    margin-top: 3px;
  }
  .what span,
  .empty {
    font-size: 14px;
    opacity: 0.8;
  }
  @media (max-width: 580px) {
    .timeline li:not(.empty) {
      grid-template-columns: 36px minmax(0, 1fr);
      gap: 3px 12px;
    }
    .marker {
      grid-area: 1 / 1 / 3;
    }
    .when,
    .what {
      text-align: left;
      padding: 0;
    }
    .when:empty {
      display: none;
    }
    .when small {
      display: inline;
      margin-left: 8px;
    }
  }
  p {
    margin: 4px 0;
  }
  .drop {
    position: relative;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-direction: column;
    gap: 10px;
    padding: 24px;
    text-align: center;
    border: 2px dashed var(--stroke);
    border-radius: 14px;
    color: var(--accent);
  }
  .drop:hover,
  .drop:focus-within {
    background: var(--tint);
    border-color: var(--accent);
  }
  .drop input {
    cursor: pointer;
    position: absolute;
    inset: 0;
    height: 100%;
    opacity: 0;
  }
  .attachment {
    border-top: 1px solid var(--stroke);
    padding-top: 10px;
    display: grid;
    gap: 5px;
  }
  .file img {
    width: 52px;
    height: 52px;
    object-fit: cover;
    border-radius: 10px;
  }
  .file span {
    min-width: 0;
    overflow-wrap: anywhere;
    text-align: left;
  }
  .file-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    color: var(--accent);
  }
  .file-actions :is(button, label) {
    padding: 8px;
    border-radius: 10px;
    background: var(--tint);
    font-size: 13px;
  }
  .file-actions label {
    display: flex;
    align-items: center;
    gap: 7px;
    cursor: pointer;
  }
  .file-actions input {
    width: 16px;
    height: 16px;
    margin: 0;
    accent-color: var(--green);
  }
  .file {
    margin-right: auto;
    min-width: 0;
  }
  .body :global(.stacked),
  .body :global(.fold[open]) {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 12px;
  }
  .body :global(.fold) {
    border: 1px solid var(--stroke);
    padding: 12px 14px;
    background: var(--surface);
    border-radius: 12px;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .body :global(.fold summary) {
    font-size: 14px;
    color: var(--accent);
    cursor: pointer;
  }
  .body :global(.fold[open] > summary) {
    margin-bottom: 10px;
  }
  .body :global(.inline-fields) {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    align-items: end;
  }
  .body :global(.inline-fields label) {
    flex: 1 1 175px;
  }
  .body :global(.remove) {
    color: var(--accent);
    font-size: 13px;
    justify-self: start;
  }
  .body :global(.remove:hover) {
    color: #c4584e;
  }
  .body :global(input:not([type="checkbox"])),
  .body :global(textarea) {
    background-color: var(--surface);
    border-radius: 11px;
  }
  .body :global(.block:focus-within) {
    border-color: color-mix(in srgb, var(--accent) 45%, var(--stroke));
  }
  .buttons {
    background: var(--surface);
  }
  .buttons .primary {
    min-width: 145px;
  }
  @media (max-width: 820px) {
    .tabs {
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }
    .tabs button {
      flex-direction: row;
      padding: 7px 0;
    }
  }
  @media (max-width: 680px) {
    .identity {
      gap: 7px;
      padding: 12px;
    }
    .identity :global(.avatar) {
      width: 42px;
      height: 42px;
      font-size: 15px;
    }
    .tabs {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 0;
      padding: 0 5px;
    }
    .tabs button {
      padding: 8px 1px;
      font-size: 12px;
      gap: 3px;
      border-width: 2px;
    }
    .tabs button[aria-pressed="true"] {
      background: var(--tint);
    }
    .tabs :global(svg) {
      width: 16px;
    }
    .modify,
    .close {
      padding: 9px;
    }
    .modify span {
      display: none;
    }
    .body {
      padding: 9px;
      gap: 10px;
    }
    .body :global(.block) {
      padding: 14px;
      gap: 12px;
    }
    .buttons {
      padding: 9px 14px;
    }
  }
  @media (max-width: 540px) {
    .tabs button {
      font-size: clamp(10px, 2.8vw, 12px);
      letter-spacing: -0.2px;
    }
    .body :global(.pair) {
      grid-template-columns: minmax(0, 1fr);
    }
    .tabs :global(svg) {
      display: none;
    }
    .identity :global(.avatar) {
      display: none;
    }
  }
</style>
