-- De qual anúncio nosso o lojista veio, só no cadastro feito pelo site. Vazio
-- (todas as lojas atuais) significa que nada da loja vai para a medição.
ALTER TABLE "stores" ADD COLUMN "adFbc" TEXT;
ALTER TABLE "stores" ADD COLUMN "adCampaign" TEXT;
