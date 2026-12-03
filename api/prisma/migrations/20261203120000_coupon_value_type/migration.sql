-- Cupons com valor fixo (VALOR) ou percentual (PORCENTAGEM)
ALTER TABLE "Coupon" ADD COLUMN "valueType" TEXT NOT NULL DEFAULT 'VALOR';
ALTER TABLE "Coupon" ADD COLUMN "percent" INTEGER;
