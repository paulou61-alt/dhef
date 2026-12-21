/**
 * Fundo do app: brilhos azuis atrás dos cartões.
 * Feito com degradês simples, sem desfoque (filter: blur). Círculos grandes
 * desfocados e fixos na tela pesavam na placa de vídeo do celular e podiam
 * deixar a tela preta, principalmente no iPhone.
 */
export function AppBackground() {
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0 z-0"
      style={{
        backgroundImage: [
          "radial-gradient(620px 520px at 30% -120px, var(--blob-1), transparent 70%)",
          "radial-gradient(520px 460px at calc(100% + 40px) 22%, var(--blob-2), transparent 70%)",
          "radial-gradient(480px 420px at -40px calc(100% + 60px), var(--blob-3), transparent 70%)",
        ].join(", "),
      }}
    >
      <div className="absolute inset-0 bg-[linear-gradient(rgba(148,163,184,.07)_1px,transparent_1px),linear-gradient(90deg,rgba(148,163,184,.07)_1px,transparent_1px)] bg-[size:56px_56px] [mask-image:radial-gradient(ellipse_at_60%_0%,#000_15%,transparent_65%)] dark:bg-[linear-gradient(rgba(148,163,184,.05)_1px,transparent_1px),linear-gradient(90deg,rgba(148,163,184,.05)_1px,transparent_1px)]" />
    </div>
  );
}
