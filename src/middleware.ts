import { type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

export async function middleware(request: NextRequest) {
  return await updateSession(request);
}

export const config = {
  matcher: [
    // Arquivos do app instalado (service worker e afins) passam direto, sem login:
    // se forem redirecionados para o login, o celular não consegue atualizar o app
    // e fica preso numa versão antiga.
    "/((?!_next/static|_next/image|favicon.ico|manifest.json|icons|sw\\.js|workbox-[^/]*\\.js|fallback-[^/]*\\.js|worker-[^/]*\\.js|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
