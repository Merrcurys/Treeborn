<script lang="ts">
  import { onMount } from "svelte";
  import {
    X,
    UserPlus,
    Users,
    RefreshCw,
    Copy,
    UserRound,
  } from "@lucide/svelte";
  import { api, roles, type User } from "./server";
  import type { Tree, Person } from "./tree";
  let {
    tree,
    treeId,
    person,
    personTitle,
    adminPerson,
    linked,
    close,
  }: {
    tree: Tree;
    treeId: string;
    person?: Person;
    personTitle: (p: Person) => string;
    adminPerson?: string;
    linked: (id: string) => void;
    close: () => void;
  } = $props();
  type Row = User & {
    enabled: number;
    lastLogin: number | null;
    seen: number | null;
    title: string;
  };
  type Credentials = { login: string; password: string };
  let users = $state<Row[]>([]),
    target = $state(""),
    role = $state("reader"),
    creating = $state(false),
    resetting = $state<Row>(),
    profile = $state(false),
    login = $state(""),
    password = $state(""),
    current = $state(""),
    confirmation = $state(""),
    notice = $state(""),
    busy = $state(false),
    error = $state(""),
    credentials = $state<Credentials>(),
    copied = $state(false);
  let dialog: HTMLDialogElement;
  let now = $state(Date.now());
  const online = (u: Row) => !!u.enabled && !!u.seen && now - u.seen < 90000;
  const names = $derived(
    new Map(tree.people.map((p) => [p.id, personTitle(p)])),
  );
  function generate() {
    password = Array.from(crypto.getRandomValues(new Uint8Array(12)), (n) =>
      n.toString(16).padStart(2, "0"),
    ).join("");
  }
  function start(user?: Row, personId = "") {
    error = notice = "";
    resetting = user;
    creating = true;
    target = personId;
    role = "reader";
    login = user?.login ?? "user-" + crypto.randomUUID().slice(0, 12);
    generate();
  }
  function back() {
    profile = creating = false;
    resetting = undefined;
    current = password = confirmation = error = notice = login = "";
  }
  async function saveProfile(action: "link" | "password") {
    if (busy) return;
    error = notice = "";
    if (action === "password" && password !== confirmation) {
      error = "Пароли не совпадают";
      return;
    }
    busy = true;
    try {
      if (action === "link") {
        await api("profile", { action, tree: treeId, person: target });
        linked(target);
        notice = target ? "Карточка привязана" : "Привязка снята";
      } else {
        await api("profile", { action, current, password });
        current = password = confirmation = "";
        notice = "Пароль изменён. Остальные сеансы завершены.";
      }
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    } finally {
      busy = false;
    }
  }
  async function refresh() {
    try {
      users = await api<Row[]>("users");
      now = Date.now();
    } catch (e) {
      error = String(e);
    }
  }
  onMount(() => {
    dialog.showModal();
    if (person) start(undefined, person.id);
    refresh();
    const timer = setInterval(refresh, 30000);
    return () => clearInterval(timer);
  });
  async function change(action: string, user?: Row) {
    if (busy) return;
    busy = true;
    error = "";
    try {
      const result = await api<Credentials>("users", {
        action,
        ...(action === "create" || action === "reset"
          ? { login, password }
          : {}),
        id: user?.id,
        tree: treeId,
        person: target,
        role: user ? (user.role === "editor" ? "reader" : "editor") : role,
      });
      if (result.password) {
        credentials = result;
        copied = false;
        back();
      }
      await refresh();
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    } finally {
      busy = false;
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(
        [
          "Treeborn",
          location.origin,
          "Логин " + credentials!.login,
          "Пароль " + credentials!.password,
        ].join("\n"),
      );
      copied = true;
    } catch {
      error = "Выделите и скопируйте данные вручную.";
    }
  }
</script>

<dialog
  bind:this={dialog}
  oncancel={(e) => {
    e.preventDefault();
    if (!busy) close();
  }}
  aria-label="Пользователи"
>
  <div class="top">
    <h2><Users />Пользователи</h2>
    <button title="Закрыть" disabled={busy} onclick={close}><X /></button>
  </div>
  {#if error}<p role="alert">{error}</p>{/if}
  {#if notice}<p role="status">{notice}</p>{/if}
  {#if profile}
    <div class="box">
      <h3>Мой профиль · admin</h3>
      <label>
        Моя карточка в дереве «{tree.title}»
        <select bind:value={target} disabled={busy}>
          <option value="">Без привязки</option>
          {#each tree.people as p}
            <option
              value={p.id}
              disabled={users.some(
                (u) => u.tree === treeId && u.person === p.id,
              )}
            >
              {personTitle(p)}
            </option>
          {/each}
        </select>
      </label>
      <p>Родство в этом дереве будет отсчитываться от выбранного человека.</p>
      <button
        class="border"
        disabled={busy || (adminPerson || "") === target}
        onclick={() => saveProfile("link")}
      >
        {target ? "Привязать карточку" : "Снять привязку"}
      </button>
      <form
        onsubmit={(e) => {
          e.preventDefault();
          saveProfile("password");
        }}
      >
        <h3>Смена пароля</h3>
        <input hidden autocomplete="username" value="admin" />
        <label>
          Текущий пароль<input
            type="password"
            autocomplete="current-password"
            required
            bind:value={current}
          />
        </label>
        <label>
          Новый пароль<input
            type="password"
            autocomplete="new-password"
            placeholder="От 15 до 128 символов"
            required
            bind:value={password}
          />
        </label>
        <label>
          Повторите пароль<input
            type="password"
            autocomplete="new-password"
            required
            bind:value={confirmation}
          />
        </label>
        <div class="actions">
          <button type="button" disabled={busy} onclick={back}>Назад</button>
          <button class="primary" disabled={busy}>Изменить пароль</button>
        </div>
      </form>
    </div>
  {:else if credentials}
    <div class="box">
      <h3>Данные для входа</h3>
      <p>
        Передайте их лично. После закрытия окна пароль можно только сменить.
      </p>
      <label>Логин<input readonly value={credentials.login} /></label>
      <label>Пароль<input readonly value={credentials.password} /></label>
      <div class="actions">
        <button class="border" onclick={copy}>
          <Copy />{copied ? "Скопировано" : "Скопировать"}
        </button>
        <button
          class="primary"
          onclick={() => {
            credentials = undefined;
            error = "";
          }}
        >
          Готово
        </button>
      </div>
    </div>
  {:else if creating}
    <form
      class="box"
      onsubmit={(e) => {
        e.preventDefault();
        change(resetting ? "reset" : "create", resetting);
      }}
    >
      <h3>{resetting ? "Изменить данные входа" : "Создать аккаунт"}</h3>
      {#if resetting}
        <p>
          После сохранения прежний пароль для {resetting.login} перестанет действовать.
          Все сеансы пользователя завершатся.
        </p>
      {:else}
        <p>
          Доступ ко всему дереву «{tree.title}», включая документы и фотографии.
        </p>
        <label>
          Карточка человека
          <select bind:value={target}>
            <option value="">Без привязки</option>
            {#each tree.people as p}<option
                value={p.id}
                disabled={adminPerson === p.id ||
                  users.some((u) => u.tree === treeId && u.person === p.id)}
              >
                {personTitle(p)}
              </option>{/each}
          </select>
        </label>
        <label>
          Права доступа
          <select bind:value={role}>
            <option value="reader">Читатель</option><option value="editor">
              Редактор
            </option>
          </select>
        </label>
        <p>
          {role === "reader"
            ? "Просмотр и экспорт без изменений."
            : "Просмотр, экспорт, добавление, изменение и удаление записей и файлов."}
        </p>
      {/if}
      <label>
        Логин<input
          required
          autocomplete="off"
          autocapitalize="none"
          spellcheck="false"
          bind:value={login}
        />
      </label>
      <label>
        Пароль<input
          required
          autocomplete="off"
          autocapitalize="none"
          spellcheck="false"
          bind:value={password}
        />
      </label>
      <div class="actions">
        <small>От 15 до 128 символов</small>
        <button type="button" disabled={busy} onclick={generate}>
          <RefreshCw />Другой пароль
        </button>
      </div>
      <div class="actions">
        <button type="button" disabled={busy} onclick={back}> Отмена </button>
        <button class="primary" disabled={busy} type="submit">
          {#if resetting}Сохранить данные{:else}<UserPlus />Создать аккаунт{/if}
        </button>
      </div>
    </form>
  {:else}
    <div class="summary">
      <span>Всего <b>{users.length}</b></span>
      <span>В сети <b>{users.filter(online).length}</b></span>
      <span>Не входили <b>{users.filter((u) => !u.lastLogin).length}</b></span>
      <span>Отключены <b>{users.filter((u) => !u.enabled).length}</b></span>
    </div>
    <div class="actions">
      <button title="Обновить список" onclick={refresh}><RefreshCw /></button>
      <button
        class="border"
        disabled={busy}
        onclick={() => {
          back();
          profile = true;
          target = adminPerson || "";
        }}
      >
        <UserRound />Мой профиль
      </button>
      <button class="primary" disabled={busy} onclick={() => start()}>
        <UserPlus />Создать аккаунт
      </button>
    </div>
    {#each users as u (u.id)}
      <div class="entry">
        <div>
          <strong>{u.login}</strong> · {roles[u.role]}
          {#if u.role === "admin" && adminPerson}<p>
              {names.get(adminPerson)} · {tree.title}
            </p>{/if}
          <p>
            {u.title || "Все деревья"}{u.tree === treeId && u.person
              ? " · " + (names.get(u.person) || "Карточка недоступна")
              : ""}
          </p>
          <small class={{ active: online(u) }}>
            {!u.enabled
              ? "Доступ отключён"
              : online(u)
                ? "● В сети"
                : u.lastLogin
                  ? "Последний вход " +
                    new Date(u.lastLogin).toLocaleString("ru-RU")
                  : "Ещё не входил"}
          </small>
        </div>
        {#if u.role !== "admin"}
          <div class="actions">
            <button disabled={busy} onclick={() => change("role", u)}>
              Сделать {u.role === "reader" ? "редактором" : "читателем"}
            </button>
            <button disabled={busy} onclick={() => start(u)}>
              Логин и пароль
            </button>
            <button
              class="border"
              disabled={busy}
              onclick={() => change(u.enabled ? "disable" : "enable", u)}
            >
              {u.enabled ? "Отключить" : "Включить"}
            </button>
          </div>
        {/if}
      </div>
    {/each}
  {/if}
</dialog>

<style>
  dialog {
    background: var(--surface);
    color: inherit;
    border: 1px solid var(--stroke);
    border-radius: 22px;
    width: min(820px, 95vw);
    max-height: 90dvh;
    padding: clamp(14px, 3vw, 30px);
    box-shadow: var(--soft);
    overflow-wrap: anywhere;
  }
  dialog::backdrop {
    background: #10231f66;
  }
  .top,
  h2,
  .actions,
  .summary,
  .entry {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }
  .top,
  .entry,
  .summary {
    justify-content: space-between;
  }
  .actions {
    justify-content: flex-end;
    gap: 4px;
  }
  .summary,
  .box {
    margin: 18px 0;
    padding: 16px;
    border-radius: 16px;
    background: var(--page);
  }
  .box form {
    display: grid;
    gap: 12px;
    border-top: 1px solid var(--stroke);
    padding-top: 16px;
  }
  [role="status"] {
    color: var(--accent);
    padding: 12px;
  }
  .summary b,
  .active {
    color: var(--accent);
  }
  .entry {
    border-top: 1px solid var(--stroke);
    padding: 16px 0;
    margin-top: 8px;
    font-size: 13px;
  }
  .entry button {
    padding: 9px;
  }
  p,
  small {
    margin-top: 5px;
  }
  .box {
    max-width: 510px;
    margin: auto;
    display: grid;
    gap: 16px;
  }
  h3 {
    margin: 0;
  }
  label {
    display: grid;
    gap: 5px;
    min-width: 0;
    font-weight: 650;
  }
  input,
  select {
    width: 100%;
    min-width: 0;
    padding: 12px;
    border: 1px solid var(--stroke);
    border-radius: 10px;
    background: var(--surface);
  }
  [role="alert"] {
    color: #ce6445;
    padding: 12px;
  }
</style>
