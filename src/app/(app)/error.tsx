"use client";

import { ErrorScreen } from "@/components/ui/ErrorScreen";

// Falha dentro de uma tela do sistema: o menu continua aparecendo e a tela mostra o aviso.
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorScreen error={error} reset={reset} />;
}
