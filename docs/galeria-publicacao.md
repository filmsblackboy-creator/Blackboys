# Módulo de galerias — publicação

**Status: no ar.** Banco, RPCs, bucket privado e as duas Edge Functions já foram
aplicados no projeto `ibmojkhyyfizianmooez`, e o site publica a versão atual em
produção (`main` → Vercel). Este documento fica como referência para republicar
ou para configurar o Cloudflare R2.

## O que já está publicado

- Migração `supabase/migrations/20261207120000_gallery_system.sql`: tabelas
  `galleries`, `gallery_photos`, `gallery_favorites`, `gallery_access_attempts`,
  políticas de RLS, RPCs e o bucket privado `gallery-media`.
- Edge Function `gallery-public` (anônima, `verify_jwt = false`): resolve o
  álbum pelo link, valida senha/expiração, aplica rate limit e devolve URLs
  temporárias assinadas.
- Edge Function `gallery-media` (com JWT): assina uploads/leituras e apaga
  arquivos para admin/editor.

Verificação rápida feita no deploy: álbum público e privado abrem, senha errada
retorna `invalid_password`, sem senha retorna `password_required`, favoritos
gravam e listam, downloads originais respeitam a permissão do álbum.

## Republicar (quando mudar migração ou função)

```bash
npx supabase@3.5.0 login   # só na primeira vez na máquina
npm run deploy:galeria
```

O script equivale a:

```bash
npx supabase@3.5.0 link --project-ref ibmojkhyyfizianmooez
npx supabase@3.5.0 db push --yes
npx supabase@3.5.0 functions deploy gallery-public --no-verify-jwt --yes --remote=ibmojkhyyfizianmooez
npx supabase@3.5.0 functions deploy gallery-media --yes --remote=ibmojkhyyfizianmooez
```

- `gallery-public` **precisa** de `--no-verify-jwt`: é acessada por visitantes
  anônimos com link. Ela valida senha, expiração e rate limit por conta própria.
- `gallery-media` mantém a verificação de JWT (só admin/editor assina uploads).
- `--yes` evita a confirmação interativa em execuções automatizadas.

## Cloudflare R2 (opcional)

Sem estas variáveis o sistema usa o Supabase Storage privado automaticamente.

```bash
npx supabase@3.5.0 secrets set \
  R2_ACCOUNT_ID=... \
  R2_ACCESS_KEY_ID=... \
  R2_SECRET_ACCESS_KEY=... \
  R2_BUCKET=blackboy-gallery
```

## Verificação (2 minutos)

```bash
npm run build && npm test
```

1. `/admin` → entrar → `/admin/albuns`.
2. Criar álbum, enviar 2 fotos, definir capa, publicar.
3. Abrir `/galeria/<slug>`: capa fullscreen → "Acessar galeria" → grade.
4. Álbum privado: senha errada deve responder "Senha incorreta"; 12 tentativas
   em 15 minutos bloqueiam temporariamente (`rate_limited`).
5. Álbum com "download em resolução original" desligado: o ZIP deve baixar
   apenas a versão otimizada.

## Diagnóstico rápido

| Sintoma | Causa provável |
|---|---|
| Dashboard mostra "módulo ainda não ativo" | migração não aplicada (`npm run db:push`) |
| `/galeria/<slug>` retorna "Galeria temporariamente indisponível" | `gallery-public` não publicada |
| Upload falha só com R2 configurado | credenciais/`R2_BUCKET` incorretos |
| Upload falha sem R2 | bucket `gallery-media` ausente (migração) |
