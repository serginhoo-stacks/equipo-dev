# SmartInspect

Site e painel do SmartInspect em HTML, CSS e JavaScript, com Supabase (banco, login e arquivos) e Cloudflare Workers (assistente Nexora).

## Pastas

- `*.html`: páginas públicas, acesso e painel pessoal. As públicas usam `css/site.css` e `js/site-ui.js`.
- `ERP/`: ambiente da empresa. Todas as páginas com menu exigem login (`js/sidebar.js`).
- `servidor/`: código do Worker da Nexora, com o prompt. Nunca vai para o site.
- `supabase/`: SQL para rodar no painel do Supabase e a função `hotmart-webhook`. A ordem está em `documentos-internos/hotmart-passo-a-passo.md`.
- `scripts/build.mjs`: gera a versão de produção.
- `documentos-internos/`: pendências, plano de vazamento e proteção. Fora do site e do repositório.

## Testar

```
python -m http.server 8123
```

Abra `http://localhost:8123`. A Nexora só responde ao domínio oficial, salvo se `ALLOWED_ORIGINS` incluir o endereço local.

## Publicar

```
node scripts/build.mjs
```

Publique somente a pasta `dist`. O Vercel já faz isso pelo `vercel.json`. O comando para se encontrar chave secreta ou source map.

## Logo

`imagens/simbolo.svg` é a versão para fundo escuro, `favicon.png` a da aba e `compartilhar.png` a das redes sociais. `logo.png` é igual ao favicon e só continua no ar porque e-mails podem apontar para ela.

## Dados da empresa

Razão social, CNPJ, endereço e contatos ficam só em `empresa.json`. O comando de publicação coloca esses dados no rodapé e nos documentos e avisa o que falta.

## Regras

- Nunca coloque chave `service_role` ou `sb_secret_` no site.
- Links enviados por e-mail usam `window.SMARTINSPECT_SITE_URL`, definido em `js/supabase.js`.
- Ao trocar ou incluir um fornecedor, atualize `fornecedores.html` e `privacidade.html`.
- Ao guardar algo novo no navegador, atualize `cookies.html`. Análise de audiência e publicidade só podem carregar depois do aceite (veja `js/cookies.js`).
