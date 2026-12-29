<script lang="ts">
  import { onMount } from "svelte";
  import { hosted, authenticate, api } from "../server";
  import "../style.css";
  let { children } = $props();
  let ready = $state(!hosted),
    busy = $state(hosted),
    error = $state(""),
    login = $state(""),
    password = $state("");
  async function enter(submit = false) {
    busy = true;
    error = "";
    try {
      if (submit) await api("login", { login, password });
      await authenticate();
      ready = true;
    } catch (e) {
      if (submit || String(e) !== "Error: Войдите снова")
        error =
          e instanceof Error ? e.message : "Не удалось подключиться к серверу";
    } finally {
      busy = false;
      password = "";
    }
  }
  onMount(() => {
    if (!hosted) return;
    enter();
    const timer = setInterval(() => {
      if (ready && !document.hidden) api("session").catch(() => {});
    }, 30000);
    const refresh = () => {
      if (ready && !document.hidden) api("session").catch(() => {});
    };
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  });
</script>

{#if ready}{@render children()}
{:else}
  <main>
    <form
      class="border"
      onsubmit={(e) => {
        e.preventDefault();
        enter(true);
      }}
    >
      <img src="/tree.svg" alt="" width="68" />
      <h1>Treeborn</h1>
      <p>Вход в семейное дерево</p>
      <label>
        Логин<input required autocomplete="username" bind:value={login} />
      </label>
      <label>
        Пароль<input
          required
          type="password"
          autocomplete="current-password"
          bind:value={password}
        />
      </label>
      {#if error}<p role="alert">{error}</p>{/if}
      <button class="primary" disabled={busy}>
        {busy ? "Подключение…" : "Войти"}
      </button>
      <p>Данные для входа выдаёт администратор дерева.</p>
    </form>
  </main>
{/if}

<style>
  main {
    height: 100dvh;
    display: grid;
    place-items: center;
    overflow: auto;
    background: radial-gradient(ellipse at top, var(--tint), var(--page));
    padding: 16px;
  }
  form {
    width: min(390px, 100%);
    display: grid;
    gap: 18px;
    border-radius: 24px;
    padding: 32px;
    box-shadow: var(--soft);
    text-align: center;
  }
  img {
    margin: auto;
  }
  h1 {
    font: 500 34px Lora;
    color: var(--accent);
    margin: -12px 0;
  }
  label {
    display: grid;
    gap: 6px;
    text-align: left;
    font-weight: 650;
  }
  input {
    width: 100%;
    min-width: 0;
    padding: 12px;
    border: 1px solid var(--stroke);
    border-radius: 10px;
  }
  p {
    opacity: 0.8;
  }
  p:last-child {
    font-size: 13px;
  }
  [role="alert"] {
    color: #be553d;
  }
</style>
