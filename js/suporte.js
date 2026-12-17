/* Conversa com o suporte, usada no painel pessoal e no ERP. */
const raiz = /\/ERP[23]?\//.test(window.location.pathname) ? "../" : "./";
const painel = `${raiz}painel-pessoal.html`;
let usuarioAtual = null;
let chamadoAtual = null;
let chamados = [];
let canalRealtime = null;
let esperaNexora = null;
let nexoraOcupada = false;

function icone(nome){
    const caminhos={
        chat:'<path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8A8.5 8.5 0 0 1 8.7 4a8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8z"/>',
        novo:'<path d="M12 5v14M5 12h14"/><circle cx="12" cy="12" r="9"/>',
        enviar:'<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
        mail:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
        arquivo:'<path d="m21.4 11.1-8.5 8.5a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5"/>',
        pessoa:'<circle cx="12" cy="8" r="4"/><path d="M5 21a7 7 0 0 1 14 0"/>',
        suporte:'<path d="M3 11a9 9 0 0 1 18 0v5a2 2 0 0 1-2 2h-2v-7h4M3 11v5a2 2 0 0 0 2 2h2v-7H3"/><path d="M8 21h8"/>',
        ok:'<path d="m5 12 4 4L19 6"/>',
        erro:'<circle cx="12" cy="12" r="9"/><path d="m15 9-6 6m0-6 6 6"/>',
        espera:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
        alerta:'<path d="m10.3 3.9-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3.1l-8-14a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4m0 4h.01"/>'
    };
    return `<svg class="support-icon" viewBox="0 0 24 24" aria-hidden="true">${caminhos[nome]||caminhos.chat}</svg>`;
}
function escapar(texto){
    return String(texto || "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#039;");
}
function dataBR(data){
    if(!data) return "";
    return new Date(data).toLocaleString("pt-BR");
}
function aviso(texto){
    const div = document.createElement("div");
    div.className="aviso";
    div.textContent=texto;
    document.body.appendChild(div);
    setTimeout(()=>div.remove(), 4000);
}
async function obterUsuario(){
    const { data, error } = await banco.auth.getUser();
    if(error || !data.user){ return null; }
    return data.user;
}
async function carregar(){
    usuarioAtual = await obterUsuario();
    if(!usuarioAtual){
        window.location.href=painel;
        return;
    }
    const { data, error } = await banco
        .from("solicitacoes_suporte")
        .select("id,usuario_id,nome,email,assunto,mensagem,status,lido_adm,data_criacao,data_atualizacao,fechado_em,avaliacao_atendimento")
        .eq("usuario_id", usuarioAtual.id)
        .order("data_criacao", { ascending:false });

    if(error){
        console.error(error);
        mostrarErro(error.message);
        return;
    }
    chamados = data || [];
    const aberto = chamados.find(chamado => chamado.status !== "resolvido");
    // Sem chamado aberto, o resolvido na última semana aparece para a pessoa avaliar.
    const paraAvaliar = chamados.find(chamado => faltaAvaliar(chamado) && Date.now() - new Date(chamado.fechado_em) < 7 * 864e5);
    if(aberto || paraAvaliar) abrirChamado((aberto || paraAvaliar).id);
    else mostrarCriar(false);
}

/* Lista à esquerda e conversa à direita, como na tela de Atendimento. */
const textosStatus = { pendente:"Pendente", atendimento:"Em atendimento", resolvido:"Resolvido" };

const faltaAvaliar = chamado => chamado.status === "resolvido" && !chamado.avaliacao_atendimento;

function montarArea(noCelularMostraDetalhe){
    const conteudo = document.getElementById("conteudo");
    if(!chamados.length){ conteudo.className="card-suporte"; conteudo.innerHTML=""; return conteudo; }
    conteudo.className = "card-suporte atendimento-area" + (noCelularMostraDetalhe ? " com-chamado" : "");
    if(!document.getElementById("detalheSuporte")){
        conteudo.innerHTML=`<section class="fila" id="filaSuporte" aria-label="Seus chamados"></section><section class="detalhe" id="detalheSuporte" aria-label="Chamado aberto"></section>`;
    }
    mostrarFila();
    const detalhe = document.getElementById("detalheSuporte");
    detalhe.innerHTML="";
    return detalhe;
}

function mostrarFila(){
    const fila = document.getElementById("filaSuporte");
    if(!fila) return;
    fila.replaceChildren();
    // Um chamado aberto por vez: o novo aparece quando o anterior foi resolvido.
    if(chamados.every(chamado => chamado.status === "resolvido")){
        const novo = document.createElement("button");
        novo.type="button";
        novo.className="novo-chamado";
        novo.innerHTML=icone("novo")+" Novo chamado";
        novo.addEventListener("click", () => mostrarCriar(true));
        fila.append(novo);
    }
    for(const chamado of chamados){
        const item = document.createElement("button");
        item.type="button";
        item.className="fila-item";
        if(chamado.id === chamadoAtual?.id) item.setAttribute("aria-current","true");
        item.innerHTML=`<strong>${escapar(chamado.assunto)}</strong><small>${escapar(dataBR(chamado.data_criacao))}</small><span class="status status-${escapar(chamado.status)}">${escapar(textosStatus[chamado.status] || "Pendente")}</span>${faltaAvaliar(chamado) ? `<span class="fila-avaliar">Avalie o atendimento</span>` : ""}`;
        item.addEventListener("click", () => abrirChamado(chamado.id));
        fila.append(item);
    }
}

function botaoLista(){
    return chamados.length ? `<button type="button" class="detalhe-voltar" onclick="document.getElementById('conteudo').classList.remove('com-chamado')">Voltar à lista</button>` : "";
}

function abrirChamado(id){
    chamadoAtual = chamados.find(chamado => chamado.id === id);
    mostrarChat();
    carregarMensagens();
    iniciarRealtime();
}

function mostrarCriar(noCelularMostraDetalhe){
    chamadoAtual = null;
    if(canalRealtime){ banco.removeChannel(canalRealtime); canalRealtime = null; }
    montarArea(noCelularMostraDetalhe).innerHTML=`${botaoLista()}
        <div class="criar-atendimento">
            <h2>${icone("novo")}Novo chamado</h2>
            <div class="form-grupo">
                <label for="assunto">Assunto</label>
                <input id="assunto" type="text" placeholder="Ex: Problema no relatório">
            </div>
            <div class="form-grupo">
                <label for="mensagemInicial">Mensagem</label>
                <textarea id="mensagemInicial" placeholder="Descreva o que aconteceu..." aria-describedby="usoDados"></textarea>
                <p id="usoDados" class="nota-dados">Usamos seu nome, e-mail e mensagem só para atender você. Não envie senhas nem documentos. A Nexora, nossa assistente com inteligência artificial, pode fazer o primeiro atendimento. <a href="${raiz}privacidade.html" target="_blank" rel="noopener">Privacidade</a></p>
            </div>
            <button id="btnCriar" class="btn-criar" onclick="criarAtendimento()">${icone("enviar")} Abrir Atendimento</button>
        </div>
    `;
}
async function criarAtendimento(){
    const assunto = document.getElementById("assunto").value.trim();
    const mensagem = document.getElementById("mensagemInicial").value.trim();
    const botao = document.getElementById("btnCriar");
    if(!assunto){ aviso("Informe o assunto."); return; }
    if(!mensagem){ aviso("Informe a mensagem."); return; }
    botao.disabled=true;
    botao.innerHTML=icone("espera")+" Criando...";
    const { data, error } = await banco
        .from("solicitacoes_suporte")
        .insert({
            usuario_id: usuarioAtual.id,
            nome: usuarioAtual.user_metadata?.nome || usuarioAtual.email,
            email: usuarioAtual.email,
            assunto: assunto,
            mensagem: mensagem,
            status: "pendente",
            lido_adm: false
        })
        .select()
        .single();
    if(error){
        console.error(error);
        aviso("Erro: " + error.message);
        botao.disabled=false;
        botao.innerHTML=icone("enviar")+" Abrir Atendimento";
        return;
    }
    chamados.unshift(data);
    aviso("Chamado aberto!");
    abrirChamado(data.id);
}
function mostrarChat(){
    const status = chamadoAtual.status || "pendente";
    const textoStatus = textosStatus[status] || "Pendente";
    // Uma atualização do chamado não apaga a mensagem que está sendo escrita.
    const anterior = document.getElementById("resposta");
    const rascunho = anterior?.dataset.chamado === chamadoAtual.id ? anterior.value : "";

    montarArea(true).innerHTML=`${botaoLista()}
        <div class="info-chamado">
            <div>
                <h2>${escapar(chamadoAtual.assunto)}</h2>
                <p>${icone("mail")} ${escapar(chamadoAtual.email)} • ${dataBR(chamadoAtual.data_criacao)}</p>
            </div>
            <span id="status" class="status status-${escapar(status)}">${escapar(textoStatus)}</span>
        </div>
        <div class="chat">
            <div id="mensagens" class="mensagens">${icone("espera")} Carregando...</div>
            ${status === "pendente" ? `<p id="nexoraAviso" class="nexora-aviso" hidden>A Nexora usa inteligência artificial e pode errar. Quando alguém da equipe assumir, ela para de responder.</p>` : ""}
            ${status !== "resolvido"
                ? `<div class="area-envio">
                    <label class="btn-arquivo" title="Anexar arquivo" aria-label="Anexar arquivo">${icone("arquivo")}<input id="arquivo" class="input-arquivo" type="file"></label>
                    <textarea id="resposta" aria-label="Mensagem" placeholder="Digite sua mensagem..."></textarea>
                    <button class="btn-enviar" id="btnEnviar" onclick="enviarMensagem()">${icone("enviar")} Enviar</button>
                   </div>`
                : `<div class="chamado-resolvido">${icone("ok")} Este atendimento foi resolvido.</div>${avaliacaoHTML()}`
            }
        </div>
    `;
    document.getElementById("avaliarForm")?.addEventListener("submit", avaliar);
    const campo = document.getElementById("resposta");
    if(campo){
        campo.dataset.chamado = chamadoAtual.id;
        campo.value = rascunho;
        campo.addEventListener("keydown", function(event){
            if(event.key==="Enter" && !event.shiftKey){
                event.preventDefault();
                enviarMensagem();
            }
        });
    }
    const arquivo = document.getElementById("arquivo");
    if(arquivo){ arquivo.addEventListener("change", enviarArquivo); }
}
/* Nota do cliente. O banco aceita uma por chamado resolvido, e só de quem abriu. */
function avaliacaoHTML(){
    if(chamadoAtual.avaliacao_atendimento) return `<p class="avaliar-feito">Você deu nota ${Number(chamadoAtual.avaliacao_atendimento)} de 5. Obrigado por avaliar.</p>`;
    const forma = "M12 21S3.5 15.7 3.5 9.6A4.7 4.7 0 0 1 12 6.7a4.7 4.7 0 0 1 8.5 2.9C20.5 15.7 12 21 12 21z";
    const onda = "M-24 0q3-1.6 6 0t6 0 6 0 6 0 6 0 6 0 6 0 6 0 6 0V26H-24z";
    const notas = [1,2,3,4,5].map(nota => `<label><input type="radio" name="nota" value="${nota}" required><span>${nota}</span></label>`).join("");
    return `<form id="avaliarForm" class="avaliar">
        <fieldset><legend>O que você achou do atendimento?</legend>
            <div class="opiniao-notas">${notas}</div>
            <p class="opiniao-escala"><span>Ruim</span><span>Muito bom</span></p>
            <svg class="coracao" viewBox="2 2.5 20 20" aria-hidden="true"><defs><clipPath id="avaliarForma"><path d="${forma}"/></clipPath></defs><path class="coracao-fundo" d="${forma}"/><g clip-path="url(#avaliarForma)"><g class="coracao-nivel"><path class="coracao-onda coracao-onda--atras" d="${onda}"/><path class="coracao-onda" d="${onda}"/></g></g><path class="coracao-linha" d="${forma}"/></svg>
        </fieldset>
        <label for="avaliarComentario">Quer contar mais? (opcional)</label>
        <textarea id="avaliarComentario" maxlength="1000"></textarea>
        <button class="opiniao-enviar" type="submit">Enviar avaliação</button>
        <p id="avaliarStatus" role="status"></p>
    </form>`;
}
async function avaliar(evento){
    evento.preventDefault();
    const formulario = evento.currentTarget;
    const botao = formulario.querySelector("button");
    const chamado = chamadoAtual;
    const nota = Number(new FormData(formulario).get("nota"));
    botao.disabled = true;
    const { error } = await banco.rpc("suporte_avaliar_atendimento", {
        p_chamado_id: chamado.id,
        p_nota: nota,
        p_comentario: document.getElementById("avaliarComentario").value.trim() || null
    });
    if(error){
        console.error("Avaliação não enviada:", error);
        formulario.querySelector("#avaliarStatus").textContent = "Não foi possível enviar sua avaliação. Tente de novo.";
        botao.disabled = false;
        return;
    }
    chamados = chamados.map(item => item.id === chamado.id ? { ...item, avaliacao_atendimento: nota } : item);
    aviso("Avaliação enviada. Obrigado!");
    if(chamadoAtual?.id !== chamado.id){ mostrarFila(); return; }
    chamadoAtual = chamados.find(item => item.id === chamado.id);
    mostrarChat();
    carregarMensagens();
}
async function carregarMensagens(){
    if(!chamadoAtual) return;
    const chamadoId = chamadoAtual.id;
    const area = document.getElementById("mensagens");
    if(!area) return;
    area.innerHTML="";
    adicionarMensagem({
        id:"original",
        chamado_id: chamadoAtual.id,
        mensagem: chamadoAtual.mensagem,
        remetente_tipo: "usuario",
        data_criacao: chamadoAtual.data_criacao
    });
    const { data, error } = await banco
        .from("suporte_mensagens")
        .select("*")
        .eq("chamado_id", chamadoAtual.id)
        .order("data_criacao", { ascending:true });
    // A pessoa pode ter aberto outro chamado enquanto este carregava.
    if(chamadoAtual?.id !== chamadoId) return;
    if(error){ console.error(error); return; }
    if(data){ data.forEach(adicionarMensagem); }
    rolarChat();
    agendarNexora(1);
}
function adicionarMensagem(msg){
    const area = document.getElementById("mensagens");
    if(!area) return;
    if(msg.id && area.querySelector(`[data-id="${msg.id}"]`)){ return; }
    const div = document.createElement("div");
    const ia = msg.remetente_tipo==="ia";
    const adm = msg.remetente_tipo==="adm" || ia;
    div.className = "mensagem " + (ia ? "adm ia" : adm ? "adm" : "usuario");
    if(ia && document.getElementById("nexoraAviso")) document.getElementById("nexoraAviso").hidden = false;
    if(msg.id){ div.dataset.id=msg.id; }
    div.innerHTML=`
        <span class="mensagem-texto">${escapar(String(msg.mensagem || "").replace(/\n[ \t]+/g, "\n").trim())}</span>
        <small>${icone(adm ? "suporte" : "pessoa")}${ia ? "Nexora (IA)" : adm ? "Suporte" : "Você"} • ${dataBR(msg.data_criacao)}</small>
    `;
    const anexo = window.botaoAnexoSuporte(msg);
    if(anexo) div.insertBefore(anexo, div.querySelector("small"));
    area.insertBefore(div, document.getElementById("nexoraEscrevendo"));
    rolarChat();
}

/* Primeiro atendimento da Nexora. O servidor decide se ela responde: na abertura do chamado
   e, passados 5 minutos sem a equipe, a cada mensagem. Quando alguém assume, ela para. */
function agendarNexora(segundos){
    clearTimeout(esperaNexora);
    if(!window.SmartInspectNexora || chamadoAtual?.status !== "pendente") return;
    const chamadoId = chamadoAtual.id;
    esperaNexora = setTimeout(() => chamarNexora(chamadoId), segundos * 1000);
}
async function chamarNexora(chamadoId){
    if(chamadoAtual?.id !== chamadoId || chamadoAtual.status !== "pendente") return;
    if(nexoraOcupada){ agendarNexora(3); return; }
    const area = document.getElementById("mensagens");
    const ultima = area.querySelector(".mensagem:last-of-type");
    const passouDoPrazo = Date.now() - new Date(chamadoAtual.data_criacao) >= 5 * 60 * 1000;
    if(!area.querySelector(".mensagem.ia") || (passouDoPrazo && ultima?.classList.contains("usuario"))){
        const escrevendo = document.createElement("p");
        escrevendo.id = "nexoraEscrevendo";
        escrevendo.className = "nexora-escrevendo";
        escrevendo.textContent = "Nexora está escrevendo…";
        area.append(escrevendo);
        rolarChat();
    }
    nexoraOcupada = true;
    let esperar = 0;
    try{
        const resultado = await window.SmartInspectNexora.request("suporte", "", { chamadoId });
        if(chamadoAtual?.id === chamadoId && resultado.mensagem) adicionarMensagem(resultado.mensagem);
        esperar = Number(resultado.esperar) || 0;
    }catch(erro){
        // Sem a Nexora, o chamado segue normalmente com a equipe.
        console.warn("A Nexora não respondeu ao chamado:", erro.message);
    }finally{
        nexoraOcupada = false;
        document.getElementById("nexoraEscrevendo")?.remove();
    }
    if(esperar && chamadoAtual?.id === chamadoId) agendarNexora(esperar + 1);
}
async function enviarMensagem(){
    if(!chamadoAtual) return;
    const campo = document.getElementById("resposta");
    const botao = document.getElementById("btnEnviar");
    const texto = campo.value.trim();
    if(!texto) return;
    botao.disabled=true;
    botao.innerHTML=icone("espera");
    const { data:enviada, error } = await banco
        .from("suporte_mensagens")
        .insert({
            chamado_id: chamadoAtual.id,
            remetente_tipo: "usuario",
            remetente_id: usuarioAtual.id,
            mensagem: texto,
            tipo: "texto"
        })
        .select("*")
        .single();
    if(error){
        console.error(error);
        aviso(error.message);
    }else{
        campo.value="";
        adicionarMensagem(enviada);
        agendarNexora(4);
    }
    botao.disabled=false;
    botao.innerHTML=icone("enviar")+" Enviar";
}
async function enviarArquivo(){
    const input = document.getElementById("arquivo");
    const arquivo = input?.files?.[0];
    if(!arquivo || !chamadoAtual) return;
    const nome = Date.now() + "_" + arquivo.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const caminho = chamadoAtual.id + "/" + nome;
    aviso("Enviando arquivo...");
    const { error } = await banco.storage.from("suporte").upload(caminho, arquivo);
    if(error){
        console.error(error);
        aviso(error.message);
        input.value="";
        return;
    }
    const { data:anexada, error:erroMensagem } = await banco
        .from("suporte_mensagens")
        .insert({
            chamado_id: chamadoAtual.id,
            remetente_tipo: "usuario",
            remetente_id: usuarioAtual.id,
            mensagem: arquivo.name,
            tipo: "arquivo",
            url: caminho
        })
        .select()
        .single();
    if(erroMensagem){
        console.error(erroMensagem);
        aviso("Erro ao salvar arquivo.");
        input.value="";
        return;
    }
    adicionarMensagem(anexada);
    aviso("Arquivo enviado!");
    input.value="";
}
function iniciarRealtime(){
    if(!chamadoAtual) return;
    if(canalRealtime){ banco.removeChannel(canalRealtime); }
    canalRealtime = banco
        .channel("usuario-atendimento-" + chamadoAtual.id)
        .on("postgres_changes", { event:"INSERT", schema:"public", table:"suporte_mensagens", filter: "chamado_id=eq." + chamadoAtual.id }, payload => {
            adicionarMensagem(payload.new);
            if(payload.new.remetente_tipo==="adm"){ clearTimeout(esperaNexora); aviso("Nova resposta do suporte!"); }
        })
        .on("postgres_changes", { event:"UPDATE", schema:"public", table:"solicitacoes_suporte", filter: "id=eq." + chamadoAtual.id }, payload => {
            chamados = chamados.map(chamado => chamado.id === payload.new.id ? { ...chamado, ...payload.new } : chamado);
            chamadoAtual = chamados.find(chamado => chamado.id === payload.new.id);
            mostrarChat();
            carregarMensagens();
        })
        .subscribe(status => { console.log("Realtime:", status); });
}
function rolarChat(){
    const area = document.getElementById("mensagens");
    if(!area) return;
    setTimeout(()=>{ area.scrollTop = area.scrollHeight; }, 50);
}
function mostrarErro(erro){
    const conteudo = document.getElementById("conteudo");
    conteudo.className="card-suporte";
    conteudo.innerHTML=`
        <div class="support-state support-state--error">
            ${icone("erro")} Não foi possível carregar o suporte.
            <br><br>
            ${escapar(erro)}
        </div>
    `;
}
async function sair(){
    if(canalRealtime){ await banco.removeChannel(canalRealtime); }
    await banco.auth.signOut();
    localStorage.removeItem("usuario");
    window.location.href = painel;
}
carregar();
