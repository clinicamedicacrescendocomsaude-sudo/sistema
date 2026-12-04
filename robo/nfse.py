"""Emissão de NFS-e no Sistema Nacional (Sefin Nacional) com o certificado A1 do consultório.
Adaptado do robô do sistema Barbosa & Biondi (testado na produção restrita em dez/2026).

Roda no GitHub Actions (OpenSSL), porque a Sefin pede o certificado de um jeito que o servidor
do sistema (Supabase/Deno) não suporta. Lê tudo de variáveis de ambiente; nunca imprime o
certificado nem a senha.

Variáveis:
  NFSE_PFX_B64, NFSE_PFX_SENHA   certificado A1 (segredos do GitHub)
  NFSE_AMBIENTE                  'restrita' (testes do governo, nota sem valor) ou 'producao'
  NFSE_SERIE, NFSE_NDPS          série e número da DPS (sequência própria do sistema)
  NFSE_VALOR, NFSE_DESCRICAO     valor do serviço e texto da descrição
  NFSE_TOMA_DOC, NFSE_TOMA_NOME  CPF/CNPJ e nome do tomador (opcionais)
  NFSE_COMPETENCIA               AAAA-MM-DD (opcional; padrão: hoje)
  NFSE_PTOTTRIBSN                % aproximado de tributos do Simples (alíquota efetiva)
  NFSE_COD_MUN, NFSE_CTRIBNAC    município (IBGE) e código de tributação nacional do serviço
Saída: JSON em stdout e no arquivo indicado por NFSE_SAIDA (se houver).
"""
import base64, gzip, json, os, re, sys, tempfile
from datetime import datetime, timedelta, timezone
from decimal import Decimal

import httpx
from cryptography import x509
from cryptography.hazmat.primitives.serialization import Encoding, NoEncryption, PrivateFormat, pkcs12
from lxml import etree
from signxml import XMLSigner, methods, namespaces

NS = "http://www.sped.fazenda.gov.br/nfse"
URLS = {"restrita": "https://sefin.producaorestrita.nfse.gov.br/SefinNacional",
        "producao": "https://sefin.nfse.gov.br/SefinNacional"}
VER_APLIC = "ConsultorioDS-1.0"


def cod_mun():
    return re.sub(r"\D", "", os.environ.get("NFSE_COD_MUN") or "3121605")   # Diamantina/MG


def c_trib_nac():
    return re.sub(r"\D", "", os.environ.get("NFSE_CTRIBNAC") or "040101")


def env(nome, padrao=None):
    v = os.environ.get(nome)
    return v if v not in (None, "") else padrao


def carregar_certificado():
    pfx = base64.b64decode("".join(env("NFSE_PFX_B64", "").split()))
    chave, cert, extras = pkcs12.load_key_and_certificates(pfx, env("NFSE_PFX_SENHA", "").encode())
    cn = cert.subject.get_attributes_for_oid(x509.NameOID.COMMON_NAME)[0].value
    cnpj = re.sub(r"\D", "", cn.split(":")[-1])
    if len(cnpj) != 14:
        raise SystemExit("Não achei o CNPJ no certificado.")
    return chave, cert, list(extras or []), cnpj


def sub(pai, tag, texto=None):
    el = etree.SubElement(pai, f"{{{NS}}}{tag}")
    if texto is not None:
        el.text = str(texto)
    return el


def montar_dps(cnpj, amb):
    serie = str(int(env("NFSE_SERIE", "1")))
    ndps = str(int(env("NFSE_NDPS")))
    valor = Decimal(env("NFSE_VALOR")).quantize(Decimal("0.01"))
    descricao = env("NFSE_DESCRICAO").strip()[:2000]
    agora = datetime.now(timezone(timedelta(hours=-3))) - timedelta(minutes=1)
    compet = env("NFSE_COMPETENCIA", agora.strftime("%Y-%m-%d"))
    COD_MUN, C_TRIB_NAC = cod_mun(), c_trib_nac()
    id_dps = "DPS" + COD_MUN + "2" + cnpj + serie.zfill(5) + ndps.zfill(15)

    raiz = etree.Element(f"{{{NS}}}DPS", nsmap={None: NS}, versao="1.01")
    inf = sub(raiz, "infDPS"); inf.set("Id", id_dps)
    sub(inf, "tpAmb", "2" if amb == "restrita" else "1")
    sub(inf, "dhEmi", agora.strftime("%Y-%m-%dT%H:%M:%S-03:00"))
    sub(inf, "verAplic", VER_APLIC)
    sub(inf, "serie", serie)
    sub(inf, "nDPS", ndps)
    sub(inf, "dCompet", compet)
    sub(inf, "tpEmit", "1")
    if amb == "restrita":           # leiaute novo (NT 009), já exigido na produção restrita
        sub(inf, "finNFSe", "0")    # finalidade: NFS-e regular
    sub(inf, "cLocEmi", COD_MUN)

    prest = sub(inf, "prest")
    sub(prest, "CNPJ", cnpj)
    reg = sub(prest, "regTrib")
    sub(reg, "opSimpNac", "3")      # optante do Simples Nacional, ME/EPP
    sub(reg, "regApTribSN", "1")    # tributos federais e municipal apurados pelo SN
    sub(reg, "regEspTrib", "0")     # nenhum regime especial

    doc = re.sub(r"\D", "", env("NFSE_TOMA_DOC", ""))
    nome = (env("NFSE_TOMA_NOME", "") or "").strip()
    if doc and nome:
        toma = sub(inf, "toma")
        sub(toma, "CPF" if len(doc) == 11 else "CNPJ", doc)
        sub(toma, "xNome", nome[:300])
    if amb == "restrita":
        sub(inf, "indDest", "0")    # destinatário é o próprio tomador

    serv = sub(inf, "serv")
    loc = sub(serv, "locPrest"); sub(loc, "cLocPrestacao", COD_MUN)
    cs = sub(serv, "cServ"); sub(cs, "cTribNac", C_TRIB_NAC); sub(cs, "xDescServ", descricao)

    val = sub(inf, "valores")
    vsp = sub(val, "vServPrest"); sub(vsp, "vServ", f"{valor:.2f}")
    trib = sub(val, "trib")
    tm = sub(trib, "tribMun"); sub(tm, "tribISSQN", "1"); sub(tm, "tpRetISSQN", "1")
    # ME/EPP do Simples: informa o percentual aproximado de tributos do Simples (alíquota efetiva do DAS)
    tt = sub(trib, "totTrib"); sub(tt, "pTotTribSN", f"{Decimal(env('NFSE_PTOTTRIBSN', '6.00')):.2f}")
    return raiz, id_dps


def assinar(raiz, id_dps, chave, cert):
    signer = XMLSigner(method=methods.enveloped, signature_algorithm="rsa-sha256", digest_algorithm="sha256",
                       c14n_algorithm="http://www.w3.org/2001/10/xml-exc-c14n#WithComments")
    signer.namespaces = {None: namespaces.ds}
    pem = cert.public_bytes(Encoding.PEM).decode()
    assinado = signer.sign(raiz, key=chave, cert=pem, reference_uri="#" + id_dps)
    return etree.tostring(assinado, encoding="utf-8", xml_declaration=True)


def assinar_evento(raiz, id_ref, chave, cert):
    """Assinatura XMLDSig enveloped com rsa-sha1 e C14N 1.0 (padrão aceito pela Sefin nos eventos)."""
    import hashlib
    from cryptography.hazmat.primitives import hashes
    from cryptography.hazmat.primitives.asymmetric import padding
    DS = "http://www.w3.org/2000/09/xmldsig#"
    C14N = "http://www.w3.org/TR/2001/REC-xml-c14n-20010315"
    # c14n feita sobre cópia isolada: o lxml às vezes insere xmlns="" ao canonicalizar um nó interno
    c14n = lambda el: etree.tostring(etree.fromstring(etree.tostring(el)), method="c14n")
    alvo = raiz.find(f".//*[@Id='{id_ref}']")
    digest = base64.b64encode(hashlib.sha1(c14n(alvo)).digest()).decode()
    sig = etree.SubElement(raiz, f"{{{DS}}}Signature", nsmap={None: DS})
    si = etree.SubElement(sig, f"{{{DS}}}SignedInfo")
    etree.SubElement(si, f"{{{DS}}}CanonicalizationMethod", Algorithm=C14N)
    etree.SubElement(si, f"{{{DS}}}SignatureMethod", Algorithm=DS + "rsa-sha1")
    ref = etree.SubElement(si, f"{{{DS}}}Reference", URI="#" + id_ref)
    trs = etree.SubElement(ref, f"{{{DS}}}Transforms")
    etree.SubElement(trs, f"{{{DS}}}Transform", Algorithm=DS + "enveloped-signature")
    etree.SubElement(trs, f"{{{DS}}}Transform", Algorithm=C14N)
    etree.SubElement(ref, f"{{{DS}}}DigestMethod", Algorithm=DS + "sha1")
    etree.SubElement(ref, f"{{{DS}}}DigestValue").text = digest
    valor = chave.sign(c14n(si), padding.PKCS1v15(), hashes.SHA1())
    etree.SubElement(sig, f"{{{DS}}}SignatureValue").text = base64.b64encode(valor).decode()
    ki = etree.SubElement(sig, f"{{{DS}}}KeyInfo")
    xd = etree.SubElement(ki, f"{{{DS}}}X509Data")
    etree.SubElement(xd, f"{{{DS}}}X509Certificate").text = base64.b64encode(cert.public_bytes(Encoding.DER)).decode()
    return b'<?xml version="1.0" encoding="UTF-8"?>\n' + etree.tostring(raiz, encoding="utf-8")


def _cliente(chave, cert, extras, d):
    cpath, kpath = os.path.join(d, "c.pem"), os.path.join(d, "k.pem")
    with open(cpath, "wb") as f:
        f.write(cert.public_bytes(Encoding.PEM) + b"".join(c.public_bytes(Encoding.PEM) for c in extras))
    with open(kpath, "wb") as f:
        f.write(chave.private_bytes(Encoding.PEM, PrivateFormat.PKCS8, NoEncryption()))
    return httpx.Client(cert=(cpath, kpath), timeout=90, http2=False)


def _json(r):
    try:
        return r.json()
    except Exception:
        return {"texto": r.text[:1000]}


def _ler_nfse(j):
    nx = gzip.decompress(base64.b64decode(j["nfseXmlGZipB64"])).decode("utf-8")
    m = re.search(r"<nNFSe>(\d+)</nNFSe>", nx)
    return nx, (m.group(1) if m else None)


def processar():
    """Monta, assina e envia a DPS. Devolve dict com ok, numero, chave, nfse_xml ou erro."""
    amb = env("NFSE_AMBIENTE", "restrita")
    chave, cert, extras, cnpj = carregar_certificado()
    raiz, id_dps = montar_dps(cnpj, amb)
    xml = assinar(raiz, id_dps, chave, cert)
    out = {"ambiente": amb, "idDps": id_dps}
    with tempfile.TemporaryDirectory() as d, _cliente(chave, cert, extras, d) as cli:
        corpo = {"dpsXmlGZipB64": base64.b64encode(gzip.compress(xml)).decode()}
        r = cli.post(URLS[amb] + "/nfse", json=corpo)
        j = _json(r)
        out["http"] = r.status_code
        if isinstance(j, dict) and j.get("nfseXmlGZipB64"):
            nx, num = _ler_nfse(j)
            out.update({"ok": True, "chave": j.get("chaveAcesso"), "numero": num, "nfse_xml": nx})
            return out
        # a DPS pode já ter virado nota (ex.: resposta perdida numa tentativa anterior): consulta pelo Id
        try:
            r2 = cli.get(URLS[amb] + "/dps/" + id_dps)
            ch = _json(r2).get("chaveAcesso") if r2.status_code == 200 else None
            if ch:
                r3 = cli.get(URLS[amb] + "/nfse/" + ch)
                j3 = _json(r3)
                if j3.get("nfseXmlGZipB64"):
                    nx, num = _ler_nfse(j3)
                    out.update({"ok": True, "chave": ch, "numero": num, "nfse_xml": nx, "recuperada": True})
                    return out
        except Exception:
            pass
    erros = j.get("erros") if isinstance(j, dict) else None
    txt = "; ".join(f"{e.get('Codigo') or e.get('codigo')}: {e.get('Descricao') or e.get('descricao')}" + (f" ({e.get('Complemento')})" if e.get('Complemento') else "") for e in (erros or []))
    out.update({"ok": False, "erro": txt or json.dumps(j, ensure_ascii=False)[:1500]})
    return out


def cancelar():
    """Registra o evento de cancelamento (e101101) da NFS-e indicada em NFSE_CHAVE."""
    amb = env("NFSE_AMBIENTE", "restrita")
    chave_nfse = re.sub(r"\D", "", env("NFSE_CHAVE", ""))
    codigo = env("NFSE_CANC_CODIGO", "1")
    motivo = (env("NFSE_CANC_MOTIVO", "") or "").strip()[:255]
    if len(chave_nfse) != 50:
        return {"ok": False, "erro": "Chave de acesso inválida."}
    if codigo not in ("1", "2", "9"):
        return {"ok": False, "erro": "Código de motivo inválido."}
    if len(motivo) < 15:
        return {"ok": False, "erro": "A justificativa precisa ter pelo menos 15 caracteres."}
    chave, cert, extras, cnpj = carregar_certificado()
    id_evt = "PRE" + chave_nfse + "101101"
    agora = datetime.now(timezone(timedelta(hours=-3))) - timedelta(minutes=1)
    raiz = etree.Element(f"{{{NS}}}pedRegEvento", nsmap={None: NS}, versao="1.01")
    inf = sub(raiz, "infPedReg"); inf.set("Id", id_evt)
    sub(inf, "tpAmb", "2" if amb == "restrita" else "1")
    sub(inf, "verAplic", VER_APLIC)
    sub(inf, "dhEvento", agora.strftime("%Y-%m-%dT%H:%M:%S-03:00"))
    sub(inf, "CNPJAutor", cnpj)
    sub(inf, "chNFSe", chave_nfse)
    ev = sub(inf, "e101101")
    sub(ev, "xDesc", "Cancelamento de NFS-e")
    sub(ev, "cMotivo", codigo)
    sub(ev, "xMotivo", motivo)
    xml = assinar_evento(raiz, id_evt, chave, cert)
    with tempfile.TemporaryDirectory() as d, _cliente(chave, cert, extras, d) as cli:
        corpo = {"pedidoRegistroEventoXmlGZipB64": base64.b64encode(gzip.compress(xml)).decode()}
        r = cli.post(URLS[amb] + "/nfse/" + chave_nfse + "/eventos", json=corpo)
        j = _json(r)
        if r.status_code >= 500 or (isinstance(j, dict) and "E0840" in json.dumps(j)):
            # a Sefin às vezes registra o evento e mesmo assim responde 500: confere se o cancelamento já consta
            try:
                rc = cli.get(URLS[amb] + "/nfse/" + chave_nfse + "/eventos/101101/1")
                jc = _json(rc)
                if rc.status_code == 200 and isinstance(jc, dict) and jc.get("eventos"):
                    return {"ok": True, "http": rc.status_code, "confirmado_por_consulta": True}
            except Exception:
                pass
    if r.status_code in (200, 201) and not (isinstance(j, dict) and (j.get("erro") or j.get("erros"))):
        return {"ok": True, "http": r.status_code}
    erros = (j.get("erros") or j.get("erro")) if isinstance(j, dict) else None
    if isinstance(erros, list):
        txt = "; ".join(f"{e.get('Codigo') or e.get('codigo')}: {e.get('Descricao') or e.get('descricao')}" + (f" ({e.get('Complemento') or e.get('complemento')})" if (e.get('Complemento') or e.get('complemento')) else "") for e in erros)
    else:
        txt = ""
    if not txt:
        txt = f"HTTP {r.status_code}: " + json.dumps(j, ensure_ascii=False)[:1500]
    return {"ok": False, "http": r.status_code, "erro": txt}


def main():
    out = processar()
    resumo = {k: v for k, v in out.items() if k != "nfse_xml"}
    print(json.dumps(resumo, ensure_ascii=False, indent=1))
    return 0 if out.get("ok") else 1


if __name__ == "__main__":
    sys.exit(main())
