"use client";

import { ErrorScreen } from "@/components/ui/ErrorScreen";

// Falha no próprio esqueleto do app (antes de qualquer tela): substitui a página inteira.
// Precisa ter <html> e <body> próprios; as cores ficam fixas para nunca virar tela preta.
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="pt-BR">
      <body style={{ margin: 0, background: "#eef1f6" }}>
        <ErrorScreen error={error} reset={reset} fullPage />
      </body>
    </html>
  );
}
