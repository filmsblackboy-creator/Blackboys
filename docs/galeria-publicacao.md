# Módulo de galerias — publicação

Guia curto para colocar o sistema de galerias no ar. O código já está na branch
`feature/gallery-system`; falta apenas aplicar banco e publicar as Edge Functions.

## Pré-requisitos

1. Supabase CLI autenticado (só uma vez):
   ```bash
   npx supabase@3.5.0 login
   ```
   Gera um access token e guarda localmente.
2. Acesso ao projeto `ibmojkhyyfizianmooez` (role Owner ou Developer).

## Publicação em um comando

```bash
npm run deploy:galeria
```

Equivale a:

```bash
npx supabase@3.5.0 link --project-ref ibmojkhyyfizianmooez
npx supabase@3.5.0 db push
npx supabase@3.5.0 functions deploy gallery-public --no-verify-jwt
npx supabase@3.5.0 functions deploy gallery-media
```

- `db push` aplica `supabase/migrations/20261207120000_gallery_system.sql`
  (tabelas, RLS, RPCs, bucket privado `gallery-media`).
- `gallery-public` **precisa** de `--no-verify-jwt`: é acessada por visitantes
  anônimos com link. Ela valida senha, expiração e rate limit por conta própria.
- `gallery-media` mantém a verificação de JWT (só admin/editor assina uploads).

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

1. `/admin/login` → entrar → `/admin/albuns`.
2. Criar álbum, enviar 2 fotos, definir capa, publicar.
3. Abrir `/galeria/<slug>`: capa fullscreen → "Acessar galeria" → grade.
4. Álbum privado: senha errada deve responder "Senha incorreta"; 6 tentativas
   seguidas devem bloquear temporariamente (`rate_limited`).
5. Álbum com "download em resolução original" desligado: o ZIP deve baixar
   apenas a versão otimizada.

## Diagnóstico rápido

| Sintoma | Causa provável |
|---|---|
| Dashboard mostra "módulo ainda não ativo" | migração não aplicada |
| `/galeria/<slug>` retorna "Galeria temporariamente indisponível" | `gallery-public` não publicada |
| Upload falha só com R2 configurado | credenciais/`R2_BUCKET` incorretos |
| Upload falha sem R2 | bucket `gallery-media` ausente (migração) |

As duas primeiras já foram confirmadas como pendentes no projeto
`ibmojkhyyfizianmooez` (tabela e função ainda não existem).
