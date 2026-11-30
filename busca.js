"use strict";

// Busca de cidade no topo da tela, com sugestões enquanto a pessoa digita.
// Só lista cidades já analisadas. Setas escolhem, Enter abre, Esc fecha.
// Cada sugestão mostra onde fica a cidade ("Santos, SP"), porque há nomes repetidos
// em estados diferentes (ex.: "Bom Jesus" existe em vários estados).
(() => {
    const el = (id) => document.getElementById(id);
    let cidades = [];           // { id, nome, chave, pais }
    let sugestoes = [];         // cidades mostradas embaixo da busca
    let ativa = -1;             // sugestão destacada pelas setas
    let aoEscolher = () => {};  // função do app.js que abre a cidade

    // Sem acentos e em minúsculas: "sao" encontra "São Paulo".
    function normalizar(texto) {
        return String(texto).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
    }
    function escapar(texto) {
        return String(texto ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
    }

    // Onde fica a cidade: no Brasil, a sigla do estado ("SP"); nos outros países,
    // a província e o país ("Gironda, França"), ou só o país quando a província tem
    // o mesmo nome da cidade ("Paris, França"). O estado só é conhecido depois que os
    // contornos das cidades chegam (regioes.js); até lá aparece só o país.
    function local(cidade) {
        const regioes = window.RegioesMapa;
        const [paisId, estadoId] = regioes?.caminhoCidade(cidade.id) ?? [];
        const pais = (paisId && regioes.obter(paisId)?.nome) || cidade.pais || "";
        const estado = estadoId ? regioes.obter(estadoId) : null;
        if (estado?.sigla) return estado.sigla;
        if (estado?.nome && normalizar(estado.nome) !== cidade.chave) return pais ? `${estado.nome}, ${pais}` : estado.nome;
        return pais;
    }

    // Primeiro as cidades que COMEÇAM com o texto, depois as que o CONTÊM.
    // Nomes iguais ficam juntos, em ordem de estado (Bom Jesus, GO; Bom Jesus, PI…).
    function buscar(texto) {
        const termo = normalizar(texto);
        if (!termo) return [];
        const ordem = (a, b) => a.nome.localeCompare(b.nome, "pt-BR") || local(a).localeCompare(local(b), "pt-BR");
        const comecam = cidades.filter((cidade) => cidade.chave.startsWith(termo)).sort(ordem);
        const contem = cidades.filter((cidade) => !cidade.chave.startsWith(termo) && cidade.chave.includes(termo)).sort(ordem);
        return [...comecam, ...contem].slice(0, 8);
    }

    function desenhar() {
        const campo = el("busca");
        const lista = el("sugestoes");
        const aberta = campo.value.trim() !== "" && document.activeElement === campo;
        lista.hidden = !aberta;
        campo.setAttribute("aria-expanded", String(aberta));
        if (!aberta) { campo.removeAttribute("aria-activedescendant"); return; }
        if (!sugestoes.length) {
            lista.innerHTML = '<li class="sem-resultado">Nenhuma cidade analisada com esse nome</li>';
            return;
        }
        lista.innerHTML = sugestoes.map((cidade, i) => {
            // Cor e nota da cidade no mapa-múndi, vinculadas pelo ID.
            const nota = window.MapaMundo.notaECor(cidade.id);
            const selo = nota ? `<span class="nota"><i style="background:${nota.cor}"></i>${nota.texto}</span>` : "";
            const onde = local(cidade);
            const nome = `${escapar(cidade.nome)}${onde ? `<span class="local">, ${escapar(onde)}</span>` : ""}`;
            return `<li id="sugestao-${i}" role="option" aria-selected="${i === ativa}" data-indice="${i}"><span class="cidade">${nome}</span>${selo}</li>`;
        }).join("");
        if (ativa >= 0) campo.setAttribute("aria-activedescendant", `sugestao-${ativa}`);
    }

    function escolher(indice) {
        const cidade = sugestoes[indice];
        if (!cidade) return;
        el("busca").value = cidade.nome;
        sugestoes = [];
        el("busca").blur();
        aoEscolher(cidade.id);
    }

    window.Busca = {
        iniciar(funcaoAoEscolher) {
            aoEscolher = funcaoAoEscolher;
            const campo = el("busca");
            campo.addEventListener("input", () => {
                sugestoes = buscar(campo.value);
                ativa = sugestoes.length ? 0 : -1;
                desenhar();
            });
            campo.addEventListener("focus", () => { campo.select(); sugestoes = buscar(campo.value); desenhar(); });
            campo.addEventListener("blur", () => setTimeout(desenhar, 0));
            campo.addEventListener("keydown", (evento) => {
                if (evento.key === "ArrowDown" || evento.key === "ArrowUp") {
                    if (!sugestoes.length) return;
                    evento.preventDefault();
                    const passo = evento.key === "ArrowDown" ? 1 : -1;
                    ativa = (ativa + passo + sugestoes.length) % sugestoes.length;
                    desenhar();
                } else if (evento.key === "Enter") {
                    evento.preventDefault();
                    escolher(Math.max(0, ativa));
                } else if (evento.key === "Escape") {
                    campo.blur();
                }
            });
            // "mousedown" (e não "click") para escolher antes de o campo perder o foco.
            el("sugestoes").addEventListener("mousedown", (evento) => {
                const item = evento.target.closest("[data-indice]");
                if (!item) return;
                evento.preventDefault();
                escolher(Number(item.dataset.indice));
            });
        },
        // Lista de cidades analisadas (vem do resumo da API).
        atualizar(resumo) {
            cidades = resumo
                .map((item) => ({ id: String(item.city_id), nome: item.name, chave: normalizar(item.name), pais: item.country }))
                .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
        },
        // Os estados das cidades ficaram prontos: refaz a lista, se ela estiver aberta.
        redesenhar() {
            if (el("sugestoes").hidden) return;
            sugestoes = buscar(el("busca").value);
            ativa = sugestoes.length ? 0 : -1;
            desenhar();
        },
        // Mostra o nome da cidade aberta (ou limpa, ao voltar para o mundo).
        mostrarNome(nome) {
            el("busca").value = nome ?? "";
        },
    };
})();
