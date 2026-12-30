# Cadastro de Stalker

Site em português para a pessoa perseguida cadastrar o comportamento do perseguidor, pedir ajuda e ver casos públicos anonimizados — e para outras pessoas oferecerem ajuda com mediação da moderação.

Visual sombrio, cores escuras, ambiente de perseguição (rua à noite, névoa, roxo escuro e vermelho contido), título grande, contraste alto e celular primeiro. Botões **190**, **180** e **saída rápida** (botão ou tecla Esc para uma tela neutra) sempre visíveis.

> **Em perigo imediato, ligue 190. Violência contra a mulher: 180.**
> Este site não substitui boletim de ocorrência, medida protetiva nem atendimento de emergência.

Criado por **Julio Cesar Campos Machado** — [LinkedIn](https://www.linkedin.com/in/juliocamposmachado) · juliocamposmachado@gmail.com · WhatsApp público +55 11 97060-3441 · [Like Look Solutions](https://likelook.wixsite.com/solutions)

## Arquitetura — Paste-Database, mesma engenharia do SALVE

Sem servidor próprio e sem banco central. Um único `index.html` (HTML/CSS/JS puro, sem bibliotecas externas), hospedável no GitHub Pages.

- **Denúncia e oferta de ajuda nunca vão em texto puro.** No aparelho de quem envia, o conteúdo é cifrado num **envelope** para a chave pública da moderação: par efêmero **ECDH P-256** por envio + **HKDF-SHA256** + **AES-GCM-256**, com os metadados amarrados como dados autenticados (AAD). Só a moderação, com a chave privada no navegador dela, decifra.
- **Registro público do envelope** tem só metadados mínimos: `v`, `app`, `tipo` (`denuncia`/`ajuda`), `id`, `ts`, chave efêmera pública (`eph`), `iv`, `ct` (conteúdo cifrado) e `espelhos`. Nome, relato, contato, cidade e comportamentos ficam dentro do `ct`.
- **Espelho:** cada registro é espelhado em paste público no **envs.sh** (padrão SALVE: `FormData` com o JSON do registro já cifrado/assinado).
- **Índice/feed:** brokers MQTT públicos retained — `wss://test.mosquitto.org:8081/mqtt` e `wss://broker.emqx.io:8084/mqtt` — **1 tópico retido por registro**: `cadastro-stalker/v1/<tipo>/<id>`, com cliente MQTT 3.1.1 mínimo sobre WebSocket, sem biblioteca.
- **Caso público:** a moderação revisa a denúncia decifrada e, se decidir publicar, gera um registro `caso-publico` **anonimizado** (código, comportamentos marcados, ajuda pedida e cidade/bairro genéricos **só se a vítima autorizou**) **assinado com ECDSA P-256**. A página só exibe caso cuja assinatura verifica com a chave pública configurada no código. Nome da vítima, nome do perseguidor, contato, personalidade e relato nunca entram no caso público.
- **Validação:** limites de tamanho em todos os campos, listas fechadas de comportamentos/tipos de ajuda, registros malformados ou com assinatura inválida são recusados e todo texto exibido é escapado.

### Formulário de denúncia

Nome do perseguidor opcional, descrição da personalidade, relato opcional, relação, desde quando, frequência, risco percebido, boletim de ocorrência/medida protetiva, cidade/bairro genéricos opcionais com autorização separada de exibição e contato opcional privado. Comportamentos em caixas de seleção agrupadas:

- **Vigilância:** vigia a casa, vigia redes sociais, segue no trajeto, aparece no trabalho/escola, contas falsas, rastreia localização.
- **Contato indesejado:** mensagens repetidas, ligações, presentes indesejados, abordou em público, espera na saída.
- **Intimidação:** ameaças, chantagem, difamação, danificou bens, ameaça familiares.
- **Controle:** ciúme/controlador, não aceita o fim, isolava a vítima.
- **Escalada:** aumentou a frequência, sabe a rotina, acesso a senhas.

### Oferta de ajuda

Por tipo — escuta e acompanhamento, orientação jurídica, apoio psicológico, transporte, abrigo temporário, segurança digital, testemunha — com contato privado cifrado e mediação da moderação. Dá para oferecer ajuda num caso público específico pelo botão do card.

## Setup da moderação em 2 passos

O código nasce com `const MODERACAO_PUB = null;`. **Enquanto for `null`, os formulários mostram que a moderação ainda está sendo ativada e não enviam nada** — por segurança, nada sai sem chave pública configurada.

1. **Gerar a identidade e guardar o backup.** Abrir o site (local ou já no Pages), aba **Moderação** → **Gerar identidade de moderação**. A identidade (ECDH + ECDSA, nome `moderacao`) é criada no navegador e a chave privada fica só no `localStorage` daquele aparelho. Guardar o **código de backup** (base64 do JSON da identidade, padrão SALVE) fora do aparelho, em lugar seguro — **nunca** em repositório, conversa pública ou rede social. Sem backup e sem o aparelho, os envelopes não podem ser decifrados.
2. **Configurar a chave pública e republicar.** Na mesma aba, copiar o **trecho público** (`ecdhPub` + `ecdsaPub`) e enviar ao Muse para commitar no lugar do `MODERACAO_PUB = null` no `index.html`. Depois do commit e da publicação no Pages, conferir: os avisos de “moderação sendo ativada” somem, os formulários habilitam, um envio de teste aparece na aba Moderação para decifrar e um caso publicado aparece na lista pública com assinatura verificada.

Para usar outro aparelho: aba **Moderação** → **Importar código de backup**. A página avisa se a identidade importada não conferir com a configuração pública do site.

## Como publicar no GitHub Pages

1. Criar/usar o repositório público do projeto na conta do Julio e subir `index.html`, `README.md` e `teste-envelope.mjs` na raiz da branch principal.
2. No repositório: **Settings → Pages → Build and deployment → Source: Deploy from a branch**, branch principal, pasta `/ (root)`. Salvar.
3. Aguardar o build e abrir a URL do Pages para conferir no celular: título, botões 190/180/saída rápida, abas e rodapé.
4. Só divulgar depois do setup da moderação (passos acima) e de um envio de teste decifrado com sucesso. Antes disso, a página abre, mas os formulários não enviam — é o comportamento seguro esperado.

A arte de divulgação fica fora deste pacote (binário não vai no push); ela acompanha o projeto separadamente.

## Teste

```bash
node teste-envelope.mjs
```

O teste roda só local (WebCrypto do Node, rede proibida no próprio teste): gera identidade de moderação, cifra uma denúncia de exemplo com chave efêmera, confirma que o JSON público do envelope não contém nome/relato/contato/cidade/comportamentos em texto puro, decifra com a chave privada, confere backup ida-e-volta, assina e verifica um caso público e confirma que adulterações e chaves erradas são recusadas.

## Limites honestos

- **Não é emergência nem boletim de ocorrência.** Perigo imediato é 190; violência contra a mulher, 180; o caminho formal é delegacia/Defensoria e medida protetiva quando cabível.
- **Metadados são visíveis.** Quem observa os brokers/espelhos vê que um registro do tipo denúncia/ajuda/caso foi publicado e quando — não vê o conteúdo cifrado. Os serviços públicos (brokers, envs.sh) também veem o IP de quem envia; isto não é uma rede de anonimato.
- **Exclusão não é garantida.** Paste público cifrado e tópico retido podem continuar existindo mesmo se a página sair do ar. Por isso o conteúdo sensível vai cifrado e a página pede para não escrever endereço exato, CPF, placa ou senhas.
- **Brokers públicos são abertos.** Qualquer pessoa pode publicar nos tópicos, tentar spam ou sobrescrever um tópico retido. A assinatura protege a autenticidade dos casos públicos (só a moderação assina), e o espelho no envs.sh guarda cópia do registro; ainda assim, disponibilidade não é garantida e registros podem se perder.
- **Assinatura não é prova de verdade.** Ela prova que a moderação publicou aquele caso anonimizado, não que cada fato relatado foi comprovado. A revisão humana antes de publicar é parte do processo.
- **A chave privada é o ponto crítico.** Quem tiver o código de backup ou acesso ao navegador da moderação lê todas as denúncias e pode assinar casos. Guardar o backup offline, usar aparelho confiável e nunca colar a chave privada em conversa ou repositório.
- **Contato só se for seguro.** Se o perseguidor acessa o aparelho ou as contas da vítima, deixar contato pode aumentar o risco; a página avisa, mas a decisão é de quem envia.
