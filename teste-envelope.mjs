// Teste local do envelope cifrado e da assinatura de caso público.
// Não faz rede: não posta no envs.sh nem publica em broker nenhum.
// Uso: node teste-envelope.mjs
import { readFileSync } from "node:fs";
import vm from "node:vm";
import assert from "node:assert/strict";

const html = readFileSync(new URL("./index.html", import.meta.url), "utf8");
const m = html.match(/<script id="stalker-core">([\s\S]*?)<\/script>/);
assert.ok(m, "script stalker-core não encontrado no index.html");

const caixa = {
  module: { exports: {} },
  crypto: globalThis.crypto,
  TextEncoder, TextDecoder, btoa, atob,
  FormData: globalThis.FormData, Blob: globalThis.Blob,
  fetch: async () => { throw new Error("rede proibida neste teste"); },
  WebSocket: class { constructor() { throw new Error("rede proibida neste teste"); } },
  setTimeout, clearTimeout, setInterval, clearInterval, console
};
vm.createContext(caixa);
vm.runInContext(m[1], caixa);
const STALKER = caixa.module.exports;

assert.ok(STALKER.MODERACAO_PUB && STALKER.MODERACAO_PUB.ecdhPub && STALKER.MODERACAO_PUB.ecdsaPub,
  "moderação deve estar configurada com chaves públicas");
assert.ok(!JSON.stringify(STALKER.MODERACAO_PUB).includes("Priv"),
  "configuração pública não pode conter chave privada");
assert.equal(STALKER.TOPICO, "cadastro-stalker/v1");

// 1) Identidade da moderação (ECDH + ECDSA), como no bootstrap da página.
const moderacao = await STALKER.criarIdentidade("moderacao");
const configPublica = { nome: moderacao.nome, ecdhPub: moderacao.ecdhPub, ecdsaPub: moderacao.ecdsaPub };
assert.ok(STALKER.identidadeConfereConfig(moderacao, configPublica));
assert.ok(STALKER.trechoConfiguracao(moderacao).includes("MODERACAO_PUB"));
assert.ok(!STALKER.trechoConfiguracao(moderacao).includes(moderacao.ecdhPriv.d),
  "trecho público não pode conter chave privada");

// Backup: ida e volta, sem perder as chaves.
const restaurada = STALKER.decodificarBackup(STALKER.codificarBackup(moderacao));
assert.equal(restaurada.ecdhPriv.d, moderacao.ecdhPriv.d);
assert.equal(restaurada.ecdsaPriv.d, moderacao.ecdsaPriv.d);

// 2) Denúncia de exemplo cifrada com chave efêmera para a moderação.
const denuncia = {
  tipo: "denuncia",
  nomePerseguidor: "Nome Secreto Exemplo",
  personalidade: "controlador, não aceita o fim",
  relato: "Relato secreto de exemplo: apareceu na saída do trabalho.",
  relacao: "Ex-parceiro(a)", desdeQuando: "há 3 meses", frequencia: "Toda semana",
  risco: "Alto", boMedida: "Não fiz",
  comportamentos: ["vigia-casa", "vigia-redes", "abordou-publico"],
  ajudaPedida: ["juridico", "escuta"],
  cidade: "Cidade Exemplo", bairro: "Bairro Exemplo", autorizaLocal: true,
  contato: "contato-secreto@exemplo.invalid"
};
const envelope = await STALKER.cifrarEnvelope("denuncia", denuncia, configPublica);
assert.ok(STALKER.validarEnvelope(envelope));

// 3) O JSON público do envelope não contém nome/relato/contato em texto puro.
const publico = JSON.stringify(envelope);
for (const segredo of ["Nome Secreto", "Relato secreto", "contato-secreto", "controlador",
                       "Cidade Exemplo", "Bairro Exemplo", "vigia-casa", "juridico"]) {
  assert.ok(!publico.includes(segredo), "envelope vazou em texto puro: " + segredo);
}
assert.equal(JSON.stringify(Object.keys(envelope).sort()), JSON.stringify(
  ["app", "ct", "eph", "espelhos", "id", "iv", "tipo", "ts", "v"],
  "envelope público só pode ter metadados mínimos + ct"));

// 4) Moderação decifra com a chave privada e recupera o conteúdo exato.
const decifrado = await STALKER.decifrarEnvelope(envelope, moderacao);
assert.equal(JSON.stringify(decifrado), JSON.stringify(denuncia));

// Envelope adulterado (metadado trocado) não decifra: AAD amarra tipo/id/ts/eph.
await assert.rejects(STALKER.decifrarEnvelope({ ...envelope, tipo: "ajuda" }, moderacao));
await assert.rejects(STALKER.decifrarEnvelope({ ...envelope, ct: envelope.ct.slice(0, -4) + "AAAA" }, moderacao));

// Outra identidade não decifra.
const outra = await STALKER.criarIdentidade("moderacao");
await assert.rejects(STALKER.decifrarEnvelope(envelope, outra));

// Sem configuração pública, cifrar é recusado (formulário não envia nada).
await assert.rejects(STALKER.cifrarEnvelope("denuncia", denuncia, null), /não configurada/);

// 5) Oferta de ajuda também vai cifrada e decifra.
const ajuda = {
  tipo: "ajuda", nome: "Voluntária Exemplo", contato: "ajuda-secreta@exemplo.invalid",
  cidade: "Cidade Exemplo", bairro: "", tiposAjuda: ["transporte", "testemunha"],
  disponibilidade: "fins de semana", mensagem: "Posso acompanhar.", casoCodigo: "CASO-TESTE"
};
const envAjuda = await STALKER.cifrarEnvelope("ajuda", ajuda, configPublica);
assert.ok(!JSON.stringify(envAjuda).includes("ajuda-secreta"));
assert.equal(JSON.stringify(await STALKER.decifrarEnvelope(envAjuda, moderacao)), JSON.stringify(ajuda));

// 6) Caso público anonimizado assinado pela moderação: verifica e rejeita adulteração.
const caso = await STALKER.assinarCaso(moderacao, {
  codigo: "CASO-TESTE1",
  comportamentos: denuncia.comportamentos,
  ajudaPedida: denuncia.ajudaPedida,
  cidade: denuncia.cidade, bairro: denuncia.bairro
});
assert.ok(STALKER.validarCasoPublico(caso));
assert.equal(await STALKER.verificarCaso(caso, configPublica), true);
assert.equal(await STALKER.verificarCaso({ ...caso, cidade: "Outra Cidade" }, configPublica), false,
  "caso adulterado não pode verificar");
assert.equal(await STALKER.verificarCaso(caso, { nome: "moderacao", ecdhPub: outra.ecdhPub, ecdsaPub: outra.ecdsaPub }), false,
  "assinatura de outra chave não pode verificar");
assert.equal(await STALKER.verificarCaso(caso, null), false,
  "sem configuração pública, nenhum caso é exibido");
const casoPublicoJson = JSON.stringify(caso);
for (const segredo of ["Nome Secreto", "Relato secreto", "contato-secreto"]) {
  assert.ok(!casoPublicoJson.includes(segredo), "caso público vazou: " + segredo);
}

console.log("OK: envelope cifrado/decifrado, sem texto puro no JSON público,");
console.log("    backup ida-e-volta, caso público assinado/verificado e adulterações recusadas.");
