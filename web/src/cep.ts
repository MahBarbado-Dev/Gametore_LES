import { splitStreetType } from './adminUtils';

export type CepAddress = {
  streetType: string;
  street: string;
  neighborhood: string;
  city: string;
  state: string;
};

type ViaCepResponse = {
  erro?: boolean | string;
  logradouro?: string;
  bairro?: string;
  localidade?: string;
  uf?: string;
};

/**
 * Consulta o CEP no ViaCEP (https://viacep.com.br), um serviço público e
 * gratuito que não exige chave. Retorna `null` quando o CEP não existe e lança
 * erro apenas em falhas de rede/serviço, para o formulário avisar o usuário.
 */
export async function lookupCep(cep: string): Promise<CepAddress | null> {
  const response = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
  if (!response.ok) throw new Error('Não foi possível consultar o CEP.');
  const data = (await response.json()) as ViaCepResponse;
  if (data.erro) return null;

  const { streetType, street } = splitStreetType(data.logradouro ?? '');
  return {
    streetType,
    street,
    neighborhood: data.bairro ?? '',
    city: data.localidade ?? '',
    state: data.uf ?? '',
  };
}
