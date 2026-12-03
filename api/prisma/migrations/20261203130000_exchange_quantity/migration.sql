-- Quantidade de unidades trocadas quando o item do pedido tem mais de uma
ALTER TABLE "OrderItem" ADD COLUMN "exchangeQuantity" INTEGER NOT NULL DEFAULT 0;
