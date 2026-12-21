"use client";

import { useEffect, useState } from "react";
import { hardReloadApp, isStaleVersionError, shouldAutoReload } from "@/lib/app-recovery";

/**
 * Tela de erro sempre legível: fundo claro e texto escuro com cores fixas,
 * para nunca virar uma "tela preta" (texto escuro sobre o fundo do tema escuro).
 */
export function ErrorScreen({ error, reset, fullPage = false }: { error: Error & { digest?: string }; reset?: () => void; fullPage?: boolean }) {
  const [reloading, setReloading] = useState(false);
  const stale = isStaleVersionError(error);

  useEffect(() => {
    console.error(error);
    // Versão antiga guardada no celular: limpa e recarrega sozinho (uma vez).
    if (stale && shouldAutoReload()) {
      setReloading(true);
      void hardReloadApp();
    }
  }, [error, stale]);

  return (
    <div
      role="alert"
      style={{
        minHeight: fullPage ? "100dvh" : "60vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
        background: fullPage ? "#eef1f6" : "transparent",
        fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif",
      }}
    >
      <div style={{ width: "100%", maxWidth: 420, background: "#ffffff", color: "#0f172a", borderRadius: 20, padding: 24, boxShadow: "0 12px 32px -12px rgba(15,23,42,.25)", border: "1px solid rgba(15,23,42,.08)", textAlign: "center" }}>
        <p style={{ fontSize: 18, fontWeight: 600, margin: 0 }}>{reloading ? "Atualizando o app…" : "Não foi possível abrir esta tela"}</p>
        <p style={{ fontSize: 14, color: "#475569", margin: "8px 0 20px", lineHeight: 1.5 }}>
          {reloading
            ? "Encontramos uma versão antiga guardada no aparelho. Só um instante."
            : "Toque em “Recarregar o app” para baixar a versão mais nova. Seus dados continuam salvos."}
        </p>
        {!reloading && (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <button
              type="button"
              onClick={() => { setReloading(true); void hardReloadApp(); }}
              style={{ background: "#2f5bf6", color: "#fff", border: 0, borderRadius: 12, padding: "12px 16px", fontSize: 15, fontWeight: 600, cursor: "pointer" }}
            >
              Recarregar o app
            </button>
            {reset && (
              <button
                type="button"
                onClick={() => reset()}
                style={{ background: "transparent", color: "#334155", border: "1px solid #cbd5e1", borderRadius: 12, padding: "11px 16px", fontSize: 14, fontWeight: 500, cursor: "pointer" }}
              >
                Tentar de novo
              </button>
            )}
          </div>
        )}
        {error.digest && <p style={{ fontSize: 11, color: "#94a3b8", marginTop: 16 }}>Código do erro: {error.digest}</p>}
      </div>
    </div>
  );
}
