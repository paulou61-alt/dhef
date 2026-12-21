// Recuperação quando uma tela falha no celular: limpa a versão antiga guardada
// pelo app instalado (service worker e cache) e recarrega.

const AUTO_RELOAD_KEY = "cobrei:auto-reload-at";

/** Falha típica de versão antiga guardada: o arquivo da tela não existe mais no servidor. */
export function isStaleVersionError(error: unknown): boolean {
  const text = `${(error as { name?: string })?.name ?? ""} ${(error as { message?: string })?.message ?? ""}`;
  return /ChunkLoadError|Loading chunk|Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module/i.test(text);
}

/** Apaga o service worker e os caches do app e recarrega a página. */
export async function hardReloadApp(): Promise<void> {
  try {
    if ("serviceWorker" in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map((registration) => registration.unregister()));
    }
    if ("caches" in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((key) => caches.delete(key)));
    }
  } catch {
    // Mesmo se a limpeza falhar, recarregar ainda ajuda.
  }
  window.location.reload();
}

/** Recarrega sozinho no máximo uma vez a cada 2 minutos, para não entrar em laço. */
export function shouldAutoReload(): boolean {
  try {
    const last = Number(window.sessionStorage.getItem(AUTO_RELOAD_KEY) ?? 0);
    if (Date.now() - last < 2 * 60 * 1000) return false;
    window.sessionStorage.setItem(AUTO_RELOAD_KEY, String(Date.now()));
    return true;
  } catch {
    return false;
  }
}
