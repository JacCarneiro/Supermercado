# Compras de Supermercado

App mobile-first (PWA instalável) para organizar compras por setores do supermercado.
**Backend:** Google Apps Script + Google Sheets · **Frontend:** HTML/CSS/JS puro, publicado no GitHub Pages.

```
apps-script/   código do backend (cole/suba no Apps Script)
docs/          o app (GitHub Pages serve esta pasta)
tools/         simulador local, testes e gerador de ícones
```

## Como funciona
- Tudo é guardado na sua planilha, em 8 abas: **Produtos, Categorias, Supermercados, Setores, Rotas, Listas, Itens, Histórico**.
- O app (GitHub Pages) conversa com o Apps Script por uma URL de Web App, protegida por um **token** que só você conhece.
- URL e token ficam salvos **só no aparelho** (tela "Conexão") — nada sensível vai para o GitHub.
- No mercado, as marcações funcionam sem sinal: ficam numa fila e sincronizam quando a internet volta.

## 1) Backend (Apps Script + Sheets)
1. Crie uma planilha no Google Sheets → **Extensões › Apps Script**.
2. Crie um arquivo para cada `.gs` de `apps-script/` (mesmos nomes) e substitua o conteúdo de `appsscript.json`
   (Configurações do projeto › "Mostrar arquivo de manifesto appsscript.json").
   Alternativa: `npm i -g @google/clasp`, `clasp login`, `clasp clone <scriptId>` e copie os arquivos.
3. Selecione a função **`setup`** e clique em **Executar** (autorize). Ela cria as abas, os setores/produtos iniciais
   e gera o token. **Copie o token** do log de execução.
4. **Implantar › Nova implantação › App da Web**: *Executar como:* você · *Quem tem acesso:* **Qualquer pessoa**.
   Copie a URL terminada em `/exec`.
5. Depois de alterar qualquer `.gs`, faça **Implantar › Gerenciar implantações › Editar › Nova versão**.

Opcional (leitura de cupom por foto/IA): em **Configurações do projeto › Propriedades do script**, crie
`ANTHROPIC_API_KEY` (e, se quiser, `CLAUDE_MODEL`).

## 2) Frontend (GitHub Pages)
1. Suba o projeto para um repositório no GitHub.
2. **Settings › Pages › Build and deployment**: *Source* = Deploy from a branch, *Branch* = `main`, pasta **`/docs`**.
3. Abra `https://SEU-USUARIO.github.io/NOME-DO-REPO/` no celular.
4. Na primeira abertura, cole a **URL do Web App** e o **token**.

## 3) Instalar no celular
- **Android (Chrome):** botão **Instalar** no Início (ou menu ⋮ › Instalar app).
- **iPhone (Safari):** Compartilhar › **Adicionar à Tela de Início**.

## Cupom fiscal (preços sem digitar)
Depois de **Finalizar compra**, importe o cupom:
- **QR Code:** o app lê o link da NFC-e e o Apps Script extrai itens e preços. A página da SEFAZ varia por estado:
  o parser de `Cupom.gs` (`PARSERS_HTML`) cobre o layout "Qtde / UN / Vl. Unit." — para outro layout, adicione um parser
  ou configure a IA, que serve de reserva. A leitura de QR pela câmera usa `BarcodeDetector` (Chrome/Android);
  no iPhone use "Colar link" ou "Fotografar".
- **Foto:** leitura por IA (requer `ANTHROPIC_API_KEY`).
- **Link/texto:** cole o link da nota ou o texto do cupom.

O app liga cada linha ao item da lista (e aprende o "apelido" do produto no cupom para as próximas vezes),
pede confirmação nas dúvidas, e grava preço pago + histórico. O último preço pago vira a estimativa da próxima lista.

## Desenvolvimento local (sem Google)
```bash
node tools/dev-server.js        # http://localhost:8080  — planilha simulada em memória
# na tela Conexão: URL http://localhost:8080/api  ·  token DEV
node tools/test-backend.js      # testa os .gs reais no Node
npm i playwright && node tools/test-e2e.js   # teste de ponta a ponta no navegador
node tools/make-icons.js        # regenera os ícones PNG a partir de docs/icons/icon.svg
```
Ao publicar mudanças no app, aumente `VERSION` em `docs/sw.js` para os aparelhos atualizarem.

## Segurança
O token protege a API: quem tiver a URL **e** o token acessa seus dados. Não publique o token no repositório.
Se vazar: apague a propriedade `API_TOKEN` e rode `setup()` de novo para gerar outro.
