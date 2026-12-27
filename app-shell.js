import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireAuth, bindLogout } from "./auth-guard.js";
import { renderAppContext, loadAppContext, freshContext } from "./app-context.js";
import { canOpen } from "./access-policy.js";
import { startNavigation } from "./runtime/shell-navigation.js";
import { resolveRoute } from "./runtime/navigation.js";
import { iniciarBarraTopo } from "./barra-topo.mjs?v=20261206-largura";
const db = createClient(
  "https://xtelzwclrzzlsqjecscl.supabase.co",
  "sb_publishable_37VAv7_GhtRLum-WVwMv0w_EiD0HqZ3",
);
const session = await requireAuth(db);
bindLogout(db);
iniciarBarraTopo({ db });
const initial =
  resolveRoute(
    new URLSearchParams(location.search).get("rota") || "/locacao/dashboard",
    location.origin + "/",
  ) || "/locacao/dashboard";
startNavigation({
  host: document.querySelector("#shell-content"),
  status: document.querySelector("#shell-status"),
  initial,
  scope() {
    const c = window.alquilerContext;
    return JSON.stringify({
      account: session.user.id,
      company: c.company,
      modules: c.modules,
      developer: c.developer,
      admin: c.canManageCompany,
      user: c.user,
      models: c.documentModels,
    });
  },
  async validate(route) {
    const live = await db.auth.getSession();
    if (!live.data?.session || live.data.session.user.id !== session.user.id) {
      window.bgShellDispose?.();
      location.replace("/login");
      return false;
    }
    const c = freshContext(window.alquilerContext)
      ? window.alquilerContext
      : await loadAppContext(db);
    if (
      c.accessDenied ||
      c.company?.id !== window.alquilerContext.company?.id ||
      !canOpen(c, new URL(route, location.origin).pathname)
    ) {
      window.bgShellDispose?.();
      location.replace("/modulos?acesso=negado");
      return false;
    }
    window.alquilerContext = c;
    renderAppContext(c);
    window.dispatchEvent(new CustomEvent("app-context-ready", { detail: c }));
    return true;
  },
  onContext(context) {
    window.alquilerContext = context;
    renderAppContext(context);
    window.dispatchEvent(
      new CustomEvent("app-context-ready", { detail: context }),
    );
  },
  onError(message) {
    document.querySelector("#shell-status").textContent = message;
  },
});

window.addEventListener("shell-route-ready", () => {
  if (window.alquilerContext) renderAppContext(window.alquilerContext);
});

db.auth.onAuthStateChange((event, next) => {
  if (
    event === "SIGNED_OUT" ||
    (next?.user?.id && next.user.id !== session.user.id)
  ) {
    window.bgShellDispose?.();
    window.bgClearListCache?.();
    location.replace("/login");
  }
});
window.addEventListener("pageshow", (event) => {
  if (event.persisted) {
    window.bgShellDispose?.();
    document.querySelector("#shell-content").style.visibility = "hidden";
    location.reload();
  }
});

// Tempo de abertura das telas: aparece no canto e guarda a média de cada tela neste aparelho.
{
  const tempo = document.createElement("small");
  tempo.id = "shell-tempo";
  tempo.setAttribute("aria-live", "off");
  document.body.append(tempo);
  const chave = "bgsys:tempos-telas";
  let dados = {};
  try { dados = JSON.parse(localStorage.getItem(chave) || "{}"); } catch {}
  window.addEventListener("bg-navigation-metric", (e) => {
    const m = e.detail;
    if (!m || m.outcome !== "loaded") return;
    const seg = (m.durationMs / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 });
    if (m.source === "reused") {
      tempo.textContent = "Tela guardada: abriu na hora";
    } else {
      const d = (dados[m.route] = dados[m.route] || { n: 0, soma: 0 });
      d.n = Math.min(d.n + 1, 50);
      d.soma = d.n === 50 ? (d.soma / 49) * 50 + m.durationMs : d.soma + m.durationMs;
      try { localStorage.setItem(chave, JSON.stringify(dados)); } catch {}
      const media = (d.soma / d.n / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 });
      tempo.textContent = `Abriu em ${seg} s · média desta tela ${media} s`;
    }
    tempo.title = Object.entries(dados)
      .map(([r, v]) => `${r}: média ${(v.soma / v.n / 1000).toFixed(1)} s em ${v.n} abertura(s)`)
      .join("\n");
  });
  window.bgTempos = () => Object.entries(dados).map(([rota, v]) => ({ rota, aberturas: v.n, mediaSegundos: +(v.soma / v.n / 1000).toFixed(2) }));
}
