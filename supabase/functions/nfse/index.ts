// Consultório Dra. Dalila Soares · NFS-e (Padrão Nacional), a partir do sistema Finanças B&B.
// O sistema pede a emissão, o robô do GitHub (que tem o certificado A1) emite e devolve o resultado.
// Usuário: x-user-token (só a titular emite). Robô: x-robo-token = token OIDC do GitHub Actions.
import { createClient } from "npm:@supabase/supabase-js@2";
import { createRemoteJWKSet, jwtVerify } from "npm:jose@5.9.6";

const URL_SB = Deno.env.get("SUPABASE_URL")!;
const admin = createClient(URL_SB, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
// "restrita" = produção restrita do governo (testes, sem valor fiscal). Passar a "producao" só com aprovação.
const AMBIENTE: string = "producao";
const REPO = "clinicamedicacrescendocomsaude-sudo/sistema";
const WORKFLOW = "nfse-emitir.yml";
const AUDIENCIA = "consultorio-nfse";
// na restrita já houve DPS 1 e 2 (sistema anterior): começa adiante para não repetir número
const SERIE = 1, NDPS_INICIAL = AMBIENTE === "restrita" ? 50 : 1;
const agoraIso = () => new Date().toISOString();
const JWKS = createRemoteJWKSet(new URL("https://token.actions.githubusercontent.com/.well-known/jwks"));
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-user-token, x-robo-token" };
const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const dig = (v: unknown) => String(v ?? "").replace(/\D/g, "");

async function donoDaSessao(req: Request) {
  const { data: u } = await admin.auth.getUser(req.headers.get("x-user-token") || "");
  const uid = u?.user?.id; if (!uid) throw new Error("Sessão inválida. Entre de novo no sistema.");
  const { data: esc } = await admin.from("escritorio").select("dono_id").limit(1).maybeSingle();
  const dono = esc?.dono_id || uid;
  if (uid !== dono) throw new Error("Só a titular do consultório pode fazer isso.");
  return dono;
}

// emissão: a titular ou a secretária (permissão consultas.registrar), inclusive de consultas anteriores
async function quemEmite(req: Request) {
  const { data: u } = await admin.auth.getUser(req.headers.get("x-user-token") || "");
  const uid = u?.user?.id; if (!uid) throw new Error("Sessão inválida. Entre de novo no sistema.");
  const { data: esc } = await admin.from("escritorio").select("dono_id").limit(1).maybeSingle();
  if (esc?.dono_id === uid) return uid;
  const { data: m } = await admin.from("membros").select("ativo,permissoes").eq("user_id", uid).maybeSingle();
  if (!m?.ativo || !m?.permissoes?.consultas?.registrar) throw new Error("Sem permissão para emitir nota fiscal.");
  return esc!.dono_id as string;
}

// busca do nome pelo CPF: titular ou usuário ativo com permissão de cadastrar clientes
async function podeCadastrar(req: Request) {
  const { data: u } = await admin.auth.getUser(req.headers.get("x-user-token") || "");
  const uid = u?.user?.id; if (!uid) throw new Error("Sessão inválida. Entre de novo no sistema.");
  const { data: esc } = await admin.from("escritorio").select("dono_id").limit(1).maybeSingle();
  if (esc?.dono_id === uid) return;
  const { data: m } = await admin.from("membros").select("ativo,permissoes").eq("user_id", uid).maybeSingle();
  if (!m?.ativo || !m?.permissoes?.clientes?.editar) throw new Error("Sem permissão para cadastrar clientes.");
}

async function validarRobo(req: Request, wf = WORKFLOW) {
  const { payload } = await jwtVerify(req.headers.get("x-robo-token") || "", JWKS, { issuer: "https://token.actions.githubusercontent.com", audience: AUDIENCIA });
  if (payload.repository !== REPO || !String(payload.workflow_ref || "").startsWith(`${REPO}/.github/workflows/${wf}@`)) throw new Error("Robô não autorizado.");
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

async function consultarCpf(body: any) {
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
  const tabelas = ["escritorio", "membros", "contas", "categorias", "clientes", "favorecidos", "lancamentos", "metas", "preferencias", "nfse_emissoes", "nfse_importacoes"];
  const out: Record<string, unknown> = { gerado_em: agoraIso(), versao: 2 };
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



async function emitir(dono: string, body: any, titular = false) {
  const { data: l } = await admin.from("lancamentos").select("*").eq("id", body.lancamento_id).eq("user_id", dono).maybeSingle();
  if (!l) throw new Error("Lançamento não encontrado.");
  if (l.tipo !== "receita" || l.escopo !== "escritorio") throw new Error("Só receitas do consultório geram nota fiscal.");
  if (l.nf_emitida) throw new Error((l.consulta_tipo ? "Esta consulta já tem nota fiscal" : "Este lançamento já tem nota fiscal") + (l.nf_numero ? " (nº " + l.nf_numero + ")" : "") + ".");
  if (!l.cliente_id) throw new Error("Vincule o cliente ao lançamento antes de emitir.");
  // paciente menor ou incapaz: o tomador é o responsável cadastrado
  const { data: cv } = await admin.from("clientes").select("nome,documento,representante_id").eq("id", l.cliente_id).maybeSingle();
  let c: any = cv;
  // quem recebe a nota foi escolhido na consulta (tomador_id); senão, o responsável principal do paciente
  if (l.tomador_id) { const { data: t } = await admin.from("clientes").select("nome,documento").eq("id", l.tomador_id).maybeSingle(); if (t) c = { ...t, representante_id: null }; }
  else if (cv?.representante_id) { const { data: r } = await admin.from("clientes").select("nome,documento").eq("id", cv.representante_id).maybeSingle(); if (r) c = { ...r, representante_id: null }; }
  const doc = dig(c?.documento);
  if (!c || ![11, 14].includes(doc.length)) throw new Error(cv?.representante_id ? "O responsável pelo paciente está sem CPF/CNPJ válido no cadastro." : "O cadastro do cliente está sem CPF/CNPJ válido.");
  // uma única nota válida por consulta: nunca abre uma segunda emissão enquanto houver nota emitida (não cancelada) ou emissão em curso
  const { data: abertas } = await admin.from("nfse_emissoes").select("id,status,created_at,updated_at").eq("lancamento_id", l.id).in("status", ["solicitada", "enviada", "emitida"]);
  const { data: canc } = await admin.from("nfse_emissoes").select("id").eq("lancamento_id", l.id).eq("cancel_status", "cancelada");
  const ativas = (abertas || []).filter((e) => !(canc || []).some((c) => c.id === e.id));
  if (ativas.some((e) => e.status === "emitida")) throw new Error("Já existe nota emitida para esta consulta. Para emitir outra, cancele a nota atual.");
  const agoraMs = Date.now(), idade = (e: any) => agoraMs - Date.parse(e.updated_at || e.created_at);
  // pedido que o robô nem chegou a buscar em 10 minutos: não foi à Receita, pode ser descartado
  for (const e of ativas.filter((e) => e.status === "solicitada" && idade(e) > 10 * 60e3))
    await admin.from("nfse_emissoes").update({ status: "erro", erro: "O robô não iniciou a emissão (pedido expirado).", updated_at: agoraIso() }).eq("id", e.id).eq("status", "solicitada");
  const vivas = ativas.filter((e) => !(e.status === "solicitada" && idade(e) > 10 * 60e3));
  if (vivas.some((e) => e.status === "solicitada")) throw new Error("Já há uma emissão em andamento para esta consulta. Aguarde.");
  const enviadas = vivas.filter((e) => e.status === "enviada");
  if (enviadas.length) {
    // já foi enviada à Receita e não houve resposta: pode ter saído. Só a titular libera nova emissão, depois de 30 minutos e conferindo o portal
    const velhas = enviadas.every((e) => idade(e) > 30 * 60e3);
    if (!velhas) throw new Error("Já há uma emissão em andamento para esta consulta. Aguarde.");
    if (!(titular && body.forcar === true)) throw new Error("NF_SEM_RESPOSTA: Uma emissão desta consulta foi enviada à Receita e não teve resposta. Confira no portal nfse.gov.br se a nota saiu antes de emitir de novo." + (titular ? "" : " Só a titular pode liberar uma nova emissão."));
    for (const e of enviadas) await admin.from("nfse_emissoes").update({ status: "erro", erro: "Sem resposta da Receita; nova emissão liberada pela titular.", updated_at: agoraIso() }).eq("id", e.id).eq("status", "enviada");
  }
  // no cartão a nota sai pelo preço cheio cobrado do cliente (a taxa da máquina é despesa do escritório)
  const valorNota = /cart/i.test(l.forma_pagamento || "") && l.valor_original != null && Number(l.valor_original) > Number(l.valor) ? Number(l.valor_original) : Number(l.valor);
  let descricao = String(body.descricao || "").trim();
  // consulta: o texto padrão é só "Consulta médica pediátrica" (sem data e sem nome do paciente), mesmo vindo de uma tela antiga em cache
  if (l.consulta_tipo && /realizada em \d{2}\/\d{2}\/\d{4}|Paciente:/i.test(descricao)) descricao = "Consulta médica pediátrica";
  if (!descricao) throw new Error("Informe a descrição do serviço.");
  // consulta: a competência é sempre a data da consulta (uma nota por consulta)
  const competencia = l.consulta_tipo ? l.data : /^\d{4}-\d{2}-\d{2}$/.test(body.competencia || "") ? body.competencia : new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
  let row: any = null;
  for (let t = 0; t < 3 && !row; t++) {
    const { data: ult } = await admin.from("nfse_emissoes").select("ndps").eq("user_id", dono).eq("ambiente", AMBIENTE).eq("serie", SERIE).order("ndps", { ascending: false }).limit(1).maybeSingle();
    const ndps = Math.max(NDPS_INICIAL, (ult?.ndps || 0) + 1);
    const { data, error } = await admin.from("nfse_emissoes").insert({ user_id: dono, lancamento_id: l.id, cliente_id: l.cliente_id, ambiente: AMBIENTE, serie: SERIE, ndps,
      valor: valorNota, descricao: descricao.slice(0, 2000), competencia, toma_doc: doc, toma_nome: c.nome }).select().single();
    if (!error) row = data; else if (/nfse_uma_por_consulta/i.test(error.message)) throw new Error("Já há uma emissão em andamento para esta consulta. Aguarde."); else if (!/duplicate|unique/i.test(error.message)) throw new Error(error.message);
  }
  if (!row) throw new Error("Não consegui reservar o número da DPS. Tente de novo.");
  const st = await acionarRobo(row.id, "emitir");
  if (st !== 204) {
    const msg = "Não consegui acionar o robô (GitHub " + st + ").";
    await admin.from("nfse_emissoes").update({ status: "erro", erro: msg, updated_at: new Date().toISOString() }).eq("id", row.id);
    throw new Error(msg);
  }
  return { id: row.id, ambiente: AMBIENTE, ndps: row.ndps };
}

async function acionarRobo(id: string, op: string) {
  const gh = (Deno.env.get("GH_TOKEN") || "").trim(); if (!gh) throw new Error("Chave do GitHub (GH_TOKEN) não configurada no servidor.");
  const r = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${WORKFLOW}/dispatches`, { method: "POST",
    headers: { Authorization: "Bearer " + gh, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "consultorio-nfse" },
    body: JSON.stringify({ ref: "main", inputs: { id, op } }) });
  if (r.status !== 204) console.error("dispatch", r.status, (await r.text()).slice(0, 300));
  return r.status;
}

async function pedirCancelamento(dono: string, body: any) {
  const codigo = Number(body.codigo), motivo = String(body.motivo || "").trim();
  if (![1, 2, 9].includes(codigo)) throw new Error("Escolha o motivo do cancelamento.");
  if (motivo.length < 15) throw new Error("A justificativa precisa ter pelo menos 15 caracteres.");
  const { data: e } = await admin.from("nfse_emissoes").select("*").eq("user_id", dono).eq("lancamento_id", body.lancamento_id).eq("status", "emitida").order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (!e) throw new Error("Não achei nota emitida pelo sistema para este lançamento.");
  if (e.cancel_status === "cancelada") throw new Error("Esta nota já foi cancelada.");
  if (["solicitado", "enviado"].includes(e.cancel_status) && Date.now() - Date.parse(e.cancel_pedido_em || e.updated_at) < 10 * 60e3) throw new Error("Já há um cancelamento em andamento. Aguarde.");
  await admin.from("nfse_emissoes").update({ cancel_status: "solicitado", cancel_codigo: codigo, cancel_motivo: motivo.slice(0, 255), cancel_erro: null, cancel_pedido_em: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("id", e.id);
  const st = await acionarRobo(e.id, "cancelar");
  if (st !== 204) {
    const msg = "Não consegui acionar o robô (GitHub " + st + ").";
    await admin.from("nfse_emissoes").update({ cancel_status: "erro", cancel_erro: msg }).eq("id", e.id);
    throw new Error(msg);
  }
  return { id: e.id };
}

// importação das notas emitidas fora do sistema (portal do governo): o robô lê o Ambiente Nacional
async function pedirImportacao(dono: string) {
  const { data: ab } = await admin.from("nfse_importacoes").select("id,created_at").eq("user_id", dono).in("status", ["solicitada", "enviada"]).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (ab && Date.now() - Date.parse(ab.created_at) < 10 * 60e3) return { id: ab.id };
  const { data: row, error } = await admin.from("nfse_importacoes").insert({ user_id: dono, ambiente: AMBIENTE }).select().single();
  if (error) throw new Error(error.message);
  const st = await acionarRobo(row.id, "importar");
  if (st !== 204) {
    const msg = "Não consegui acionar o robô (GitHub " + st + ").";
    await admin.from("nfse_importacoes").update({ status: "erro", erro: msg }).eq("id", row.id);
    throw new Error(msg);
  }
  return { id: row.id };
}
const tag = (x: string, t: string) => (x.match(new RegExp("<" + t + ">([^<]*)</" + t + ">")) || [])[1] || "";
async function concluirImportacao(imp: any, body: any) {
  const agora = new Date().toISOString();
  if (!body.ok) { await admin.from("nfse_importacoes").update({ status: "erro", erro: String(body.erro || "Erro sem descrição").slice(0, 2000), updated_at: agora }).eq("id", imp.id); return { ok: true }; }
  const dono = imp.user_id, notas: any[] = Array.isArray(body.notas) ? body.notas : [];
  const { data: lancs } = await admin.from("lancamentos").select("id,cliente_id,valor,nf_numero").eq("user_id", dono).eq("tipo", "receita").eq("escopo", "escritorio").not("nf_numero", "is", null);
  const { data: ems } = await admin.from("nfse_emissoes").select("id,lancamento_id,chave,status").eq("user_id", dono).eq("ambiente", imp.ambiente);
  const conhecidas = new Map((ems || []).filter((x) => x.chave).map((x) => [x.chave, x]));
  const ocupado = new Set((ems || []).filter((x) => x.status === "emitida").map((x) => x.lancamento_id));
  let ligadas = 0, ja = 0; const sem: any[] = [];
  for (const n of notas) {
    const chave = dig(n.chave), numero = String(parseInt(dig(n.numero)) || ""), xml = String(n.xml || "");
    if (chave.length !== 50 || !numero || !xml) continue;
    const toma = (xml.match(/<toma>([\s\S]*?)<\/toma>/) || [])[1] || "";
    const info = { numero, chave, tomador: tag(toma, "xNome"), valor: Number(tag(xml, "vServ")) || null, competencia: tag(xml, "dCompet") || null, cancelada: !!n.cancelada };
    const ex = conhecidas.get(chave);
    if (ex) { ja++; if (n.cancelada) await admin.from("nfse_emissoes").update({ cancel_status: "cancelada" }).eq("id", ex.id).neq("cancel_status", "cancelada"); continue; }
    const l = (lancs || []).find((x) => String(parseInt(dig(x.nf_numero)) || "") === numero && !ocupado.has(x.id));
    if (!l) { sem.push(info); continue; }
    const { error } = await admin.from("nfse_emissoes").insert({ user_id: dono, lancamento_id: l.id, cliente_id: l.cliente_id, ambiente: imp.ambiente, serie: 0, ndps: Number(numero),
      valor: info.valor ?? l.valor, descricao: (tag(xml, "xDescServ") || "Serviço").slice(0, 2000), competencia: info.competencia || agora.slice(0, 10),
      toma_doc: tag(toma, "CPF") || tag(toma, "CNPJ") || null, toma_nome: info.tomador || null, status: "emitida", numero, chave, nfse_xml: xml, origem: "importada",
      ...(n.cancelada ? { cancel_status: "cancelada" } : {}) });
    if (error) { sem.push({ ...info, erro: error.message.slice(0, 200) }); continue; }
    ocupado.add(l.id); ligadas++;
  }
  sem.sort((a, b) => Number(b.numero) - Number(a.numero));
  await admin.from("nfse_importacoes").update({ status: "concluida", resultado: { lidas: notas.length, ligadas, ja, sem: sem.slice(0, 300) }, updated_at: agora }).eq("id", imp.id);
  return { ok: true };
}

async function dados(body: any) {
  if (body.op === "importar") {
    const { data: imp } = await admin.from("nfse_importacoes").select("*").eq("id", body.id).maybeSingle();
    if (!imp || imp.status !== "solicitada" || Date.now() - Date.parse(imp.created_at) > 30 * 60e3) throw new Error("Importação inexistente, já processada ou expirada.");
    await admin.from("nfse_importacoes").update({ status: "enviada", updated_at: new Date().toISOString() }).eq("id", imp.id);
    return { ambiente: imp.ambiente };
  }
  const { data: e } = await admin.from("nfse_emissoes").select("*").eq("id", body.id).maybeSingle();
  if (body.op === "cancelar") {
    if (!e || e.status !== "emitida" || e.cancel_status !== "solicitado" || Date.now() - Date.parse(e.cancel_pedido_em) > 30 * 60e3) throw new Error("Cancelamento inexistente, já processado ou expirado.");
    await admin.from("nfse_emissoes").update({ cancel_status: "enviado" }).eq("id", e.id);
    return { ambiente: e.ambiente, chave: e.chave, codigo: e.cancel_codigo, motivo: e.cancel_motivo };
  }
  if (!e || e.status !== "solicitada" || Date.now() - Date.parse(e.created_at) > 30 * 60e3) throw new Error("Emissão inexistente, já processada ou expirada.");
  await admin.from("nfse_emissoes").update({ status: "enviada", updated_at: new Date().toISOString() }).eq("id", e.id);
  return { ambiente: e.ambiente, serie: e.serie, ndps: e.ndps, valor: e.valor, descricao: e.descricao, competencia: e.competencia, toma_doc: e.toma_doc, toma_nome: e.toma_nome };
}

async function resultado(body: any) {
  if (body.op === "importar") {
    const { data: imp } = await admin.from("nfse_importacoes").select("*").eq("id", body.id).maybeSingle();
    if (!imp || imp.status !== "enviada") throw new Error("Importação não está aguardando resultado.");
    return await concluirImportacao(imp, body);
  }
  const { data: e } = await admin.from("nfse_emissoes").select("*").eq("id", body.id).maybeSingle();
  if (body.op === "cancelar") {
    if (!e || e.cancel_status !== "enviado") throw new Error("Cancelamento não está aguardando resultado.");
    if (body.ok) {
      await admin.from("nfse_emissoes").update({ cancel_status: "cancelada", cancelada_em: new Date().toISOString(), cancel_erro: null, updated_at: new Date().toISOString() }).eq("id", e.id);
      if (e.lancamento_id) await admin.from("lancamentos").update({ nf_emitida: false, nf_numero: null }).eq("id", e.lancamento_id);
    } else await admin.from("nfse_emissoes").update({ cancel_status: "erro", cancel_erro: String(body.erro || "Erro sem descrição").slice(0, 2000) }).eq("id", e.id);
    return { ok: true };
  }
  if (!e || e.status !== "enviada") throw new Error("Emissão não está aguardando resultado.");
  const ok = !!body.ok && !!body.numero;
  await admin.from("nfse_emissoes").update({ status: ok ? "emitida" : "erro", numero: body.numero || null, chave: body.chave || null,
    erro: ok ? null : String(body.erro || "Erro sem descrição").slice(0, 2000), nfse_xml: body.nfse_xml || null, updated_at: new Date().toISOString() }).eq("id", e.id);
  if (ok && e.lancamento_id) await admin.from("lancamentos").update({ nf_emitida: true, nf_numero: String(body.numero), declarado: true }).eq("id", e.lancamento_id);
  return { ok: true };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const body = await req.json().catch(() => ({}));
    if (body.acao === "emitir") { const dono = await quemEmite(req); const { data: u } = await admin.auth.getUser(req.headers.get("x-user-token") || ""); return json(await emitir(dono, body, u?.user?.id === dono)); }
    if (body.acao === "cancelar") return json(await pedirCancelamento(await donoDaSessao(req), body));
    if (body.acao === "importar") return json(await pedirImportacao(await donoDaSessao(req)));
    if (body.acao === "consultar_cpf") { await podeCadastrar(req); return json(await consultarCpf(body)); }
    if (body.acao === "status_busca") { await donoDaSessao(req); return json(await statusBusca()); }
    if (body.acao === "backup") {
      try { await validarRobo(req, "backup.yml"); } catch { return json({ erro: "Robô não autorizado." }, 401); }
      return json(await backup());
    }
    if (body.acao === "guardar_certificado") {
      try { await validarRobo(req, "instalar-certificado.yml"); } catch { return json({ erro: "Robô não autorizado." }, 401); }
      return json(await guardarCertificado(body));
    }
    if (body.acao === "dados" || body.acao === "resultado") {
      try { await validarRobo(req); } catch { return json({ erro: "Robô não autorizado." }, 401); }
      return json(body.acao === "dados" ? await dados(body) : await resultado(body));
    }
    return json({ erro: "Ação desconhecida." }, 400);
  } catch (e) {
    return json({ erro: (e as Error).message }, 400);
  }
});
