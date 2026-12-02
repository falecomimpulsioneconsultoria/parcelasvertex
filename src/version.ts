export interface AppVersionInfo {
  version: string;
  releaseDate: string;
  buildNumber: string;
  notes: string[];
}

export const APP_VERSION: AppVersionInfo = {
  version: '1.3.0',
  releaseDate: '02/12/2026',
  buildNumber: '20261202.1',
  notes: [
    'Recálculo seletivo de comissões pela tabela base (Principal e Filhas): escolha recalcular apenas a parcela, dela em diante ou toda a cota.',
    'Busca interna por Cliente, PAC, Grupo/Cota e Vendedor dentro do PDF e busca global em todos os PDFs importados.',
    'Cadastro de % de imposto para empresas filhas com desconto sobre o valor total, novo cabeçalho executivo e nome personalizado no PDF de Recebimentos.'
  ]
};
