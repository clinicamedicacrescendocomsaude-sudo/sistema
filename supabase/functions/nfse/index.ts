// NFS-e do consultório: o sistema pede a emissão, o robô do GitHub (que tem o certificado A1)
// emite e devolve o resultado. Mesma arquitetura do sistema Barbosa & Biondi.
// Usuário: x-user-token (precisa estar em usuarios_autorizados). Robô: x-robo-token = token OIDC do GitHub.
// Segredos da função: GH_TOKEN (chave do GitHub que aciona o robô), GH_REPO (ex.: consultorio/sistema-nfse)
// O certificado para buscar o nome pelo CPF é instalado pelo workflow instalar-certificado.yml.
// Publicar com "Verify JWT" DESLIGADO: a autenticação é feita aqui dentro.
import { createClient } from "npm:@supabase/supabase-js@2";
import { createRemoteJWKSet, jwtVerify } from "npm:jose@5.9.6";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const REPO = (Deno.env.get("GH_REPO") || "").trim();
const WORKFLOW = "nfse-emitir.yml";
const AUDIENCIA = "consultorio-nfse";
const SERIE = 1;
const JWKS = createRemoteJWKSet(new URL("https://token.actions.githubusercontent.com/.well-known/jwks"));
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-user-token, x-robo-token" };
const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const dig = (v: unknown) => String(v ?? "").replace(/\D/g, "");
const agoraIso = () => new Date().toISOString();

async function usuario(req: Request) {
  const { data: u } = await admin.auth.getUser(req.headers.get("x-user-token") || "");
  const email = (u?.user?.email || "").toLowerCase();
  if (!email) throw new Error("Sessão inválida. Entre de novo no sistema.");
  const { data: a } = await admin.from("usuarios_autorizados").select("email,titular").ilike("email", email).maybeSingle();
  if (!a) throw new Error("Este usuário não tem acesso ao sistema.");
  return { email, titular: !!a.titular };
}

async function validarRobo(req: Request, wf = WORKFLOW) {
  const { payload } = await jwtVerify(req.headers.get("x-robo-token") || "", JWKS, { issuer: "https://token.actions.githubusercontent.com", audience: AUDIENCIA });
  if (!REPO || payload.repository !== REPO || !String(payload.workflow_ref || "").startsWith(`${REPO}/.github/workflows/${wf}@`)) throw new Error("Robô não autorizado.");
}

async function config() {
  const { data } = await admin.from("configuracoes").select("*").eq("id", 1).single();
  return data;
}


// ---------------------------------------------------------------------------
// Busca do nome pelo CPF no Emissor Nacional (a mesma consulta que o portal faz
// quando se digita o CPF do tomador). O login é feito com o CERTIFICADO A1 da
// clínica (mTLS em certificado.nfse.gov.br), como no acesso por certificado do
// portal. O certificado chega aqui pelo workflow "instalar-certificado.yml" e
// fica cifrado na tabela emissor_cert. A sessão (cookies) fica em emissor_sessao.
// ---------------------------------------------------------------------------
const EMISSOR = "https://www.nfse.gov.br";
const EMISSOR_APP = "/EmissorNacional";
const EMISSOR_CERT_URL = "https://certificado.nfse.gov.br/EmissorNacional/Certificado";
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";
type Jar = Record<string, string>;
const jarHeader = (j: Jar) => Object.entries(j).map(([k, v]) => `${k}=${v}`).join("; ");
function guardarCookies(j: Jar, r: Response) {
  for (const c of (r.headers as any).getSetCookie?.() || []) {
    const [par] = c.split(";"); const i = par.indexOf("="); if (i < 1) continue;
    const k = par.slice(0, i).trim(), v = par.slice(i + 1).trim();
    if (!v || /expires=Thu, 01 Jan 1970/i.test(c)) delete j[k]; else j[k] = v;
  }
}
const ehLogin = (r: Response) => [301, 302, 303].includes(r.status) && /\/login/i.test(r.headers.get("location") || "");

// cifra do certificado guardado (AES-GCM; chave derivada da chave de serviço do projeto)
async function chaveCifra() {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode((Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "") + ":emissor-cert"));
  return crypto.subtle.importKey("raw", h, "AES-GCM", false, ["encrypt", "decrypt"]);
}
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const deB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function cifrar(txt: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await chaveCifra(), new TextEncoder().encode(txt)));
  return b64(iv) + "." + b64(ct);
}
async function decifrar(s: string) {
  const [iv, ct] = s.split(".");
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: deB64(iv) }, await chaveCifra(), deB64(ct)));
}

async function guardarCertificado(body: any) {
  const cert = String(body.cert || ""), key = String(body.key || "");
  if (!/BEGIN CERTIFICATE/.test(cert) || !/BEGIN (RSA )?PRIVATE KEY/.test(key)) throw new Error("Certificado ou chave em formato inválido.");
  await admin.from("emissor_cert").upsert({ id: 1, cert_pem: cert, key_cifrada: await cifrar(key), titular: String(body.titular || "").slice(0, 300), validade: body.validade || null, atualizado_em: agoraIso() });
  await admin.from("emissor_sessao").update({ cookies: null, erro: null, erro_em: null }).eq("id", 1);
  return { ok: true };
}

async function loginEmissor(): Promise<Jar> {
  const { data: c } = await admin.from("emissor_cert").select("cert_pem,key_cifrada,validade").eq("id", 1).maybeSingle();
  if (!c?.cert_pem || !c?.key_cifrada) throw new Error("A busca automática do nome ainda não foi configurada.");
  if (c.validade && c.validade < new Date().toISOString().slice(0, 10)) throw new Error("O certificado digital venceu. Renove-o para voltar a buscar o nome pelo CPF.");
  const client = (Deno as any).createHttpClient({ cert: c.cert_pem, key: await decifrar(c.key_cifrada) });
  const j: Jar = {};
  try {
    const r = await fetch(EMISSOR_CERT_URL, { client, redirect: "manual", headers: { "User-Agent": UA, "Accept-Language": "pt-BR,pt;q=0.9" } } as any);
    guardarCookies(j, r);
    await r.body?.cancel();
    const loc = r.headers.get("location") || "";
    if (![301, 302, 303].includes(r.status) || /\/login/i.test(loc) || !j["Emissor"]) {
      const erro = "acesso por certificado recusado (HTTP " + r.status + ")";
      await admin.from("emissor_sessao").update({ erro, erro_em: agoraIso(), cookies: null }).eq("id", 1);
      throw new Error("O Emissor Nacional recusou o " + erro + ". Digite o nome manualmente.");
    }
    // abre o painel com os cookies da sessão, como o navegador faz depois do login
    const d = await fetch(new URL(loc, EMISSOR_CERT_URL).href, { redirect: "manual", headers: { "User-Agent": UA, Cookie: jarHeader(j) } });
    guardarCookies(j, d);
    await d.body?.cancel();
  } finally { try { client.close(); } catch { /* */ } }
  await admin.from("emissor_sessao").update({ cookies: JSON.stringify(j), atualizado_em: agoraIso(), erro: null, erro_em: null }).eq("id", 1);
  return j;
}

async function consultarCpf(_u: { titular: boolean }, body: any) {
  const cpf = dig(body.cpf);
  if (cpf.length !== 11) throw new Error("CPF incompleto.");
  const { data: s } = await admin.from("emissor_sessao").select("cookies").eq("id", 1).maybeSingle();
  let j: Jar | null = null;
  try { j = s?.cookies ? JSON.parse(s.cookies) : null; } catch { j = null; }
  const dia = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
  for (let t = 0; t < 2; t++) {
    if (!j) j = await loginEmissor();
    const r = await fetch(`${EMISSOR}${EMISSOR_APP}/api/EmissaoDPS/RecuperarInfoInscricao/${cpf}?data=${dia}`, { redirect: "manual",
      headers: { "User-Agent": UA, Cookie: jarHeader(j), Accept: "application/json, text/javascript, */*; q=0.01", "X-Requested-With": "XMLHttpRequest", Referer: `${EMISSOR}${EMISSOR_APP}/DPS/Pessoas` } });
    if (ehLogin(r) || r.status === 401 || r.status === 403) { await r.body?.cancel(); j = null; continue; }
    guardarCookies(j, r);
    const txt = await r.text();
    await admin.from("emissor_sessao").update({ cookies: JSON.stringify(j), atualizado_em: agoraIso() }).eq("id", 1);
    if (r.status !== 200) { console.error("cpf", r.status, txt.slice(0, 300)); throw new Error("O Emissor Nacional não respondeu à consulta (HTTP " + r.status + ")."); }
    let d: any = null; try { d = JSON.parse(txt); } catch { d = null; }
    if (!d) { j = null; continue; } // resposta em HTML: sessão expirada
    const nome = String(d?.nomerazaosocial ?? d?.nomeRazaoSocial ?? d?.nome ?? "").trim();
    if (!nome) throw new Error("CPF não encontrado na Receita Federal. Confira os números.");
    return { nome };
  }
  throw new Error("Não consegui entrar no Emissor Nacional para buscar o nome.");
}

async function statusBusca() {
  const [{ data: s }, { data: c }] = await Promise.all([
    admin.from("emissor_sessao").select("atualizado_em,erro,erro_em").eq("id", 1).maybeSingle(),
    admin.from("emissor_cert").select("titular,validade,atualizado_em").eq("id", 1).maybeSingle()]);
  return { configurada: !!c, certificado: c?.titular || null, validade: c?.validade || null, ultimo_uso: s?.atualizado_em || null, erro: s?.erro || null, erro_em: s?.erro_em || null };
}

// cópia de segurança diária (workflow backup.yml): todas as tabelas de dados, sem o certificado
async function backup() {
  const tabelas = ["configuracoes", "usuarios_autorizados", "responsaveis", "pacientes", "notas", "categorias", "lancamentos"];
  const out: Record<string, unknown> = { gerado_em: agoraIso(), versao: 1 };
  for (const t of tabelas) {
    const linhas: unknown[] = [];
    for (let de = 0; ; de += 1000) {
      const { data, error } = await admin.from(t).select("*").range(de, de + 999);
      if (error) throw new Error(t + ": " + error.message);
      linhas.push(...(data || []));
      if (!data || data.length < 1000) break;
    }
    out[t] = linhas;
  }
  return out;
}

// lançamento automático no fluxo de caixa quando uma nota REAL é emitida
async function lancarNota(n: any) {
  if (n.ambiente !== "producao") return;
  const { data: cat } = await admin.from("categorias").select("id").eq("tipo", "entrada").eq("nome", "Consultas").maybeSingle();
  await admin.from("lancamentos").upsert({ tipo: "entrada", data: n.competencia, valor: n.valor, categoria_id: cat?.id || null,
    descricao: "Consulta" + (n.paciente_nome ? " · " + n.paciente_nome : "") + " · NFS-e " + (n.numero || ""), forma_pagamento: n.forma_pagamento || null,
    situacao: n.forma_pagamento ? "pago" : "pendente", responsavel_id: n.responsavel_id, nota_id: n.id, criado_por: n.criado_por }, { onConflict: "nota_id" });
}

async function acionarRobo(id: string, op: string) {
  const gh = (Deno.env.get("GH_TOKEN") || "").replace(/\s+/g, ""); if (!gh || !REPO) throw new Error("Robô não configurado no servidor (GH_TOKEN / GH_REPO).");
  const r = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${WORKFLOW}/dispatches`, { method: "POST",
    headers: { Authorization: "Bearer " + gh, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "consultorio-nfse" },
    body: JSON.stringify({ ref: "main", inputs: { id, op } }) });
  if (r.status !== 204) console.error("dispatch", r.status, gh.slice(0, 11), gh.length, (await r.text()).slice(0, 300));
  return r.status;
}

async function emitir(u: { email: string }, body: any) {
  const cfg = await config();
  const { data: r } = await admin.from("responsaveis").select("id,nome,cpf").eq("id", body.responsavel_id).maybeSingle();
  if (!r) throw new Error("Escolha o responsável (quem paga a consulta).");
  const cpf = dig(r.cpf);
  if (cpf.length !== 11) throw new Error("O cadastro do responsável está sem CPF válido.");
  let paciente: any = null;
  if (body.paciente_id) {
    const { data: p } = await admin.from("pacientes").select("id,nome,responsavel_id").eq("id", body.paciente_id).maybeSingle();
    if (!p || p.responsavel_id !== r.id) throw new Error("O paciente escolhido não pertence a este responsável.");
    paciente = p;
  }
  const valor = Math.round(Number(body.valor) * 100) / 100;
  if (!(valor > 0)) throw new Error("Informe o valor da consulta.");
  const descricao = String(body.descricao || "").trim();
  if (descricao.length < 5) throw new Error("Informe a descrição do serviço.");
  const competencia = /^\d{4}-\d{2}-\d{2}$/.test(body.competencia || "") ? body.competencia : new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
  // evita nota em dobro: mesma pessoa, mesmo valor, emissão em andamento há menos de 10 min
  const { data: andamento } = await admin.from("notas").select("id,created_at").eq("responsavel_id", r.id).eq("valor", valor).in("status", ["solicitada", "enviada"]);
  if ((andamento || []).some((n) => Date.now() - Date.parse(n.created_at) < 10 * 60e3)) throw new Error("Já há uma emissão em andamento para este responsável com este valor. Aguarde.");
  let row: any = null;
  for (let t = 0; t < 3 && !row; t++) {
    const { data: ult } = await admin.from("notas").select("ndps").eq("ambiente", cfg.ambiente).eq("serie", SERIE).order("ndps", { ascending: false }).limit(1).maybeSingle();
    const ndps = (ult?.ndps || 0) + 1;
    const { data, error } = await admin.from("notas").insert({ responsavel_id: r.id, paciente_id: paciente?.id || null, ambiente: cfg.ambiente, serie: SERIE, ndps,
      valor, descricao: descricao.slice(0, 2000), competencia, forma_pagamento: body.forma_pagamento || null, toma_doc: cpf, toma_nome: r.nome,
      paciente_nome: paciente?.nome || null, criado_por: u.email }).select().single();
    if (!error) row = data; else if (!/duplicate|unique/i.test(error.message)) throw new Error(error.message);
  }
  if (!row) throw new Error("Não consegui reservar o número da nota. Tente de novo.");
  const st = await acionarRobo(row.id, "emitir");
  if (st !== 204) {
    const msg = "Não consegui acionar o robô (GitHub " + st + ").";
    await admin.from("notas").update({ status: "erro", erro: msg, updated_at: agoraIso() }).eq("id", row.id);
    throw new Error(msg);
  }
  return { id: row.id, ambiente: row.ambiente, ndps: row.ndps };
}

async function pedirCancelamento(body: any) {
  const codigo = Number(body.codigo), motivo = String(body.motivo || "").trim();
  if (![1, 2, 9].includes(codigo)) throw new Error("Escolha o motivo do cancelamento.");
  if (motivo.length < 15) throw new Error("A justificativa precisa ter pelo menos 15 caracteres.");
  const { data: n } = await admin.from("notas").select("*").eq("id", body.nota_id).maybeSingle();
  if (!n || n.status !== "emitida") throw new Error("Só é possível cancelar nota emitida.");
  if (n.cancel_status === "cancelada") throw new Error("Esta nota já foi cancelada.");
  if (["solicitado", "enviado"].includes(n.cancel_status) && Date.now() - Date.parse(n.cancel_pedido_em || n.updated_at) < 10 * 60e3) throw new Error("Já há um cancelamento em andamento. Aguarde.");
  await admin.from("notas").update({ cancel_status: "solicitado", cancel_codigo: codigo, cancel_motivo: motivo.slice(0, 255), cancel_erro: null, cancel_pedido_em: agoraIso(), updated_at: agoraIso() }).eq("id", n.id);
  const st = await acionarRobo(n.id, "cancelar");
  if (st !== 204) {
    const msg = "Não consegui acionar o robô (GitHub " + st + ").";
    await admin.from("notas").update({ cancel_status: "erro", cancel_erro: msg }).eq("id", n.id);
    throw new Error(msg);
  }
  return { id: n.id };
}

async function mudarAmbiente(u: { titular: boolean }, body: any) {
  if (!u.titular) throw new Error("Só o titular pode mudar o ambiente de emissão.");
  const amb = body.ambiente === "producao" ? "producao" : "restrita";
  if (amb === "producao" && body.confirmacao !== "PRODUCAO") throw new Error("Digite PRODUCAO para confirmar.");
  await admin.from("configuracoes").update({ ambiente: amb, atualizado_em: agoraIso() }).eq("id", 1);
  return { ambiente: amb };
}

async function convidar(u: { titular: boolean }, body: any) {
  if (!u.titular) throw new Error("Só o titular pode convidar usuários.");
  const email = String(body.email || "").trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error("E-mail inválido.");
  await admin.from("usuarios_autorizados").upsert({ email, nome: String(body.nome || "").trim() || null, titular: false });
  const { error } = await admin.auth.admin.inviteUserByEmail(email, body.origem ? { redirectTo: String(body.origem) } : undefined);
  if (error && !/already|registered|exists/i.test(error.message)) throw new Error("Usuário autorizado, mas o convite falhou: " + error.message);
  return { ok: true, ja_tinha_login: !!error };
}

async function removerUsuario(u: { titular: boolean; email: string }, body: any) {
  if (!u.titular) throw new Error("Só o titular pode remover usuários.");
  const email = String(body.email || "").trim().toLowerCase();
  if (email === u.email) throw new Error("Você não pode remover a si mesmo.");
  await admin.from("usuarios_autorizados").delete().ilike("email", email).eq("titular", false);
  return { ok: true };
}

async function dados(body: any) {
  const { data: n } = await admin.from("notas").select("*").eq("id", body.id).maybeSingle();
  if (body.op === "cancelar") {
    if (!n || n.status !== "emitida" || n.cancel_status !== "solicitado" || Date.now() - Date.parse(n.cancel_pedido_em) > 30 * 60e3) throw new Error("Cancelamento inexistente, já processado ou expirado.");
    await admin.from("notas").update({ cancel_status: "enviado" }).eq("id", n.id);
    return { ambiente: n.ambiente, chave: n.chave, codigo: n.cancel_codigo, motivo: n.cancel_motivo };
  }
  if (!n || n.status !== "solicitada" || Date.now() - Date.parse(n.created_at) > 30 * 60e3) throw new Error("Emissão inexistente, já processada ou expirada.");
  await admin.from("notas").update({ status: "enviada", updated_at: agoraIso() }).eq("id", n.id);
  const cfg = await config();
  return { ambiente: n.ambiente, serie: n.serie, ndps: n.ndps, valor: n.valor, descricao: n.descricao, competencia: n.competencia,
    toma_doc: n.toma_doc, toma_nome: n.toma_nome, cod_municipio: cfg.cod_municipio, c_trib_nac: cfg.c_trib_nac, p_tot_trib_sn: cfg.p_tot_trib_sn };
}

async function resultado(body: any) {
  const { data: n } = await admin.from("notas").select("*").eq("id", body.id).maybeSingle();
  if (body.op === "cancelar") {
    if (!n || n.cancel_status !== "enviado") throw new Error("Cancelamento não está aguardando resultado.");
    if (body.ok) {
      await admin.from("notas").update({ cancel_status: "cancelada", cancelada_em: agoraIso(), cancel_erro: null, updated_at: agoraIso() }).eq("id", n.id);
      await admin.from("lancamentos").delete().eq("nota_id", n.id);
    }
    else await admin.from("notas").update({ cancel_status: "erro", cancel_erro: String(body.erro || "Erro sem descrição").slice(0, 2000) }).eq("id", n.id);
    return { ok: true };
  }
  if (!n || n.status !== "enviada") throw new Error("Emissão não está aguardando resultado.");
  const ok = !!body.ok && !!body.numero;
  await admin.from("notas").update({ status: ok ? "emitida" : "erro", numero: body.numero || null, chave: body.chave || null,
    erro: ok ? null : String(body.erro || "Erro sem descrição").slice(0, 2000), nfse_xml: body.nfse_xml || null, updated_at: agoraIso() }).eq("id", n.id);
  if (ok) { try { await lancarNota({ ...n, numero: body.numero }); } catch (e) { console.error("caixa", (e as Error).message); } }
  return { ok: true };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const body = await req.json().catch(() => ({}));
    if (body.acao === "dados" || body.acao === "resultado") {
      try { await validarRobo(req); } catch { return json({ erro: "Robô não autorizado." }, 401); }
      return json(body.acao === "dados" ? await dados(body) : await resultado(body));
    }
    if (body.acao === "backup") {
      try { await validarRobo(req, "backup.yml"); } catch { return json({ erro: "Robô não autorizado." }, 401); }
      return json(await backup());
    }
    if (body.acao === "guardar_certificado") {
      try { await validarRobo(req, "instalar-certificado.yml"); } catch { return json({ erro: "Robô não autorizado." }, 401); }
      return json(await guardarCertificado(body));
    }
    const u = await usuario(req);
    if (body.acao === "emitir") return json(await emitir(u, body));
    if (body.acao === "cancelar") return json(await pedirCancelamento(body));
    if (body.acao === "ambiente") return json(await mudarAmbiente(u, body));
    if (body.acao === "convidar") return json(await convidar(u, body));
    if (body.acao === "remover_usuario") return json(await removerUsuario(u, body));
    if (body.acao === "consultar_cpf") return json(await consultarCpf(u, body));
    if (body.acao === "status_busca") return json(await statusBusca());
    return json({ erro: "Ação desconhecida." }, 400);
  } catch (e) {
    return json({ erro: (e as Error).message }, 400);
  }
});
