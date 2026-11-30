-- ============================================================
-- Lockdown de políticas públicas (segurança)
--
-- 1) site_settings tinha USING (true) no SELECT público, o que
--    expunha a chave webhook_config (URL + segredo do CRM) para
--    qualquer pessoa com a chave anon.
-- 2) O INSERT anônimo em leads aceitava qualquer valor de coluna
--    (status='fechado', notes arbitrários), permitindo spam/forja.
-- 3) A política de UPDATE do keep_alive era desnecessária: o
--    GitHub Action já usa a service key.
-- ============================================================

-- ------------------------------------------------------------
-- 1. site_settings: leitura pública restrita às chaves que o
--    site realmente usa. webhook_config passa a ser só admin.
-- ------------------------------------------------------------
DROP POLICY IF EXISTS "Public can view site settings" ON public.site_settings;
DROP POLICY IF EXISTS "Editor can view settings" ON public.site_settings;

CREATE POLICY "Public can view public settings"
ON public.site_settings
FOR SELECT
TO anon, authenticated
USING (
  key = 'company'
  OR key LIKE 'tracking\_%'
);

-- Editores atualizam somente tracking (nunca webhook_config) e com
-- WITH CHECK — antes era USING (true) sem verificação da nova linha.
DROP POLICY IF EXISTS "Editor can update site settings" ON public.site_settings;

CREATE POLICY "Editor can update tracking settings"
ON public.site_settings
FOR UPDATE
TO authenticated
USING (
  has_role(auth.uid(), 'editor'::app_role)
  AND key LIKE 'tracking\_%'
)
WITH CHECK (
  has_role(auth.uid(), 'editor'::app_role)
  AND key LIKE 'tracking\_%'
);

-- ------------------------------------------------------------
-- 2. leads: anônimo só cria lead no estado inicial. O painel
--    (autenticado) mantém liberdade total de criação.
-- ------------------------------------------------------------
DROP POLICY IF EXISTS "Allow public inserts on leads" ON public.leads;

CREATE POLICY "Public can submit new leads"
ON public.leads
FOR INSERT
TO anon
WITH CHECK (
  status = 'novo'
  AND notes IS NULL
);

CREATE POLICY "Authenticated can create leads"
ON public.leads
FOR INSERT
TO authenticated
WITH CHECK (true);

-- ------------------------------------------------------------
-- 3. keep_alive: remove UPDATE anônimo (o workflow usa service key)
-- ------------------------------------------------------------
DROP POLICY IF EXISTS "Allow anonymous update for keep_alive" ON public.keep_alive;
