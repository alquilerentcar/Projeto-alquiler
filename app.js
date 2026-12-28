import {protectDialog} from './dialogo-protegido.mjs';
import {formatCpf,formatCnpj,normalizeCnpj,upperName,validCpf,validCnpj,normalizePhone,validPhone,validEmail,formatPhone} from './cadastro-core.mjs';
import {bindClientFields} from './cadastro-fields.mjs?v=20261202-cpf';
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireAuth, bindLogout } from "./auth-guard.js";
import {tabelaPadrao} from './tabela-padrao.mjs?v=20261227-locacao';
import {montarConvites} from './cadastro-convites.mjs?v=20261202-fixo';
import {montarLinksContrato} from './contrato-links.mjs?v=20261228';
import {montarNacionalidade} from './nacionalidade.mjs?v=20261205';
import {montarAppLocatario} from './app-locatario-equipe.mjs?v=20261204c';

const SUPABASE_URL = "https://xtelzwclrzzlsqjecscl.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_37VAv7_GhtRLum-WVwMv0w_EiD0HqZ3";
const DOCUMENT_BUCKET = "documentos-clientes";
montarNacionalidade(document.querySelector("#client-form")?.elements.namedItem("nacionalidade"));

const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true },
});
await requireAuth(supabase);
bindLogout(supabase);

const $ = (selector) => document.querySelector(selector);
const state = { clients: [], editing: null, loading: false, convite: null };
let convites = null, linksContrato = null;
const fields = [
  "tipo_pessoa", "nome_completo", "nome_fantasia", "cpf", "cnpj",
  "data_nascimento", "rg", "cnh", "nacionalidade", "profissao", "inscricao_estadual", "estado_civil", "email",
  "cep", "endereco", "numero", "complemento", "bairro", "cidade", "uf",
  "nome_pai", "nome_mae",
  ...Array.from({ length: 4 }, (_, index) => [
    `contato_${index + 1}_numero`, `contato_${index + 1}_responsavel`,
  ]).flat(),
];

const documentInputs = [
  { column: "foto_rg_path", input: "#file-rg", folder: "rg", types: ["image/jpeg", "image/png", "image/webp", "application/pdf"] },
  { column: "foto_cnh_path", input: "#file-cnh", folder: "cnh", types: ["image/jpeg", "image/png", "image/webp", "application/pdf"] },
  { column: "comprovante_residencia_path", input: "#file-comprovante", folder: "comprovante", types: ["image/jpeg", "image/png", "image/webp", "application/pdf"] },
];

let toastTimer;
function notify(message, error = false) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.toggle("error", error);
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 5500);
}

function digits(value) { return (value || "").replace(/\D/g, ""); }
function clean(value) { const result = String(value ?? "").trim(); return result || null; }
function isActive(client) { return (client.situacao || "Ativo").toLowerCase() !== "inativo"; }
function formatDocument(client) {return (client.tipo_pessoa==='PJ'?formatCnpj(client.cnpj):formatCpf(client.cpf))||'Não informado';}
function errorText(error) {
  if (!error) return "Ocorreu um erro inesperado.";
  if (error.code === "23505") return "Este CPF, CNPJ ou ID de origem já está cadastrado.";
  if (error.status === 403 || error.code === "42501") return "O Supabase bloqueou o acesso aos cadastros.";
  return error.message || "Ocorreu um erro inesperado.";
}

async function loadClients(force = true) {
  if (state.loading) return;
  state.loading = true;
  $("#list-count").textContent = "Carregando cadastros…";
  try {
    const { data, error } = await window.bgLoadList("clientes", () => supabase.from("clientes").select("*").order("nome_completo", { ascending: true }).range(0, 999), force);
    if (error) throw error;
    state.clients = data || [];
    render();
  } catch (error) {
    $("#list-count").textContent = "Não foi possível carregar.";
    notify(errorText(error), true);
  } finally {
    state.loading = false;
  }
}

function textNode(tag, value, className) {
  const element = document.createElement(tag);
  element.textContent = value ?? "";
  if (className) element.className = className;
  return element;
}

function render() {
  const search = $("#search-input").value.trim().toLocaleLowerCase("pt-BR");
  const status = $("#status-filter").value;
  const clients = state.clients.filter((client) => {
    if (status === "ativos" && !isActive(client)) return false;
    if (status === "inativos" && isActive(client)) return false;
    if (!search) return true;
    const searchable = [client.nome_completo, client.nome_fantasia, client.cpf, client.cnpj, client.email].filter(Boolean).join(" ").toLocaleLowerCase("pt-BR");
    return searchable.includes(search) || digits(client.cpf || client.cnpj).includes(digits(search) || "␀");
  });

  $("#metric-total").textContent = state.clients.length;
  $("#metric-active").textContent = state.clients.filter(isActive).length;
  $("#metric-inactive").textContent = state.clients.filter((client) => !isActive(client)).length;
  $("#list-count").textContent = `${clients.length} cliente${clients.length === 1 ? "" : "s"} exibido${clients.length === 1 ? "" : "s"}`;
  $("#empty-state").classList.toggle("hidden", clients.length > 0);

  grade.definir(clients);
}

// Tabela padrão: todas as colunas do cadastro (as menos usadas começam escondidas em "Colunas"), duplo clique edita.
const dataBr = (d) => d ? String(d).slice(0, 10).split("-").reverse().join("/") : "";
const ordemData = (d) => d ? String(d).slice(0, 10) : null;
const telefone = (n) => n ? (formatPhone(n) || n) : "";
const grade = tabelaPadrao({
  id: "locatarios", arquivo: "locatarios", aoAbrir: (c) => openClient(c), vazio: "Nenhum locatário para mostrar.",
  colunas: [
    { k: "nome", t: "Locatário", valor: (c) => c.nome_completo },
    { k: "fantasia", t: "Nome fantasia", valor: (c) => c.nome_fantasia || "" },
    { k: "documento", t: "CPF / CNPJ", valor: (c) => formatDocument(c) },
    { k: "rg", t: "RG", valor: (c) => c.rg || "" },
    { k: "cnh", t: "CNH", valor: (c) => c.cnh || "" },
    { k: "nascimento", t: "Nascimento", valor: (c) => dataBr(c.data_nascimento), ordem: (c) => ordemData(c.data_nascimento) },
    { k: "tel1", t: "Telefone", valor: (c) => telefone(c.contato_1_numero) },
    { k: "resp1", t: "Contato", valor: (c) => c.contato_1_responsavel || "", oculta: true },
    { k: "tel2", t: "Telefone 2", valor: (c) => telefone(c.contato_2_numero) },
    { k: "resp2", t: "Contato 2", valor: (c) => c.contato_2_responsavel || "", oculta: true },
    { k: "tel3", t: "Telefone 3", valor: (c) => telefone(c.contato_3_numero), oculta: true },
    { k: "tel4", t: "Telefone 4", valor: (c) => telefone(c.contato_4_numero), oculta: true },
    { k: "email", t: "E-mail", valor: (c) => c.email || "" },
    { k: "endereco", t: "Endereço", valor: (c) => [c.endereco, c.numero, c.complemento].filter(Boolean).join(", ") },
    { k: "bairro", t: "Bairro", valor: (c) => c.bairro || "" },
    { k: "cidade", t: "Cidade", valor: (c) => [c.cidade, c.uf].filter(Boolean).join(" / ") },
    { k: "cep", t: "CEP", valor: (c) => c.cep || "", oculta: true },
    { k: "tipo", t: "Tipo", valor: (c) => c.tipo_pessoa === "PJ" ? "Pessoa jurídica" : "Pessoa física" },
    { k: "situacao", t: "Situação", valor: (c) => isActive(c) ? "Ativo" : "Inativo", classe: (c) => isActive(c) ? "tp-verde" : "tp-vermelho" },
    { k: "profissao", t: "Profissão", valor: (c) => c.profissao || "", oculta: true },
    { k: "civil", t: "Estado civil", valor: (c) => c.estado_civil || "", oculta: true },
    { k: "nacionalidade", t: "Nacionalidade", valor: (c) => c.nacionalidade || "", oculta: true },
    { k: "ie", t: "Inscrição estadual", valor: (c) => c.inscricao_estadual || "", oculta: true },
    { k: "mae", t: "Nome da mãe", valor: (c) => c.nome_mae || "", oculta: true },
    { k: "pai", t: "Nome do pai", valor: (c) => c.nome_pai || "", oculta: true },
    { k: "criado", t: "Cadastrado em", valor: (c) => dataBr(c.created_at || c.criado_em), ordem: (c) => ordemData(c.created_at || c.criado_em), oculta: true },
  ],
  acoes: (client) => {
    const edit = textNode("button", "Editar", "btn btn-quiet"); edit.type = "button"; edit.addEventListener("click", () => openClient(client));
    const historyLink = textNode("a", "Histórico", "btn btn-quiet"); historyLink.href = "/historico?cliente=" + encodeURIComponent(client.id);
    const profile = textNode("a", "Documentos e débitos", "btn btn-quiet"); profile.href = "/locatario?cliente=" + encodeURIComponent(client.id);
    const retire = textNode("button", isActive(client) ? "Retirar" : "Reativar", "btn btn-quiet" + (isActive(client) ? " danger" : "")); retire.type = "button"; retire.addEventListener("click", () => changeStatus(client));
    const contrato = textNode("button", "Link de contrato", "btn btn-quiet"); contrato.type = "button"; contrato.addEventListener("click", () => linksContrato?.gerar(client));
    return isActive(client) ? [edit, contrato, historyLink, profile, retire] : [edit, historyLink, profile, retire];
  },
});
$("#clients-table").append(grade.el);

function refreshPersonType() {
  const isCompany = $("#person-type").value === "PJ";
  document.querySelectorAll(".pf-field").forEach((element) => element.classList.toggle("hidden", isCompany));
  document.querySelectorAll(".pj-field").forEach((element) => element.classList.toggle("hidden", !isCompany));
  $("#name-label").textContent = isCompany ? "Razão social *" : "Nome completo *";
}

function openClient(client = null) {
  state.editing = client;
  state.convite = null;
  document.querySelector('#client-dialog .cadastro-convite-docs')?.remove();
  const form = $("#client-form");
  form.reset();
  for (const field of fields) {
    const control = form.elements.namedItem(field);
    if (control) control.value = client?.[field] ?? "";
  }
  if (!client) form.elements.namedItem("tipo_pessoa").value = "PF";
  refreshPersonType();
  $("#dialog-title").textContent = client ? "Editar cliente" : "Novo cliente";
  for (const button of document.querySelectorAll("[data-open]")) {
    button.classList.toggle("hidden", !client?.[button.dataset.open]);
  }
  for(const name of ["cpf","cnpj","cep",...Array.from({length:4},(_,i)=>`contato_${i+1}_numero`)])form.elements[name]?.dispatchEvent(new Event("format-field"));
  $("#client-dialog").showModal();
}

function getPayload() {
  const form = $("#client-form");
  const payload = {};
  for (const field of fields) payload[field] = clean(form.elements.namedItem(field)?.value);
  payload.tipo_pessoa = payload.tipo_pessoa || "PF";
  payload.nome_completo = upperName(payload.nome_completo) || null;
  payload.cpf = digits(payload.cpf) || null;
  payload.cnpj = normalizeCnpj(payload.cnpj) || null;
  payload.cep = digits(payload.cep) || null;
  payload.uf = payload.uf?.toUpperCase() || null;
  for(const key of ["nome_fantasia","nome_pai","nome_mae",...Array.from({length:4},(_,i)=>`contato_${i+1}_responsavel`)])if(payload[key])payload[key]=upperName(payload[key]);
  if(payload.email)payload.email=payload.email.toLowerCase();
  for (let index = 1; index <= 4; index++) {
    const field = `contato_${index}_numero`;
    payload[field] = normalizePhone(payload[field]) || null;
  }
  if (payload.tipo_pessoa === "PF") {
    payload.cnpj = null;
    payload.nome_fantasia = null;
    payload.inscricao_estadual = null;
  } else {
    payload.cpf = null;
    payload.data_nascimento = null;
    payload.rg = null;
    payload.estado_civil = null;
    payload.nome_pai = null;
    payload.nome_mae = null;
  }
  return payload;
}

function validate(payload) {
  if (!payload.nome_completo) return "Informe o nome do cliente ou razão social.";
  if(payload.cnpj&&!validCnpj(payload.cnpj)&&payload.cnpj!==normalizeCnpj(state.editing?.cnpj))return "CNPJ inválido. Confira os caracteres e dígitos verificadores.";
  if(payload.email&&!validEmail(payload.email)&&payload.email!==state.editing?.email)return "Confira o formato do e-mail.";
  if (payload.cep && payload.cep.length !== 8) return "O CEP precisa ter 8 dígitos.";
  for (let index = 1; index <= 4; index++) {
    const value = payload[`contato_${index}_numero`];
    if (value && !validPhone(value)) return `O contato ${index} precisa ter DDD e 10 ou 11 dígitos.`;
  }
  return null;
}

async function uploadDocuments(client, files) {
  for (const { column, input, folder, types } of documentInputs) {
    const file = files[input];
    if (!file) continue;
    if (!types.includes(file.type)) throw new Error(`Formato não aceito para ${folder}. Use JPG, PNG, WebP${folder === "comprovante" ? " ou PDF" : ""}.`);
    if (file.size > 10 * 1024 * 1024) throw new Error(`O arquivo de ${folder} excede 10 MB.`);
    const extension = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" }[file.type];
    const path = `${client.id}/${folder}/${crypto.randomUUID()}.${extension}`;
    const oldPath = client[column];
    const upload = await supabase.storage.from(DOCUMENT_BUCKET).upload(path, file, { contentType: file.type, upsert: false });
    if (upload.error) throw upload.error;
    const update = await supabase.from("clientes").update({ [column]: path }).eq("id", client.id).select().single();
    if (update.error) {
      await supabase.storage.from(DOCUMENT_BUCKET).remove([path]);
      throw update.error;
    }
    client[column] = path;
    if (oldPath) await supabase.storage.from(DOCUMENT_BUCKET).remove([oldPath]);
  }
}

async function saveClient(event) {
  event.preventDefault();
  const payload = getPayload();
  const problem = validate(payload);
  if (problem) return notify(problem, true);
  const files = Object.fromEntries(documentInputs.map(({ input }) => [input, $(input).files[0]]));
  for (const { input, folder, types } of documentInputs) {
    const file = files[input];
    if (file && !types.includes(file.type)) return notify(`Formato não aceito para ${folder}.`, true);
    if (file && file.size > 10 * 1024 * 1024) return notify(`O arquivo de ${folder} excede 10 MB.`, true);
  }
  // Cadastro que veio pelo link: os documentos enviados pela pessoa entram no cadastro (se não escolheram outro arquivo).
  const convite = !state.editing ? state.convite : null;
  if (convite) {
    try { const extras = await convites.arquivos(convite); for (const [input, file] of Object.entries(extras)) if (!files[input]) files[input] = file; }
    catch (error) { return notify(`Não foi possível buscar os documentos enviados pelo link: ${errorText(error)}`, true); }
  }
  const wasNew = !state.editing;
  $("#save-button").disabled = true;
  $("#save-button").textContent = "Salvando…";
  try {
    let result;
    if (state.editing) {
      result = await supabase.from("clientes").update(payload).eq("id", state.editing.id).select().single();
    } else {
      result = await supabase.from("clientes").insert({ ...payload, tipo_cadastro: "Cliente", situacao: "Ativo" }).select().single();
    }
    if (result.error) throw result.error;
    state.editing = result.data;
    try { await uploadDocuments(result.data, files); }
    catch (error) { notify(`Cliente salvo, mas houve erro no documento: ${errorText(error)}`, true); await loadClients(); return; }
    if (convite) {
      try { await convites.concluir(convite, result.data); state.convite = null; }
      catch (error) { notify(`Locatário salvo, mas o cadastro do link não foi marcado como aprovado: ${errorText(error)}`, true); await loadClients(); return; }
    }
    $("#client-dialog").close();
    notify(convite ? "Cadastro do link aprovado: locatário adicionado." : wasNew ? "Cliente adicionado." : "Cliente atualizado.");
    await loadClients();
    if (convite) linksContrato?.gerar(result.data, { aprovado: true });
  } catch (error) {
    notify(errorText(error), true);
  } finally {
    $("#save-button").disabled = false;
    $("#save-button").textContent = "Salvar cliente";
  }
}

async function changeStatus(client) {
  const next = isActive(client) ? "Inativo" : "Ativo";
  const action = next === "Inativo" ? "retirar este cliente da lista de ativos" : "reativar este cliente";
  if (!await (window.bgConfirmar||confirm)(`Deseja ${action}? O cadastro e os documentos serão preservados.`)) return;
  const { error } = await supabase.from("clientes").update({ situacao: next }).eq("id", client.id);
  if (error) return notify(errorText(error), true);
  notify(next === "Inativo" ? "Cliente retirado da lista de ativos." : "Cliente reativado.");
  await loadClients();
}

async function openDocument(column) {
  const path = state.editing?.[column];
  if (!path) return;
  const viewer = window.open("about:blank", "_blank");
  try {
    const { data, error } = await supabase.storage.from(DOCUMENT_BUCKET).download(path);
    if (error) throw error;
    const objectUrl = URL.createObjectURL(data);
    if (viewer) viewer.location.href = objectUrl;
    else window.location.href = objectUrl;
    setTimeout(() => URL.revokeObjectURL(objectUrl), 120000);
  } catch (error) {
    viewer?.close();
    notify(errorText(error), true);
  }
}

async function init() {
  const clientGuard=protectDialog($("#client-dialog"),$("#client-form"),{isBusy:()=>$("#save-button").disabled});
  $("#contacts-grid").innerHTML = Array.from({ length: 4 }, (_, index) => {
    const number = index + 1;
    return `<label><span>${number===1?"Contato 1 · telefone do locatário":"Contato "+number+" · referência / emergência"}</span><input name="contato_${number}_numero" inputmode="tel" placeholder="DDD + telefone" /></label><label><span>${number===1?"Nome do locatário":"Contato "+number+" · responsável"}</span><input name="contato_${number}_responsavel" placeholder="Nome completo" /></label>`;
  }).join("");
  bindClientFields($("#client-form"));
  $("#refresh-button").addEventListener("click", loadClients);
  $("#new-client-button").addEventListener("click", () => openClient());
  $("#search-input").addEventListener("input", render);
  $("#status-filter").addEventListener("change", render);
  $("#person-type").addEventListener("change", refreshPersonType);
  $("#client-form").addEventListener("submit", saveClient);
  $("#close-dialog").addEventListener("click",clientGuard.requestClose);
  $("#cancel-button").addEventListener("click",clientGuard.requestClose);
  document.querySelectorAll("[data-open]").forEach((button) => button.addEventListener("click", () => openDocument(button.dataset.open)));
  await loadClients(false);
  // App do locatário: quem pode entrar (o administrador libera).
  try { montarAppLocatario({ supabase, company: window.alquilerContext.company, botaoHost: $("#new-client-button"), notify }); } catch (e) { console.error(e); }
  // Link de cadastro do locatário: gerar e conferir o que chegou.
  const conviteHost = document.createElement("section"); conviteHost.className = "panel cadastro-convites"; conviteHost.hidden = true;
  $("#clients-table").closest("section")?.before(conviteHost);
  convites = montarConvites({ supabase, company: window.alquilerContext.company, host: conviteHost, botaoHost: $("#new-client-button"), notify,
    aprovar: (c) => {
      openClient(null);
      const form = $("#client-form");
      for (const field of fields) { const control = form.elements.namedItem(field); if (control && c.dados?.[field]) control.value = c.dados[field]; }
      for (const name of ["cpf","cep",...Array.from({length:4},(_,i)=>`contato_${i+1}_numero`)]) form.elements[name]?.dispatchEvent(new Event("format-field"));
      state.convite = c;
      $("#dialog-title").textContent = "Conferir cadastro do link";
      form.querySelector(".dialog-body")?.prepend(convites.painelDocs(c));
    } });
  // Link de contrato: o locatário aprovado escolhe o carro e a caução; a reserva chega aqui.
  const reservaHost = document.createElement("section"); reservaHost.className = "panel cadastro-convites"; reservaHost.hidden = true;
  conviteHost.before(reservaHost);
  linksContrato = montarLinksContrato({ supabase, company: window.alquilerContext.company, host: reservaHost, notify });
  const draftText = sessionStorage.getItem('alquiler-assistente-rascunho-cliente:' + window.alquilerContext.company.id);
  if (draftText) {
    sessionStorage.removeItem('alquiler-assistente-rascunho-cliente:' + window.alquilerContext.company.id);
    try {
      const saved = JSON.parse(draftText);
      const draft = saved.draft || saved;
      const existing = saved.clientId ? state.clients.find(client => client.id === saved.clientId) : null;
      openClient(existing);
      const form = $('#client-form');
      for (const field of fields) {
        const control = form.elements.namedItem(field);
        if (control && typeof draft[field] === 'string' && draft[field]) control.value = draft[field];
      }
      notify(existing ? 'Dados encontrados pela IA aplicados ao cliente existente. Confira antes de salvar.' : 'Rascunho preenchido pela IA. Confira os dados e clique em Salvar cliente.');
    } catch { notify('Não foi possível abrir o rascunho do assistente.', true); }
  }
}

init();

window.addEventListener('clientes-updated',()=>loadClients());
