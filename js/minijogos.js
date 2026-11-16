(() => {
  "use strict";
  // Minigames da aba "Minigames": Escalação da época e Grade 3×3.
  // Usam a mesma base de jogadores (window.JOGADORES) e a configuração do site (window.SITE),
  // então valem para o Palpite Verde e para o Palpite Alvinegro.

  const J = window.JOGADORES;
  const SITE = window.SITE || {};
  const P = window.PalpiteCard;
  const $ = id => document.getElementById(id);
  if (!J || !$("painel-minis")) return;

  const CLUBE = SITE.clube || "Palmeiras";
  const ANO_ATUAL = 2026;
  const TEMPO_ESCALACAO = 120; // segundos
  const PALPITES_GRADE = 9;
  // contagem própria dos minigames: #1 = 16/11/2026, o dia em que foram lançados
  const INICIO_MINIS = Date.UTC(2026, 10, 16);
  const SEMENTE = (SITE.sementes?.facil || 1914) * 31 + (SITE.sementes?.lendas || 1951);

  const normalizar = s => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  const exibir = j => j.exibe || j.nome;
  const detalhes = j => j.nasceu ? `${j.pos} · ${j.nasceu}` : j.pos;
  const ultimo = j => j.ultimo ?? ANO_ATUAL;
  const porNome = new Map(J.map(j => [j.nome, j]));
  const chaveSite = k => (SITE.chave || "pv:") + k.replace(/^pv:/, "");
  const armazenamento = {
    ler(k, p) { try { const v = localStorage.getItem(chaveSite(k)); return v ? JSON.parse(v) : p; } catch { return p; } },
    gravar(k, v) { try { localStorage.setItem(chaveSite(k), JSON.stringify(v)); } catch { /* sem armazenamento */ } }
  };

  function numeroDoDia() {
    const [a, m, d] = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date()).split("-").map(Number);
    return Math.floor((Date.UTC(a, m - 1, d) - INICIO_MINIS) / 86400000) + 1;
  }
  function aleatorio(semente) { // mulberry32
    return () => {
      semente |= 0; semente = (semente + 0x6d2b79f5) | 0;
      let t = Math.imul(semente ^ (semente >>> 15), 1 | semente);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function embaralhar(lista, rnd) {
    const a = [...lista];
    for (let i = a.length - 1; i > 0; i--) { const k = Math.floor(rnd() * (i + 1)); [a[i], a[k]] = [a[k], a[i]]; }
    return a;
  }

  let avisoTimer;
  function retorno(id, texto, classe = "") {
    const el = $(id);
    el.textContent = texto;
    el.className = "camp-retorno" + (classe ? " " + classe : "");
    clearTimeout(avisoTimer);
  }

  // ---------------- busca com sugestões ----------------
  function autocompletar(campoId, listaId) {
    const campo = $(campoId), ul = $(listaId);
    let sug = [], sel = -1;
    function fechar() { ul.hidden = true; campo.setAttribute("aria-expanded", "false"); sug = []; sel = -1; }
    function marcar(i) {
      sel = i;
      [...ul.children].forEach((li, k) => li.setAttribute("aria-selected", k === i));
      ul.children[i]?.scrollIntoView({ block: "nearest" });
    }
    function atualizar() {
      const t = normalizar(campo.value);
      if (!t) return fechar();
      sug = J.map(j => ({ j, p: normalizar(exibir(j)).indexOf(t) }))
        .filter(x => x.p >= 0)
        .sort((a, b) => a.p - b.p || exibir(a.j).localeCompare(exibir(b.j), "pt"))
        .slice(0, 8).map(x => x.j);
      sel = sug.length ? 0 : -1;
      ul.replaceChildren(...sug.map((j, i) => {
        const li = document.createElement("li");
        li.setAttribute("role", "option");
        li.setAttribute("aria-selected", i === sel);
        li.innerHTML = "<span></span><small></small>";
        li.firstChild.textContent = exibir(j);
        li.lastChild.textContent = detalhes(j);
        li.addEventListener("mousedown", e => { e.preventDefault(); marcar(i); campo.form.requestSubmit(); });
        return li;
      }));
      if (!sug.length) {
        const li = document.createElement("li");
        li.textContent = "Nenhum jogador encontrado";
        li.style.cursor = "default";
        ul.append(li);
      }
      ul.hidden = false;
      campo.setAttribute("aria-expanded", "true");
    }
    campo.addEventListener("input", atualizar);
    campo.addEventListener("blur", () => setTimeout(fechar, 120));
    campo.addEventListener("keydown", e => {
      if (e.key === "ArrowDown" && sug.length) { e.preventDefault(); marcar((sel + 1) % sug.length); }
      else if (e.key === "ArrowUp" && sug.length) { e.preventDefault(); marcar((sel - 1 + sug.length) % sug.length); }
      else if (e.key === "Escape") fechar();
    });
    return {
      // jogador escolhido: o marcado na lista ou, sem lista, o nome digitado exato
      escolhido() {
        if (sel >= 0 && sug[sel]) return sug[sel];
        const t = normalizar(campo.value);
        const exatos = J.filter(j => normalizar(exibir(j)) === t);
        return exatos.length ? exatos.sort((a, b) => b.jogos - a.jogos)[0] : null;
      },
      limpar() { campo.value = ""; fechar(); }
    };
  }

  // ---------------- telas ----------------
  const TELAS = ["tela-inicio", "tela-jogo", "tela-campanha", "tela-escalacao", "tela-grade"];
  function mostrarTela(id) {
    TELAS.forEach(t => { if ($(t)) $(t).hidden = t !== id; });
    window.scrollTo(0, 0);
  }
  const escolha = { mini: armazenamento.ler("pv:mini:jogo", "escalacao"), modo: "dia" };
  if (!["escalacao", "grade"].includes(escolha.mini)) escolha.mini = "escalacao";

  function renderPainel() {
    document.querySelectorAll(".mini-jogo").forEach(b => b.setAttribute("aria-checked", b.dataset.mini === escolha.mini));
    document.querySelectorAll(".mini-modo").forEach(b => b.setAttribute("aria-checked", b.dataset.modo === escolha.modo));
    const dia = numeroDoDia();
    const e = armazenamento.ler("pv:mini:escalacao:dia", null);
    $("mini-status-escalacao").textContent = e && e.dia === dia && e.fim
      ? `Hoje (#${dia}): ${e.acertos.length} jogadores` : `Desafio #${dia} esperando por você`;
    const g = armazenamento.ler("pv:mini:grade:dia", null);
    $("mini-status-grade").textContent = g && g.dia === dia && g.fim
      ? `Hoje (#${dia}): ${g.casas.filter(Boolean).length} de 9 casas` : `Grade #${dia} esperando por você`;
  }

  function voltar() {
    pararRelogio();
    mostrarTela("tela-inicio");
    window.mostrarAba?.("minis");
  }

  // =====================================================================
  // ESCALAÇÃO DA ÉPOCA
  // =====================================================================
  // A base só guarda a primeira e a última temporada de cada jogador. Quem atuou em algum ano
  // entre elas é aceito; a lista do fim ("faltaram") só traz quem jogou com frequência no período
  // (média de 8+ jogos por temporada), para não listar quem estava fora do clube naquele ano.
  const atuou = (j, ano) => j.estreia <= ano && ano <= ultimo(j);
  const frequente = j => j.jogos / (ultimo(j) - j.estreia + 1) >= 8;
  const referencia = ano => J.filter(j => atuou(j, ano) && frequente(j)).sort((a, b) => b.jogos - a.jogos);
  const ANOS = [];
  for (let a = 1970; a <= ANO_ATUAL; a++) if (referencia(a).length >= 15) ANOS.push(a);
  const ORDEM_ANOS = embaralhar(ANOS, aleatorio(SEMENTE + 7));

  let esc = null; // { modo, dia, ano, acertos:[nome], erros, inicio, fim }
  let relogio = null;
  const buscaEsc = autocompletar("esc-campo", "esc-sugestoes");

  function pararRelogio() { clearInterval(relogio); relogio = null; }

  function comecarEscalacao(modo) {
    const dia = numeroDoDia();
    if (modo === "dia") {
      const salvo = armazenamento.ler("pv:mini:escalacao:dia", null);
      esc = salvo && salvo.dia === dia ? salvo
        : { modo, dia, ano: ORDEM_ANOS[(dia - 1 + ORDEM_ANOS.length) % ORDEM_ANOS.length], acertos: [], erros: 0, inicio: Date.now(), fim: false };
    } else {
      const anterior = esc?.ano;
      const opcoes = ANOS.filter(a => a !== anterior);
      esc = { modo, dia, ano: opcoes[Math.floor(Math.random() * opcoes.length)], acertos: [], erros: 0, inicio: Date.now(), fim: false };
    }
    mostrarTela("tela-escalacao");
    $("esc-chip").textContent = modo === "dia" ? `Escalação #${dia}` : "Escalação · Livre";
    retorno("esc-retorno", `Digite jogadores do ${CLUBE} que atuaram em ${esc.ano}.`);
    buscaEsc.limpar();
    salvarEsc();
    renderEsc();
    if (!esc.fim) {
      pararRelogio();
      relogio = setInterval(tique, 250);
      tique();
      $("esc-campo").focus();
    }
  }

  const restante = () => Math.max(0, TEMPO_ESCALACAO - Math.floor((Date.now() - esc.inicio) / 1000));
  function tique() {
    const s = restante();
    $("esc-tempo").textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
    $("esc-tempo").parentElement.classList.toggle("placar--alerta", s <= 15 && !esc.fim);
    if (s <= 0 && !esc.fim) encerrarEscalacao();
  }

  function salvarEsc() { if (esc.modo === "dia") armazenamento.gravar("pv:mini:escalacao:dia", esc); }

  function chutarEsc() {
    if (!esc || esc.fim) return;
    const j = buscaEsc.escolhido();
    buscaEsc.limpar();
    if (!j) return retorno("esc-retorno", "Escolha um jogador da lista.");
    if (esc.acertos.includes(j.nome)) return retorno("esc-retorno", `${exibir(j)} já está na sua lista.`);
    if (atuou(j, esc.ano)) {
      esc.acertos.push(j.nome);
      retorno("esc-retorno", `✓ ${exibir(j)}`, "camp-retorno--ok");
    } else {
      esc.erros++;
      const anos = j.estreia === ultimo(j) ? `${j.estreia}` : `${j.estreia} a ${j.ultimo ?? "hoje"}`;
      retorno("esc-retorno", `✗ ${exibir(j)} não jogou em ${esc.ano} (esteve no clube em ${anos}).`, "camp-retorno--erro");
    }
    salvarEsc();
    renderEsc();
  }

  function encerrarEscalacao() {
    esc.fim = true;
    pararRelogio();
    salvarEsc();
    if (esc.modo === "dia") {
      const st = armazenamento.ler("pv:mini:escalacao:stats", { jogos: 0, melhor: 0 });
      if (st.ultimoDia !== esc.dia) { st.jogos++; st.ultimoDia = esc.dia; }
      st.melhor = Math.max(st.melhor, esc.acertos.length);
      armazenamento.gravar("pv:mini:escalacao:stats", st);
    }
    tique();
    renderEsc();
    retorno("esc-retorno", "Fim do tempo!");
  }

  function chip(texto, classe) {
    const s = document.createElement("span");
    s.className = "mini-chip" + (classe ? " " + classe : "");
    s.textContent = texto;
    return s;
  }

  function renderEsc() {
    $("esc-ano").textContent = esc.ano;
    $("esc-acertos").textContent = esc.acertos.length;
    $("esc-erros").textContent = esc.erros;
    $("esc-campo").disabled = esc.fim;
    $("form-esc").hidden = esc.fim;
    const lista = $("esc-lista");
    const blocos = [];
    const meus = document.createElement("div");
    meus.className = "mini-grupo";
    meus.append(...esc.acertos.slice().reverse().map(n => chip(exibir(porNome.get(n)), "mini-chip--ok")));
    if (esc.acertos.length) blocos.push(titulo(`Sua escalação de ${esc.ano}`), meus);
    const fim = $("esc-fim");
    fim.hidden = !esc.fim;
    if (esc.fim) {
      const ref = referencia(esc.ano);
      const lembrados = ref.filter(j => esc.acertos.includes(j.nome)).length;
      const faltaram = ref.filter(j => !esc.acertos.includes(j.nome)).slice(0, 20);
      $("esc-fim-selo").textContent = esc.modo === "dia" ? `Escalação #${esc.dia}` : "Modo livre";
      $("esc-fim-titulo").textContent = `${esc.acertos.length} jogador${esc.acertos.length === 1 ? "" : "es"}`;
      $("esc-fim-texto").textContent = `Em ${esc.ano}: você lembrou ${lembrados} dos ${ref.length} que mais jogaram naquele ano`
        + (esc.erros ? `, com ${esc.erros} erro${esc.erros === 1 ? "" : "s"}.` : ", sem erros.");
      fim.querySelector("[data-mini-de-novo]").textContent = esc.modo === "dia" ? "Jogar no modo livre" : "Jogar de novo";
      if (faltaram.length) {
        const g = document.createElement("div");
        g.className = "mini-grupo";
        g.append(...faltaram.map(j => chip(`${exibir(j)} · ${j.jogos} jogos`, "mini-chip--faltou")));
        blocos.push(titulo("Quem mais jogou e ficou de fora"), g);
      }
    }
    lista.replaceChildren(...blocos);
  }

  function titulo(t) { const h = document.createElement("h3"); h.className = "mini-titulo"; h.textContent = t; return h; }

  // =====================================================================
  // GRADE 3×3
  // =====================================================================
  const NE = ["AL", "BA", "CE", "MA", "PB", "PE", "PI", "RN", "SE"];
  const CRITERIOS = [
    ...["Goleiro", "Lateral", "Zagueiro", "Meio-campo", "Atacante"].map(p => ({ id: "pos-" + p, tipo: "pos", rotulo: p, f: j => j.pos === p })),
    ...[1970, 1980, 1990, 2000, 2010, 2020].map(d => ({
      id: "dec-" + d, tipo: "epoca", rotulo: `Jogou nos anos ${d >= 2000 ? d : String(d).slice(2)}`,
      f: j => j.estreia <= d + 9 && ultimo(j) >= d
    })),
    { id: "ext", tipo: "origem", rotulo: "Estrangeiro", f: j => j.nasc === "EXT" },
    { id: "sp", tipo: "origem", rotulo: "Nasceu em SP", f: j => j.nasc === "SP" },
    { id: "rj", tipo: "origem", rotulo: "Nasceu no RJ", f: j => j.nasc === "RJ" },
    { id: "mg", tipo: "origem", rotulo: "Nasceu em MG", f: j => j.nasc === "MG" },
    { id: "sul", tipo: "origem", rotulo: "Nasceu no Sul", f: j => ["PR", "RS", "SC"].includes(j.nasc) },
    { id: "ne", tipo: "origem", rotulo: "Nasceu no Nordeste", f: j => NE.includes(j.nasc) },
    { id: "j100", tipo: "jogos", rotulo: "100+ jogos", f: j => j.jogos >= 100 },
    { id: "j250", tipo: "jogos", rotulo: "250+ jogos", f: j => j.jogos >= 250 },
    { id: "j-50", tipo: "jogos", rotulo: "Menos de 50 jogos", f: j => j.jogos < 50 },
    { id: "g10", tipo: "gols", rotulo: "10+ gols", f: j => j.gols >= 10 },
    { id: "g50", tipo: "gols", rotulo: "50+ gols", f: j => j.gols >= 50 },
    { id: "elenco", tipo: "elenco", rotulo: "No elenco atual", f: j => j.ultimo === null },
    { id: "uma", tipo: "elenco", rotulo: "Uma temporada só", f: j => j.estreia === ultimo(j) },
    { id: "n90", tipo: "nasceu", rotulo: "Nasceu nos anos 90", f: j => j.nasceu >= 1990 && j.nasceu <= 1999 },
    { id: "n70", tipo: "nasceu", rotulo: "Nasceu antes de 1970", f: j => j.nasceu && j.nasceu < 1970 }
  ];
  const POR_ID = new Map(CRITERIOS.map(c => [c.id, c]));
  // casas montadas só com jogadores de 1970 em diante (ainda vale responder com qualquer um)
  const MODERNOS = J.filter(j => ultimo(j) >= 1970);
  const validos = (r, c, lista = J) => lista.filter(j => r.f(j) && c.f(j));

  function gerarGrade(rnd) {
    for (let t = 0; t < 4000; t++) {
      const seis = embaralhar(CRITERIOS, rnd).slice(0, 6);
      const tipos = {};
      seis.forEach(c => { tipos[c.tipo] = (tipos[c.tipo] || 0) + 1; });
      if (Object.values(tipos).some(n => n > 2)) continue;
      const [linhas, colunas] = [seis.slice(0, 3), seis.slice(3)];
      let ok = true;
      for (const r of linhas) for (const c of colunas) {
        if (r.tipo === c.tipo || validos(r, c, MODERNOS).length < 3) { ok = false; break; }
      }
      if (ok) return { linhas: linhas.map(c => c.id), colunas: colunas.map(c => c.id) };
    }
    return { linhas: ["pos-Atacante", "pos-Meio-campo", "pos-Zagueiro"], colunas: ["dec-2010", "j100", "sp"] };
  }

  let grade = null; // { modo, dia, linhas, colunas, casas:[nome|null]x9, usados, erros, fim }
  let casaAtual = -1;
  const buscaGrade = autocompletar("grade-campo", "grade-sugestoes");

  function comecarGrade(modo) {
    const dia = numeroDoDia();
    if (modo === "dia") {
      const salvo = armazenamento.ler("pv:mini:grade:dia", null);
      grade = salvo && salvo.dia === dia ? salvo
        : { modo, dia, ...gerarGrade(aleatorio(SEMENTE * 13 + dia)), casas: Array(9).fill(null), usados: 0, erros: 0, fim: false };
    } else {
      grade = { modo, dia, ...gerarGrade(Math.random), casas: Array(9).fill(null), usados: 0, erros: 0, fim: false };
    }
    mostrarTela("tela-grade");
    $("grade-chip").textContent = modo === "dia" ? `Grade #${dia}` : "Grade · Livre";
    retorno("grade-retorno", grade.fim ? "" : "Toque numa casa para escolher o jogador.");
    salvarGrade();
    renderGrade();
  }

  function salvarGrade() { if (grade.modo === "dia") armazenamento.gravar("pv:mini:grade:dia", grade); }

  function abrirCasa(i) {
    if (grade.fim || grade.casas[i]) return;
    casaAtual = i;
    const r = POR_ID.get(grade.linhas[Math.floor(i / 3)]), c = POR_ID.get(grade.colunas[i % 3]);
    $("grade-casa-titulo").textContent = `${r.rotulo} + ${c.rotulo}`;
    $("grade-casa-sub").textContent = `Palpites restantes: ${PALPITES_GRADE - grade.usados}`;
    buscaGrade.limpar();
    $("modal-grade").showModal();
    $("grade-campo").focus();
  }

  function chutarGrade() {
    if (casaAtual < 0 || grade.fim) return;
    const j = buscaGrade.escolhido();
    if (!j) { $("grade-casa-sub").textContent = "Escolha um jogador da lista."; return; }
    if (grade.casas.includes(j.nome)) { $("grade-casa-sub").textContent = `${exibir(j)} já foi usado em outra casa.`; return; }
    const r = POR_ID.get(grade.linhas[Math.floor(casaAtual / 3)]), c = POR_ID.get(grade.colunas[casaAtual % 3]);
    grade.usados++;
    $("modal-grade").close();
    if (r.f(j) && c.f(j)) {
      grade.casas[casaAtual] = j.nome;
      retorno("grade-retorno", `✓ ${exibir(j)}`, "camp-retorno--ok");
    } else {
      grade.erros++;
      const falhou = [r, c].filter(k => !k.f(j)).map(k => `“${k.rotulo}”`).join(" nem ");
      retorno("grade-retorno", `✗ ${exibir(j)} não cumpre ${falhou}.`, "camp-retorno--erro");
    }
    casaAtual = -1;
    if (grade.casas.every(Boolean) || grade.usados >= PALPITES_GRADE) encerrarGrade();
    salvarGrade();
    renderGrade();
  }

  function encerrarGrade() {
    grade.fim = true;
    if (grade.modo === "dia") {
      const st = armazenamento.ler("pv:mini:grade:stats", { jogos: 0, completas: 0 });
      if (st.ultimoDia !== grade.dia) {
        st.jogos++; st.ultimoDia = grade.dia;
        if (grade.casas.every(Boolean)) st.completas++;
      }
      armazenamento.gravar("pv:mini:grade:stats", st);
    }
  }

  function renderGrade() {
    const acertos = grade.casas.filter(Boolean).length;
    $("grade-acertos").textContent = `${acertos}/9`;
    $("grade-palpites").textContent = PALPITES_GRADE - grade.usados;
    $("grade-erros").textContent = grade.erros;
    const g = $("grade");
    const celulas = [document.createElement("div")];
    celulas[0].className = "grade__canto";
    grade.colunas.forEach(id => celulas.push(rotuloGrade(POR_ID.get(id).rotulo)));
    for (let l = 0; l < 3; l++) {
      celulas.push(rotuloGrade(POR_ID.get(grade.linhas[l]).rotulo));
      for (let c = 0; c < 3; c++) {
        const i = l * 3 + c;
        const b = document.createElement("button");
        b.type = "button";
        b.className = "grade__casa";
        const nome = grade.casas[i];
        const possiveis = validos(POR_ID.get(grade.linhas[l]), POR_ID.get(grade.colunas[c]));
        if (nome) {
          b.classList.add("grade__casa--ok");
          b.innerHTML = "<b></b>";
          b.firstChild.textContent = exibir(porNome.get(nome));
        } else if (grade.fim) {
          b.classList.add("grade__casa--vazia");
          const ex = possiveis.sort((a, d) => d.jogos - a.jogos)[0];
          b.innerHTML = "<small></small>";
          b.firstChild.textContent = ex ? `ex.: ${exibir(ex)}` : "";
        } else {
          b.innerHTML = '<span aria-hidden="true">+</span>';
        }
        if (grade.fim) {
          const n = document.createElement("i");
          n.className = "grade__n";
          n.textContent = `${possiveis.length} possíve${possiveis.length === 1 ? "l" : "is"}`;
          b.append(n);
        }
        b.setAttribute("aria-label", `${POR_ID.get(grade.linhas[l]).rotulo} e ${POR_ID.get(grade.colunas[c]).rotulo}${nome ? ": " + exibir(porNome.get(nome)) : ""}`);
        b.disabled = grade.fim || !!nome;
        b.addEventListener("click", () => abrirCasa(i));
        celulas.push(b);
      }
    }
    g.replaceChildren(...celulas);
    const fim = $("grade-fim");
    fim.hidden = !grade.fim;
    if (grade.fim) {
      $("grade-fim-selo").textContent = grade.modo === "dia" ? `Grade #${grade.dia}` : "Modo livre";
      $("grade-fim-titulo").textContent = acertos === 9 ? "Grade completa!" : `${acertos} de 9 casas`;
      $("grade-fim-texto").textContent = `${grade.usados} palpite${grade.usados === 1 ? "" : "s"}, ${grade.erros} erro${grade.erros === 1 ? "" : "s"}. Cada casa mostra quantos jogadores da base serviam.`;
      fim.querySelector("[data-mini-de-novo]").textContent = grade.modo === "dia" ? "Jogar no modo livre" : "Jogar de novo";
    }
  }

  function rotuloGrade(t) { const d = document.createElement("div"); d.className = "grade__rotulo"; d.textContent = t; return d; }

  // =====================================================================
  // resultado: texto e card
  // =====================================================================
  const ENDERECO = P?.ENDERECO || SITE.endereco || location.href.split("?")[0];
  const telaAtual = () => !$("tela-grade").hidden ? "grade" : "escalacao";

  function textoResultado() {
    if (telaAtual() === "escalacao") {
      const ref = referencia(esc.ano);
      const lembrados = ref.filter(j => esc.acertos.includes(j.nome)).length;
      return `${SITE.jogo || "Palpite Verde"} · Escalação da época${esc.modo === "dia" ? ` #${esc.dia}` : ""}\n`
        + `📅 ${esc.ano}: ${esc.acertos.length} jogadores em 2 minutos (${lembrados} dos ${ref.length} que mais jogaram)\n${ENDERECO}`;
    }
    const linhas = [0, 1, 2].map(l => [0, 1, 2].map(c => grade.casas[l * 3 + c] ? "🟩" : "⬜").join("")).join("\n");
    return `${SITE.jogo || "Palpite Verde"} · Grade 3×3${grade.modo === "dia" ? ` #${grade.dia}` : ""}\n`
      + `${linhas}\n${grade.casas.filter(Boolean).length}/9 com ${grade.usados} palpites\n${ENDERECO}`;
  }

  async function copiar() {
    const id = telaAtual() === "grade" ? "grade-retorno" : "esc-retorno";
    try { await navigator.clipboard.writeText(textoResultado()); retorno(id, "Resultado copiado!"); }
    catch { retorno(id, "Não foi possível copiar."); }
  }

  function moldura(ctx, W, H, subtitulo) {
    const { COR, F_TEXTO } = P;
    ctx.fillStyle = COR.verde; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "rgba(255,255,255,.04)";
    for (let x = 72; x < W; x += 144) ctx.fillRect(x, 0, 72, H);
    P.desenharLogo(ctx, 56);
    ctx.font = `600 26px ${F_TEXTO}`; ctx.fillStyle = "rgba(255,255,255,.8)";
    ctx.fillText(subtitulo, 56, 152);
    ctx.fillStyle = COR.branco; P.retangulo(ctx, 56, 186, W - 112, H - 278, 28); ctx.fill();
    ctx.font = `500 22px ${F_TEXTO}`; ctx.fillStyle = "rgba(255,255,255,.75)"; ctx.textAlign = "center";
    ctx.fillText(`${SITE.jogo || "Palpite Verde"} · jogo de fã, sem ligação oficial com o clube`, W / 2, H - 38);
    ctx.textAlign = "left";
  }

  async function prepararFontes() {
    try { await Promise.all([document.fonts.load(`800 96px ${P.F_TITULO}`), document.fonts.load(`600 30px ${P.F_TEXTO}`)]); } catch { /* reserva */ }
  }

  async function cardEscalacao() {
    await prepararFontes();
    const { COR, F_TITULO, F_TEXTO } = P;
    const W = 1080, H = 1350, IX = 100, IW = W - 200;
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const ctx = cv.getContext("2d");
    moldura(ctx, W, H, `ESCALAÇÃO DA ÉPOCA${esc.modo === "dia" ? ` #${esc.dia}` : " · LIVRE"}`);
    let y = 250;
    ctx.fillStyle = COR.suave; ctx.font = `700 24px ${F_TEXTO}`;
    ctx.fillText(`QUEM JOGOU PELO ${CLUBE.toUpperCase()} EM`, IX, y);
    y += 112;
    ctx.font = `800 130px ${F_TITULO}`; ctx.fillStyle = COR.verde;
    ctx.fillText(String(esc.ano), IX, y);
    const ref = referencia(esc.ano);
    const lembrados = ref.filter(j => esc.acertos.includes(j.nome)).length;
    y += 34;
    ctx.fillStyle = COR.vivo; P.retangulo(ctx, IX, y, IW, 84, 18); ctx.fill();
    ctx.fillStyle = COR.branco; ctx.font = `800 50px ${F_TITULO}`;
    ctx.fillText(`${esc.acertos.length} JOGADORES EM 2 MINUTOS`, IX + 28, y + 60);
    y += 84 + 50;
    ctx.fillStyle = COR.suave; ctx.font = `700 22px ${F_TEXTO}`;
    ctx.fillText(`${lembrados} DOS ${ref.length} QUE MAIS JOGARAM · ${esc.erros} ERRO${esc.erros === 1 ? "" : "S"}`, IX, y);
    y += 26;
    // nomes em três colunas
    const nomes = esc.acertos.map(n => exibir(porNome.get(n)));
    const colunas = 3, larg = (IW - 2 * 20) / colunas, base = 1272 - 60;
    const linhasMax = Math.max(1, Math.floor((base - y) / 46));
    const mostrar = nomes.slice(0, colunas * linhasMax);
    mostrar.forEach((n, k) => {
      const col = k % colunas, lin = Math.floor(k / colunas); // preenche linha a linha
      const x = IX + col * (larg + 20), cy = y + lin * 46;
      ctx.fillStyle = COR.nevoa; P.retangulo(ctx, x, cy, larg, 38, 10); ctx.fill();
      const t = P.caber(ctx, n, larg - 24, 24, F_TEXTO, 600);
      ctx.font = `600 ${t}px ${F_TEXTO}`; ctx.fillStyle = COR.tinta;
      ctx.fillText(n, x + 12, cy + 27);
    });
    if (nomes.length > mostrar.length) {
      ctx.font = `600 22px ${F_TEXTO}`; ctx.fillStyle = COR.suave;
      ctx.fillText(`+ ${nomes.length - mostrar.length} jogadores`, IX, y + Math.ceil(mostrar.length / colunas) * 46 + 24);
    }
    if (!nomes.length) {
      ctx.font = `600 28px ${F_TEXTO}`; ctx.fillStyle = COR.suave;
      ctx.fillText("Nenhum jogador desta vez.", IX, y + 40);
    }
    return cv;
  }

  async function cardGrade() {
    await prepararFontes();
    const { COR, F_TITULO, F_TEXTO } = P;
    const W = 1080, H = 1350, IX = 100, IW = W - 200;
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const ctx = cv.getContext("2d");
    moldura(ctx, W, H, `GRADE 3×3${grade.modo === "dia" ? ` #${grade.dia}` : " · LIVRE"}`);
    const acertos = grade.casas.filter(Boolean).length;
    let y = 236;
    ctx.fillStyle = acertos === 9 ? COR.vivo : COR.longe; P.retangulo(ctx, IX, y, IW, 84, 18); ctx.fill();
    ctx.fillStyle = COR.branco; ctx.font = `800 50px ${F_TITULO}`;
    ctx.fillText(acertos === 9 ? `GRADE COMPLETA EM ${grade.usados} PALPITES` : `${acertos} DE 9 CASAS`, IX + 28, y + 60);
    y += 84 + 30;
    // grade: rótulos à esquerda (linhas) e no topo (colunas)
    const RL = 200, G = 10, CEL = Math.floor((IW - RL - 3 * G) / 3), TOPO = 92;
    const escrever = (texto, x, cy, largura, tam, peso, cor, alinhar = "center") => {
      ctx.fillStyle = cor; ctx.textAlign = alinhar;
      const palavras = texto.split(" "), linhas = [];
      let atual = "";
      ctx.font = `${peso} ${tam}px ${F_TEXTO}`;
      for (const p of palavras) {
        const teste = atual ? atual + " " + p : p;
        if (ctx.measureText(teste).width > largura && atual) { linhas.push(atual); atual = p; } else atual = teste;
      }
      linhas.push(atual);
      const alt = tam * 1.15;
      linhas.slice(0, 3).forEach((l, k) => ctx.fillText(l, x, cy - (linhas.length - 1) * alt / 2 + k * alt + tam * .35));
      ctx.textAlign = "left";
    };
    grade.colunas.forEach((id, c) => {
      const x = IX + RL + G + c * (CEL + G);
      escrever(POR_ID.get(id).rotulo.toUpperCase(), x + CEL / 2, y + TOPO / 2, CEL - 10, 22, 800, COR.verde);
    });
    for (let l = 0; l < 3; l++) {
      const cy = y + TOPO + G + l * (CEL + G);
      escrever(POR_ID.get(grade.linhas[l]).rotulo.toUpperCase(), IX + RL - 14, cy + CEL / 2, RL - 20, 22, 800, COR.verde, "right");
      for (let c = 0; c < 3; c++) {
        const i = l * 3 + c, x = IX + RL + G + c * (CEL + G);
        const nome = grade.casas[i];
        ctx.fillStyle = nome ? COR.vivo : COR.nevoa; P.retangulo(ctx, x, cy, CEL, CEL, 18); ctx.fill();
        if (nome) escrever(exibir(porNome.get(nome)), x + CEL / 2, cy + CEL / 2, CEL - 24, 28, 700, COR.branco);
        else escrever("—", x + CEL / 2, cy + CEL / 2, CEL - 24, 34, 700, COR.longe);
      }
    }
    return cv;
  }

  async function abrirCard(botao) {
    if (!P?.mostrar) return;
    botao.disabled = true;
    try {
      const grade3 = telaAtual() === "grade";
      const cv = grade3 ? await cardGrade() : await cardEscalacao();
      const dia = grade3 ? grade.dia : esc.dia, modo = grade3 ? grade.modo : esc.modo;
      const nome = `${SITE.arquivo || "palpite-verde"}-${grade3 ? "grade" : "escalacao-" + esc.ano}${modo === "dia" ? "-" + dia : ""}.png`;
      await P.mostrar(cv, nome, textoResultado());
    } catch {
      retorno(telaAtual() === "grade" ? "grade-retorno" : "esc-retorno", "Não foi possível criar o card.");
    } finally {
      botao.disabled = false;
    }
  }

  // ---------------- eventos ----------------
  document.querySelectorAll(".mini-jogo").forEach(b => b.addEventListener("click", () => {
    escolha.mini = b.dataset.mini; armazenamento.gravar("pv:mini:jogo", escolha.mini); renderPainel();
  }));
  document.querySelectorAll(".mini-modo").forEach(b => b.addEventListener("click", () => { escolha.modo = b.dataset.modo; renderPainel(); }));
  $("btn-jogar-mini").addEventListener("click", () => escolha.mini === "grade" ? comecarGrade(escolha.modo) : comecarEscalacao(escolha.modo));
  $("btn-ajuda-mini-inicio").addEventListener("click", () => $("modal-ajuda-mini").showModal());
  document.querySelectorAll("[data-mini-ajuda]").forEach(b => b.addEventListener("click", () => $("modal-ajuda-mini").showModal()));
  document.querySelectorAll("[data-mini-voltar]").forEach(b => b.addEventListener("click", voltar));
  document.querySelectorAll("[data-mini-de-novo]").forEach(b => b.addEventListener("click", () =>
    telaAtual() === "grade" ? comecarGrade("livre") : comecarEscalacao("livre")));
  document.querySelectorAll("[data-mini-card]").forEach(b => b.addEventListener("click", () => abrirCard(b)));
  document.querySelectorAll("[data-mini-copiar]").forEach(b => b.addEventListener("click", copiar));
  $("form-esc").addEventListener("submit", e => { e.preventDefault(); chutarEsc(); });
  $("form-grade").addEventListener("submit", e => { e.preventDefault(); chutarGrade(); });
  // ao voltar para a aba, o relógio da escalação do dia continua contando (o tempo não pausa)
  document.addEventListener("visibilitychange", () => { if (esc && !esc.fim && !$("tela-escalacao").hidden) tique(); });

  window.Minijogos = { renderPainel };
  renderPainel();
})();
