#!/usr/bin/env python3
"""
Completa os jogadores do Palmeiras com o Almanaque do Verdazzo (verdazzo.com.br).

Lê a lista de jogadores (jogos, gols, país) e a ficha de cada um (posição, estreia,
último jogo, nascimento). Quem ainda não está em js/jogadores.js entra ali e em
tools/jogadores_extras.json (assim o importar_wikipedia.py não perde os nomes).
Mesmas regras do importador: antes de 1970, só quem tem 100 jogos ou mais. Nome
parecido com alguém da base entra, mas fica em .cache-verdazzo/relatorio.json para
conferir; se for a mesma pessoa, inclua a ficha em MESMOS.

    python3 tools/importar_verdazzo.py
"""
import concurrent.futures
import datetime
import hashlib
import html
import json
import os
import re
import string
import time
import urllib.request

from importar_wikipedia import ANO_LENDAS, CAPITAIS, ESTADOS, JOGOS_MIN_LENDA, normal, posicao_texto

BASE = "https://www.verdazzo.com.br"
CACHE = ".cache-verdazzo"
SAIDA, EXTRAS = "js/jogadores.js", "tools/jogadores_extras.json"
COMUNS = set("da de do das dos e junior jr filho neto silva santos souza oliveira pereira "
             "jose joao carlos luis luiz antonio paulo".split())
# já estão na base com outro nome (conferido à mão no relatório de dúvidas)
MESMOS = {BASE + f"/jogadores/{s}/" for s in ("bianco-gambini", "jurandyr", "polozi")}


def baixar(url):
    arq = os.path.join(CACHE, hashlib.sha1(url.encode()).hexdigest() + ".html")
    if os.path.exists(arq):
        return open(arq, encoding="utf-8").read()
    for tentativa in range(5):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "PalpiteVerdeImporter/1.0"})
            with urllib.request.urlopen(req, timeout=60) as r:
                texto = r.read().decode("utf-8", "replace")
            break
        except OSError as e:
            if getattr(e, "code", None) == 404:  # ficha que a lista aponta e não existe
                texto = ""
                break
            if tentativa == 4:
                raise
            time.sleep(5 * (tentativa + 1))
    open(arq, "w", encoding="utf-8").write(texto)
    time.sleep(0.5)
    return texto


def limpo(t):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", t))).strip()


def listar():
    """url -> (nome, jogos, gols, país)"""
    res = {}
    # a paginação por jogos repete e pula nomes empatados; letra por letra pega todos
    for filtro in ["ordem_filtro=jogos"] + [f"alfabeto_filtro={letra}" for letra in string.ascii_uppercase]:
        pagina, ultima = 1, 1
        while pagina <= ultima:
            h = baixar(f"{BASE}/jogadores/?{filtro}&paged={pagina}")
            ultima = max([ultima] + [int(n) for n in re.findall(r"paged=(\d+)", h)])
            for linha in re.findall(r"<tr.*?</tr>", h, re.S):
                m = re.search(r'<a href="(%s/jogadores/[^"/]+/)">(.*?)</a>' % BASE, linha, re.S)
                if not m:
                    continue
                cel = [limpo(c) for c in re.findall(r"<td.*?</td>", re.sub(r"<!--.*?-->", "", linha, flags=re.S), re.S)]
                pais = re.search(r'bandeirinhas/[^>]*title\s*=\s*"([^"]+)"', linha)
                num = lambda v: int(v) if v.isdigit() else 0
                res[m.group(1)] = (limpo(m.group(2)), num(cel[3]), num(cel[-2]), pais.group(1) if pais else "Brasil")
            pagina += 1
    return res


def estado(texto):
    """UF de "nasceu em Marília (SP)" / "em São Paulo"; None se o texto não disser."""
    m = re.search(r"\b(?:nasceu|nascido|natural)\b[^.;]{0,90}", texto)
    if not m:
        return None
    sigla = re.search(r"(?:\(|-)(%s)\b" % "|".join(set(ESTADOS.values())), m.group(0))
    if sigla:
        return sigla.group(1)
    cidade = re.search(r"\b(?:em|no|na|de) (%s)\b(?! d[eo] )" % "|".join(sorted(CAPITAIS, key=len, reverse=True)),
                       m.group(0))
    return CAPITAIS[cidade.group(1)] if cidade else None


def ficha(url):
    h = baixar(url)

    def campo(rotulo):
        m = re.search(r"<strong>\s*%s\s*</strong>\s*<\s*/?\s*br\s*/?>(.*?)</p>" % rotulo, h, re.S)
        return limpo(m.group(1)) if m else ""

    ano = lambda v: int(m.group(1)) if (m := re.search(r"\d\d/\d\d/(\d{4})", v)) else None
    bio = limpo(h[h.find("single-dados-jogador"):h.find("Informe seu e-mail")])
    return {"uf": estado(bio), "pos": posicao_texto(campo("Posição")), "completo": campo("Nome Completo"),
            "nasceu": ano(campo("Nascimento")), "estreia": ano(campo("Estreia")),
            "ultimo": ano(campo("Último Jogo"))}


def palavras(*nomes):
    return {p for n in nomes for p in re.findall(r"[a-z]+", normal(re.sub(r"\(.*?\)", "", n or "")))
            if len(p) > 2 and p not in COMUNS}


def comparar(c, b):
    """"igual", "duvida" ou None: o candidato c é o jogador b da base?"""
    bu, cu = b["ultimo"] or 2026, c["ultimo"] or 2026
    cruza = c["estreia"] <= bu + 1 and b["estreia"] <= cu + 1
    apelidos = {normal(re.sub(r"\s*\(.*?\)", "", b.get(k) or "")) for k in ("nome", "exibe", "wiki")}
    if cruza and normal(c["nome"]) in apelidos:
        return "igual"
    if cruza and c["completo"] and normal(c["completo"]) in apelidos:
        return "igual"
    comum = palavras(c["nome"], c["completo"]) & palavras(b["nome"], b.get("wiki"))
    mesmos = abs(c["estreia"] - b["estreia"]) <= 1 and abs(cu - bu) <= 1 and \
        abs(c["jogos"] - b["jogos"]) <= max(3, 0.15 * c["jogos"])
    nascimento = c["nasceu"] and c["nasceu"] == b.get("nasceu")
    if (comum and (mesmos or (cruza and nascimento))) or (mesmos and nascimento and c["jogos"] >= 20):
        return "igual"
    return "duvida" if comum and cruza else None


def main():
    os.makedirs(CACHE, exist_ok=True)
    texto = open(SAIDA, encoding="utf-8").read()
    cabecalho, corpo = texto.split("window.JOGADORES = ", 1)
    base = json.loads(corpo.rstrip().rstrip(";"))
    elenco = set(re.findall(r"/jogadores/[a-z0-9-]+/", baixar(BASE + "/elenco/")))
    lista = listar()
    with concurrent.futures.ThreadPoolExecutor(3) as ex:
        fichas = dict(zip(lista, ex.map(ficha, lista)))

    novos, duvidas, sem_dado = [], [], []
    for url, (nome, jogos, gols, pais) in lista.items():
        f = fichas[url]
        c = {"nome": nome, "jogos": jogos, "gols": gols, **f}
        if not (f["estreia"] and jogos):
            sem_dado.append(f"{nome}: sem estreia ou jogos ({url})")
            continue
        c["ultimo"] = f["ultimo"] or f["estreia"]
        if c["ultimo"] >= 2026 and url[len(BASE):] in elenco:
            c["ultimo"] = None
        if (c["ultimo"] or 2026) < ANO_LENDAS and jogos < JOGOS_MIN_LENDA:
            continue
        iguais = {comparar(c, b) for b in base}
        if "igual" in iguais or url in MESMOS:
            continue
        if not f["pos"]:
            sem_dado.append(f"{nome}: sem posição ({url})")
            continue
        if "duvida" in iguais:
            duvidas.append(f"{nome} [{f['completo']}] {c['estreia']}–{c['ultimo']} {jogos}j ({url}) ~ " + "; ".join(
                f"{b['nome']} {b['estreia']}–{b['ultimo']} {b['jogos']}j" for b in base if comparar(c, b) == "duvida"))
        j = {"nome": nome, "pos": f["pos"], "estreia": c["estreia"], "ultimo": c["ultimo"], "jogos": jogos,
             "gols": gols, "nasc": f["uf"] if pais == "Brasil" else "EXT"}
        if f["nasceu"]:
            j["nasceu"] = f["nasceu"]
        if pais != "Brasil":
            j["pais"] = pais
        novos.append((j, url))

    with open(EXTRAS, encoding="utf-8") as arq:
        extras = json.load(arq)
    extras["jogadores"] += [{**j, "fonte": "Verdazzo: " + url} for j, url in novos]
    with open(EXTRAS, "w", encoding="utf-8") as arq:
        json.dump(extras, arq, ensure_ascii=False, indent=1)

    nomes = {b["nome"] for b in base}
    for j, _ in novos:
        if j["nome"] in nomes:  # homônimo: só o novo ganha o ano, os nomes já salvos não mudam
            j = {**j, "exibe": j["nome"], "nome": f'{j["nome"]} ({j["estreia"]})'}
        if j["nome"] not in nomes:
            nomes.add(j["nome"])
            base.append(j)
    base.sort(key=lambda j: j["nome"])
    hoje = datetime.date.today().isoformat()
    cabecalho = cabecalho.replace(" *\n * Campos", f" * Completada por tools/importar_verdazzo.py em {hoje}.\n *\n * Campos")
    linhas = ",\n  ".join(json.dumps(j, ensure_ascii=False) for j in base)
    with open(SAIDA, "w", encoding="utf-8") as arq:
        arq.write(f"{cabecalho}window.JOGADORES = [\n  {linhas}\n];\n")

    json.dump({"duvidas": duvidas, "sem_dado": sem_dado}, open(f"{CACHE}/relatorio.json", "w"),
              ensure_ascii=False, indent=1)
    print(f"{len(lista)} no Verdazzo, {len(novos)} novos, {len(duvidas)} dúvidas, {len(sem_dado)} sem dado")


if __name__ == "__main__":
    main()
