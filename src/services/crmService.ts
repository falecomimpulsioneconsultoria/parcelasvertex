import { supabase } from '../utils/supabase';
import { formatarData, formatarMoeda, obterStatusEfetivo } from '../utils/formatters';
import type {
  Cliente,
  CrmAgendamento,
  CrmAutomacaoFilaItem,
  CrmEtapaFunil,
  CrmGatilhoRegua,
  CrmIntegracaoAtendeCon,
  CrmInteracao,
  CrmOportunidade,
  CrmPrioridadeTarefa,
  CrmRegraAutomacao,
  CrmReguaDisparo,
  CrmTarefa,
  LancamentoVenda,
} from '../types';

const LS_ETAPAS = 'apex_crm_etapas';
const LS_OPORTUNIDADES = 'apex_crm_oportunidades';
const LS_INTERACOES = 'apex_crm_interacoes';
const LS_TAREFAS = 'apex_crm_tarefas';
const LS_REGUA_REGRAS = 'apex_crm_regua_regras';
const LS_REGUA_DISPAROS = 'apex_crm_regua_disparos';
const LS_AGENDAMENTOS = 'apex_crm_agendamentos';
const LS_INTEGRACAO_ATENDECON = 'apex_crm_integracao_atendecon';
const LS_AUTOMACAO_FILA = 'apex_crm_automacao_fila';

export const REGRAS_REGUA_PADRAO: Array<Omit<CrmRegraAutomacao, 'id' | 'empresaId' | 'createdAt' | 'updatedAt'>> = [
  {
    codigo: 'lembrete_d3',
    nome: 'Lembrete Preventivo (D-3)',
    gatilho: 'parcela_vencer_3d',
    ativo: true,
    canal: 'whatsapp',
    escopo: 'pos_venda',
    delayDias: 0,
    modoEnvio: 'manual',
    templateMensagem:
      'Olá {cliente}! Passando para lembrar que a parcela do seu consórcio (PAC {pac}, {administradora}) no valor de {valor_parcela} vence em {vencimento}. Qualquer dúvida, estou à disposição! — {vendedor}',
  },
  {
    codigo: 'cobranca_d1',
    nome: 'Aviso de Atraso Inicial (D+1 a D+6)',
    gatilho: 'parcela_vencida_1d',
    ativo: true,
    canal: 'ambos',
    escopo: 'pos_venda',
    delayDias: 1,
    modoEnvio: 'manual',
    templateMensagem:
      'Olá {cliente}, tudo bem? Notamos que a parcela do seu consórcio (PAC {pac}, vencimento {vencimento}, valor {valor_parcela}) consta em aberto. Precisa da 2ª via do boleto para regularizar sem perder a assembleia? — {vendedor}',
  },
  {
    codigo: 'cobranca_d7',
    nome: 'Resgate Crítico de Atraso (D+7+)',
    gatilho: 'parcela_vencida_7d',
    ativo: true,
    canal: 'ambos',
    escopo: 'pos_venda',
    delayDias: 7,
    modoEnvio: 'manual',
    templateMensagem:
      'Olá {cliente}! Sua cota do consórcio PAC {pac} ({valor_parcela}, vencida em {vencimento}) está com atraso acima de 7 dias e corre risco de cancelamento. Vamos conversar agora para manter seus benefícios? — {vendedor}',
  },
  {
    codigo: 'alerta_vai_atrasar',
    nome: 'Acompanhamento Pós-Venda: Vai Atrasar',
    gatilho: 'status_vai_atrasar',
    ativo: true,
    canal: 'ambos',
    escopo: 'pos_venda',
    delayDias: 0,
    modoEnvio: 'manual',
    templateMensagem:
      'Olá {cliente}, conforme combinamos no acompanhamento da sua cota PAC {pac}, sigo à disposição para ajudar na melhor data/opção de pagamento da parcela ({valor_parcela}). Conte comigo! — {vendedor}',
  },
  {
    codigo: 'alerta_vai_cancelar',
    nome: 'Retenção Urgente: Risco de Cancelamento',
    gatilho: 'status_vai_cancelar',
    ativo: true,
    canal: 'ambos',
    escopo: 'pos_venda',
    delayDias: 0,
    modoEnvio: 'manual',
    templateMensagem:
      'Olá {cliente}, antes de qualquer decisão sobre a sua cota PAC {pac}, gostaria de apresentar uma alternativa de redução ou transferência para que você não perca o valor já investido. Podemos falar 5 minutos hoje? — {vendedor}',
  },
];

export const REGRAS_FUNIL_PADRAO: Array<Omit<CrmRegraAutomacao, 'id' | 'empresaId' | 'createdAt' | 'updatedAt'>> = [
  {
    codigo: 'funil_boas_vindas_lead',
    nome: 'Boas-vindas — Novo Lead',
    gatilho: 'etapa_entrou',
    ativo: true,
    canal: 'whatsapp',
    escopo: 'funil',
    delayDias: 0,
    antecedenciaHoras: 24,
    modoEnvio: 'manual',
    templateMensagem:
      'Olá {cliente}! Recebi seu interesse em consórcio de {segmento} (crédito estimado {credito}). Sou {vendedor} e vou preparar uma simulação personalizada para você. Qual o melhor horário para conversarmos?',
  },
  {
    codigo: 'funil_followup_simulacao_2d',
    nome: 'Follow-up — Simulação Enviada (parado 2 dias)',
    gatilho: 'etapa_parado_dias',
    ativo: true,
    canal: 'whatsapp',
    escopo: 'funil',
    delayDias: 2,
    modoEnvio: 'manual',
    templateMensagem:
      'Olá {cliente}, tudo bem? Passando para saber o que achou da simulação de {segmento} ({credito}) que enviei na etapa {etapa}. Posso ajustar o prazo ou valor da parcela para ficar ideal para você! — {vendedor}',
  },
  {
    codigo: 'funil_lembrete_reuniao',
    nome: 'Lembrete Pré-Reunião',
    gatilho: 'agendamento_lembrete',
    ativo: true,
    canal: 'whatsapp',
    escopo: 'funil',
    delayDias: 0,
    antecedenciaHoras: 24,
    modoEnvio: 'manual',
    templateMensagem:
      'Olá {cliente}! Lembrando da nossa reunião agendada para {data_reuniao} às {hora_reuniao}. {link_meet}Qualquer imprevisto, me avise por aqui. Até logo! — {vendedor}',
  },
  {
    codigo: 'funil_resgate_nao_compareceu',
    nome: 'Resgate Pós Não-Comparecimento',
    gatilho: 'agendamento_nao_compareceu',
    ativo: true,
    canal: 'whatsapp',
    escopo: 'funil',
    delayDias: 0,
    antecedenciaHoras: 24,
    modoEnvio: 'manual',
    templateMensagem:
      'Olá {cliente}, senti sua falta na nossa reunião de {data_reuniao} às {hora_reuniao}. Sei que imprevistos acontecem — prefere remarcarmos para hoje ou amanhã? — {vendedor}',
  },
];

export const ETAPAS_PADRAO_CONSORCIO: Array<Omit<CrmEtapaFunil, 'id' | 'empresaId'>> = [
  { nome: 'Novo Lead', ordem: 1, tipo: 'aberto', cor: '#64748b', ativo: true },
  { nome: 'Qualificação', ordem: 2, tipo: 'aberto', cor: '#3b82f6', ativo: true },
  { nome: 'Simulação Enviada', ordem: 3, tipo: 'aberto', cor: '#6366f1', ativo: true },
  { nome: 'Proposta / Assembleia', ordem: 4, tipo: 'aberto', cor: '#f59e0b', ativo: true },
  { nome: 'Fechamento', ordem: 5, tipo: 'aberto', cor: '#8b5cf6', ativo: true },
  { nome: 'Ganho', ordem: 6, tipo: 'ganho', cor: '#10b981', ativo: true },
  { nome: 'Perdido', ordem: 7, tipo: 'perdido', cor: '#ef4444', ativo: true },
];

const isTabelaAusente = (error: any): boolean => {
  if (!error) return false;
  const code = String(error.code || '');
  const msg = String(error.message || '').toLowerCase();
  return (
    code === 'PGRST205' ||
    code === '42P01' ||
    msg.includes('could not find the table') ||
    msg.includes('does not exist')
  );
};

const isColunaAusente = (error: any): boolean => {
  if (!error) return false;
  const code = String(error.code || '');
  const msg = String(error.message || '').toLowerCase();
  return (
    code === '42703' ||
    code === 'PGRST204' ||
    msg.includes('column') && msg.includes('does not exist') ||
    msg.includes('could not find the')
  );
};

const lerLocal = <T>(chave: string): T[] => {
  try {
    const raw = localStorage.getItem(chave);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const salvarLocal = <T>(chave: string, lista: T[]): void => {
  try {
    localStorage.setItem(chave, JSON.stringify(lista));
  } catch {
    // ignore quota errors
  }
};

const mapEtapaRow = (row: any): CrmEtapaFunil => ({
  id: row.id,
  empresaId: row.empresa_id,
  nome: row.nome,
  ordem: Number(row.ordem ?? 1),
  tipo: row.tipo || 'aberto',
  cor: row.cor || '#6366f1',
  ativo: row.ativo !== false,
  createdAt: row.created_at || undefined,
});

const mapOportunidadeRow = (row: any): CrmOportunidade => ({
  id: row.id,
  empresaId: row.empresa_id,
  clienteId: row.cliente_id,
  clienteNome: row.cliente_nome || undefined,
  vendedorId: row.vendedor_id || undefined,
  vendedorNome: row.vendedor_nome || undefined,
  etapaId: row.etapa_id,
  administradoraId: row.administradora_id || undefined,
  administradoraNome: row.administradora_nome || undefined,
  tabela: row.tabela || undefined,
  qtdParcelas: row.qtd_parcelas != null ? Number(row.qtd_parcelas) : undefined,
  titulo: row.titulo,
  segmento: row.segmento,
  valorCreditoEstimado: Number(row.valor_credito_estimado ?? 0),
  valorParcelaEstimado: row.valor_parcela_estimado != null ? Number(row.valor_parcela_estimado) : undefined,
  origem: row.origem || undefined,
  temperatura: row.temperatura || 'morno',
  probabilidade: row.probabilidade != null ? Number(row.probabilidade) : 20,
  dataPrevisaoFechamento: row.data_previsao_fechamento || undefined,
  status: row.status || 'aberta',
  motivoPerda: row.motivo_perda || undefined,
  observacoes: row.observacoes || undefined,
  vendaGeradaId: row.venda_gerada_id || undefined,
  etapaAlteradaEm: row.etapa_alterada_em || row.updated_at || row.created_at || undefined,
  createdAt: row.created_at || undefined,
  updatedAt: row.updated_at || undefined,
});

const mapInteracaoRow = (row: any): CrmInteracao => ({
  id: row.id,
  empresaId: row.empresa_id,
  clienteId: row.cliente_id,
  oportunidadeId: row.oportunidade_id || undefined,
  vendaId: row.venda_id || undefined,
  usuarioId: row.usuario_id || undefined,
  usuarioNome: row.usuario_nome || undefined,
  tipo: row.tipo || 'nota',
  direcao: row.direcao || 'interno',
  resumo: row.resumo,
  detalhes: row.detalhes || undefined,
  ocorridoEm: row.ocorrido_em || row.created_at || new Date().toISOString(),
  modalidadeAtendimento: row.modalidade_atendimento || undefined,
  primeiroAtendimento: row.primeiro_atendimento != null ? Boolean(row.primeiro_atendimento) : undefined,
  statusComparecimento: row.status_comparecimento || undefined,
  createdAt: row.created_at || undefined,
});

export const construirEtapasPadraoLocal = (empresaId: string): CrmEtapaFunil[] =>
  ETAPAS_PADRAO_CONSORCIO.map((et) => ({
    ...et,
    id: `etp_${empresaId}_${et.ordem}`,
    empresaId,
    createdAt: new Date().toISOString(),
  }));

export const obterEtapasFunilCrm = async (): Promise<{
  etapas: CrmEtapaFunil[];
  usandoLocal: boolean;
}> => {
  const locais = lerLocal<CrmEtapaFunil>(LS_ETAPAS);
  try {
    const { data, error } = await supabase
      .from('crm_etapas_funil')
      .select('*')
      .order('ordem', { ascending: true });

    if (error) {
      return { etapas: locais, usandoLocal: isTabelaAusente(error) };
    }
    const remotas = (data || []).map(mapEtapaRow);
    if (remotas.length > 0) {
      salvarLocal(LS_ETAPAS, remotas);
      return { etapas: remotas, usandoLocal: false };
    }
    return { etapas: locais, usandoLocal: false };
  } catch {
    return { etapas: locais, usandoLocal: true };
  }
};

export const garantirEtapasPadraoEmpresa = async (
  empresaId: string
): Promise<{ etapas: CrmEtapaFunil[]; usandoLocal: boolean }> => {
  const emp = empresaId || 'emp_vertex';
  const { etapas, usandoLocal } = await obterEtapasFunilCrm();
  const existentes = etapas.filter((e) => e.empresaId === emp);
  if (existentes.length > 0) {
    return { etapas, usandoLocal };
  }

  const novas = construirEtapasPadraoLocal(emp);
  const consolidadas = [...etapas, ...novas];
  salvarLocal(LS_ETAPAS, consolidadas);

  if (!usandoLocal) {
    try {
      const rows = novas.map((e) => ({
        id: e.id,
        empresa_id: e.empresaId,
        nome: e.nome,
        ordem: e.ordem,
        tipo: e.tipo,
        cor: e.cor || '#6366f1',
        ativo: e.ativo,
      }));
      const { error } = await supabase.from('crm_etapas_funil').upsert(rows);
      if (error && isTabelaAusente(error)) {
        return { etapas: consolidadas, usandoLocal: true };
      }
    } catch {
      return { etapas: consolidadas, usandoLocal: true };
    }
  }

  return { etapas: consolidadas, usandoLocal };
};

export const obterOportunidadesCrm = async (): Promise<{
  oportunidades: CrmOportunidade[];
  usandoLocal: boolean;
}> => {
  const locais = lerLocal<CrmOportunidade>(LS_OPORTUNIDADES);
  try {
    const { data, error } = await supabase
      .from('crm_oportunidades')
      .select('*')
      .order('updated_at', { ascending: false });

    if (error) {
      return { oportunidades: locais, usandoLocal: isTabelaAusente(error) };
    }
    const remotas = (data || []).map(mapOportunidadeRow);
    salvarLocal(LS_OPORTUNIDADES, remotas);
    return { oportunidades: remotas, usandoLocal: false };
  } catch {
    return { oportunidades: locais, usandoLocal: true };
  }
};

export const salvarOportunidadeCrm = async (op: CrmOportunidade): Promise<void> => {
  const agora = new Date().toISOString();
  const locais = lerLocal<CrmOportunidade>(LS_OPORTUNIDADES);
  const idx = locais.findIndex((o) => o.id === op.id);
  const anterior = idx >= 0 ? locais[idx] : undefined;
  const mudouEtapa = anterior ? anterior.etapaId !== op.etapaId : true;

  const opAtualizada: CrmOportunidade = {
    ...op,
    etapaAlteradaEm: mudouEtapa
      ? op.etapaAlteradaEm && (!anterior || op.etapaAlteradaEm !== anterior.etapaAlteradaEm)
        ? op.etapaAlteradaEm
        : agora
      : op.etapaAlteradaEm || anterior?.etapaAlteradaEm || op.createdAt || agora,
    createdAt: op.createdAt || agora,
    updatedAt: agora,
  };

  if (idx >= 0) {
    locais[idx] = opAtualizada;
  } else {
    locais.unshift(opAtualizada);
  }
  salvarLocal(LS_OPORTUNIDADES, locais);

  try {
    const basePayload = {
      id: opAtualizada.id,
      empresa_id: opAtualizada.empresaId,
      cliente_id: opAtualizada.clienteId,
      cliente_nome: opAtualizada.clienteNome || null,
      vendedor_id: opAtualizada.vendedorId || null,
      vendedor_nome: opAtualizada.vendedorNome || null,
      etapa_id: opAtualizada.etapaId,
      administradora_id: opAtualizada.administradoraId || null,
      administradora_nome: opAtualizada.administradoraNome || null,
      tabela: opAtualizada.tabela || null,
      qtd_parcelas: opAtualizada.qtdParcelas ?? null,
      titulo: opAtualizada.titulo,
      segmento: opAtualizada.segmento,
      valor_credito_estimado: opAtualizada.valorCreditoEstimado,
      valor_parcela_estimado: opAtualizada.valorParcelaEstimado ?? null,
      origem: opAtualizada.origem || null,
      temperatura: opAtualizada.temperatura,
      probabilidade: opAtualizada.probabilidade ?? 20,
      data_previsao_fechamento: opAtualizada.dataPrevisaoFechamento || null,
      status: opAtualizada.status,
      motivo_perda: opAtualizada.motivoPerda || null,
      observacoes: opAtualizada.observacoes || null,
      venda_gerada_id: opAtualizada.vendaGeradaId || null,
      updated_at: agora,
    };

    const { error } = await supabase.from('crm_oportunidades').upsert({
      ...basePayload,
      etapa_alterada_em: opAtualizada.etapaAlteradaEm || agora,
    });
    if (error && isColunaAusente(error)) {
      const { error: retryErr } = await supabase.from('crm_oportunidades').upsert(basePayload);
      if (retryErr && !isTabelaAusente(retryErr)) {
        console.warn('Aviso ao salvar oportunidade CRM no Supabase:', retryErr.message);
      }
    } else if (error && !isTabelaAusente(error)) {
      console.warn('Aviso ao salvar oportunidade CRM no Supabase:', error.message);
    }
  } catch (err) {
    console.warn('Erro ao salvar oportunidade CRM no Supabase:', err);
  }
};

export const excluirOportunidadeCrm = async (id: string): Promise<void> => {
  const locais = lerLocal<CrmOportunidade>(LS_OPORTUNIDADES).filter((o) => o.id !== id);
  salvarLocal(LS_OPORTUNIDADES, locais);
  try {
    await supabase.from('crm_oportunidades').delete().eq('id', id);
  } catch {
    // ignore
  }
};

export const obterInteracoesCrm = async (): Promise<{
  interacoes: CrmInteracao[];
  usandoLocal: boolean;
}> => {
  const locais = lerLocal<CrmInteracao>(LS_INTERACOES);
  try {
    const { data, error } = await supabase
      .from('crm_interacoes')
      .select('*')
      .order('ocorrido_em', { ascending: false });

    if (error) {
      return { interacoes: locais, usandoLocal: isTabelaAusente(error) };
    }
    const remotas = (data || []).map(mapInteracaoRow);
    salvarLocal(LS_INTERACOES, remotas);
    return { interacoes: remotas, usandoLocal: false };
  } catch {
    return { interacoes: locais, usandoLocal: true };
  }
};

export const salvarInteracaoCrm = async (interacao: CrmInteracao): Promise<void> => {
  const agora = new Date().toISOString();
  const registro: CrmInteracao = {
    ...interacao,
    ocorridoEm: interacao.ocorridoEm || agora,
    createdAt: interacao.createdAt || agora,
  };

  const locais = lerLocal<CrmInteracao>(LS_INTERACOES);
  const idx = locais.findIndex((i) => i.id === registro.id);
  if (idx >= 0) {
    locais[idx] = registro;
  } else {
    locais.unshift(registro);
  }
  salvarLocal(LS_INTERACOES, locais);

  try {
    const basePayload = {
      id: registro.id,
      empresa_id: registro.empresaId,
      cliente_id: registro.clienteId,
      oportunidade_id: registro.oportunidadeId || null,
      venda_id: registro.vendaId || null,
      usuario_id: registro.usuarioId || null,
      usuario_nome: registro.usuarioNome || null,
      tipo: registro.tipo,
      direcao: registro.direcao || 'interno',
      resumo: registro.resumo,
      detalhes: registro.detalhes || null,
      ocorrido_em: registro.ocorridoEm,
    };

    const { error } = await supabase.from('crm_interacoes').upsert({
      ...basePayload,
      modalidade_atendimento: registro.modalidadeAtendimento || null,
      primeiro_atendimento: registro.primeiroAtendimento ?? false,
      status_comparecimento: registro.statusComparecimento || null,
    });
    if (error && isColunaAusente(error)) {
      const { error: retryErr } = await supabase.from('crm_interacoes').upsert(basePayload);
      if (retryErr && !isTabelaAusente(retryErr)) {
        console.warn('Aviso ao salvar interação CRM no Supabase:', retryErr.message);
      }
    } else if (error && !isTabelaAusente(error)) {
      console.warn('Aviso ao salvar interação CRM no Supabase:', error.message);
    }
  } catch (err) {
    console.warn('Erro ao salvar interação CRM no Supabase:', err);
  }
};

// ============================================================================
// Fase 3 — Tarefas / Follow-ups ("Meu Dia") e Régua de Pós-Venda / n8n
// ============================================================================

const mapTarefaRow = (row: any): CrmTarefa => ({
  id: row.id,
  empresaId: row.empresa_id,
  clienteId: row.cliente_id || undefined,
  clienteNome: row.cliente_nome || undefined,
  oportunidadeId: row.oportunidade_id || undefined,
  vendaId: row.venda_id || undefined,
  responsavelId: row.responsavel_id || undefined,
  responsavelNome: row.responsavel_nome || undefined,
  tipo: row.tipo || 'follow_up',
  titulo: row.titulo,
  descricao: row.descricao || undefined,
  prioridade: row.prioridade || 'media',
  status: row.status || 'pendente',
  dataVencimento: row.data_vencimento,
  horaVencimento: row.hora_vencimento || undefined,
  origemRegra: row.origem_regra || undefined,
  chaveDeduplicacao: row.chave_deduplicacao || undefined,
  modalidadeAtendimento: row.modalidade_atendimento || undefined,
  primeiroAtendimento: row.primeiro_atendimento != null ? Boolean(row.primeiro_atendimento) : undefined,
  statusComparecimento: row.status_comparecimento || undefined,
  concluidaEm: row.concluida_em || undefined,
  createdAt: row.created_at || undefined,
  updatedAt: row.updated_at || undefined,
});

const mapRegraReguaRow = (row: any): CrmRegraAutomacao => ({
  id: row.id,
  empresaId: row.empresa_id,
  codigo: row.codigo,
  nome: row.nome,
  gatilho: row.gatilho,
  ativo: row.ativo !== false,
  canal: row.canal || 'whatsapp',
  templateMensagem: row.template_mensagem,
  webhookN8nUrl: row.webhook_n8n_url || undefined,
  escopo: row.escopo || (String(row.gatilho || '').startsWith('etapa_') || String(row.gatilho || '').startsWith('agendamento_') ? 'funil' : 'pos_venda'),
  etapaId: row.etapa_id || undefined,
  delayDias: row.delay_dias != null ? Number(row.delay_dias) : 0,
  antecedenciaHoras:
    row.antecedencia_horas != null
      ? Number(row.antecedencia_horas)
      : row.gatilho === 'agendamento_lembrete'
        ? 24
        : undefined,
  modoEnvio: row.modo_envio || 'manual',
  createdAt: row.created_at || undefined,
  updatedAt: row.updated_at || undefined,
});

const mapDisparoReguaRow = (row: any): CrmReguaDisparo => ({
  id: row.id,
  empresaId: row.empresa_id,
  regraCodigo: row.regra_codigo,
  clienteId: row.cliente_id || undefined,
  clienteNome: row.cliente_nome || undefined,
  oportunidadeId: row.oportunidade_id || undefined,
  vendaId: row.venda_id || undefined,
  mesChave: row.mes_chave || undefined,
  telefone: row.telefone || undefined,
  canal: row.canal || 'whatsapp',
  mensagem: row.mensagem,
  status: row.status || 'enviado',
  provedor: row.provedor || undefined,
  externalMessageId: row.external_message_id || undefined,
  respostaWebhook: row.resposta_webhook || undefined,
  usuarioNome: row.usuario_nome || undefined,
  disparadoEm: row.disparado_em || new Date().toISOString(),
});

export const construirRegrasFunilPadraoLocal = (empresaId: string): CrmRegraAutomacao[] => {
  const agora = new Date().toISOString();
  return REGRAS_FUNIL_PADRAO.map((r) => {
    let etapaIdPadrao = r.etapaId;
    if (r.codigo === 'funil_boas_vindas_lead') {
      etapaIdPadrao = `etp_${empresaId}_1`;
    } else if (r.codigo === 'funil_followup_simulacao_2d') {
      etapaIdPadrao = `etp_${empresaId}_3`;
    }
    return {
      ...r,
      etapaId: etapaIdPadrao,
      id: `reg_${empresaId}_${r.codigo}`,
      empresaId,
      createdAt: agora,
      updatedAt: agora,
    };
  });
};

export const construirRegrasReguaPadraoLocal = (empresaId: string): CrmRegraAutomacao[] => {
  const agora = new Date().toISOString();
  const posVenda = REGRAS_REGUA_PADRAO.map((r) => ({
    ...r,
    id: `reg_${empresaId}_${r.codigo}`,
    empresaId,
    createdAt: agora,
    updatedAt: agora,
  }));
  return [...posVenda, ...construirRegrasFunilPadraoLocal(empresaId)];
};

export const obterTarefasCrm = async (): Promise<{
  tarefas: CrmTarefa[];
  usandoLocal: boolean;
}> => {
  const locais = lerLocal<CrmTarefa>(LS_TAREFAS);
  try {
    const { data, error } = await supabase
      .from('crm_tarefas')
      .select('*')
      .order('data_vencimento', { ascending: true });

    if (error) {
      return { tarefas: locais, usandoLocal: isTabelaAusente(error) };
    }
    const remotas = (data || []).map(mapTarefaRow);
    salvarLocal(LS_TAREFAS, remotas);
    return { tarefas: remotas, usandoLocal: false };
  } catch {
    return { tarefas: locais, usandoLocal: true };
  }
};

export const salvarTarefaCrm = async (tarefa: CrmTarefa): Promise<void> => {
  const agora = new Date().toISOString();
  const registro: CrmTarefa = {
    ...tarefa,
    createdAt: tarefa.createdAt || agora,
    updatedAt: agora,
  };

  const locais = lerLocal<CrmTarefa>(LS_TAREFAS);
  const idx = locais.findIndex((t) => t.id === registro.id);
  if (idx >= 0) {
    locais[idx] = registro;
  } else {
    locais.unshift(registro);
  }
  salvarLocal(LS_TAREFAS, locais);

  try {
    const basePayload = {
      id: registro.id,
      empresa_id: registro.empresaId,
      cliente_id: registro.clienteId || null,
      cliente_nome: registro.clienteNome || null,
      oportunidade_id: registro.oportunidadeId || null,
      venda_id: registro.vendaId || null,
      responsavel_id: registro.responsavelId || null,
      responsavel_nome: registro.responsavelNome || null,
      tipo: registro.tipo,
      titulo: registro.titulo,
      descricao: registro.descricao || null,
      prioridade: registro.prioridade,
      status: registro.status,
      data_vencimento: registro.dataVencimento,
      hora_vencimento: registro.horaVencimento || null,
      origem_regra: registro.origemRegra || null,
      chave_deduplicacao: registro.chaveDeduplicacao || null,
      concluida_em: registro.concluidaEm || null,
      updated_at: agora,
    };

    const { error } = await supabase.from('crm_tarefas').upsert({
      ...basePayload,
      modalidade_atendimento: registro.modalidadeAtendimento || null,
      primeiro_atendimento: registro.primeiroAtendimento ?? false,
      status_comparecimento: registro.statusComparecimento || null,
    });
    if (error && isColunaAusente(error)) {
      const { error: retryErr } = await supabase.from('crm_tarefas').upsert(basePayload);
      if (retryErr && !isTabelaAusente(retryErr)) {
        console.warn('Aviso ao salvar tarefa CRM no Supabase:', retryErr.message);
      }
    } else if (error && !isTabelaAusente(error)) {
      console.warn('Aviso ao salvar tarefa CRM no Supabase:', error.message);
    }
  } catch (err) {
    console.warn('Erro ao salvar tarefa CRM no Supabase:', err);
  }
};

export const excluirTarefaCrm = async (id: string): Promise<void> => {
  const locais = lerLocal<CrmTarefa>(LS_TAREFAS).filter((t) => t.id !== id);
  salvarLocal(LS_TAREFAS, locais);
  try {
    await supabase.from('crm_tarefas').delete().eq('id', id);
  } catch {
    // ignore
  }
};

export const garantirRegrasReguaEmpresa = async (
  empresaId: string
): Promise<{ regras: CrmRegraAutomacao[]; usandoLocal: boolean }> => {
  const emp = empresaId || 'emp_vertex';
  const locais = lerLocal<CrmRegraAutomacao>(LS_REGUA_REGRAS);
  const padroesEmpresa = construirRegrasReguaPadraoLocal(emp);

  const completarRegrasFaltantes = (lista: CrmRegraAutomacao[]): { consolidada: CrmRegraAutomacao[]; faltantes: CrmRegraAutomacao[] } => {
    const codigosExistentes = new Set(
      lista.filter((r) => r.empresaId === emp).map((r) => r.codigo)
    );
    const faltantes = padroesEmpresa.filter((r) => !codigosExistentes.has(r.codigo));
    return {
      consolidada: faltantes.length > 0 ? [...lista, ...faltantes] : lista,
      faltantes,
    };
  };

  try {
    const { data, error } = await supabase
      .from('crm_regua_automacoes')
      .select('*')
      .order('codigo', { ascending: true });

    if (error) {
      if (isTabelaAusente(error)) {
        const { consolidada } = completarRegrasFaltantes(locais);
        salvarLocal(LS_REGUA_REGRAS, consolidada);
        return { regras: consolidada, usandoLocal: true };
      }
      return { regras: locais, usandoLocal: false };
    }

    const remotas = (data || []).map(mapRegraReguaRow);
    const { consolidada, faltantes } = completarRegrasFaltantes(remotas);
    salvarLocal(LS_REGUA_REGRAS, consolidada);

    if (faltantes.length > 0) {
      const fullRows = faltantes.map((r) => ({
        id: r.id,
        empresa_id: r.empresaId,
        codigo: r.codigo,
        nome: r.nome,
        gatilho: r.gatilho,
        ativo: r.ativo,
        canal: r.canal,
        template_mensagem: r.templateMensagem,
        webhook_n8n_url: r.webhookN8nUrl || null,
        escopo: r.escopo || 'pos_venda',
        etapa_id: r.etapaId || null,
        delay_dias: r.delayDias ?? 0,
        antecedencia_horas: r.gatilho === 'agendamento_lembrete' ? Math.max(1, Number(r.antecedenciaHoras ?? 24)) : null,
        modo_envio: r.modoEnvio || 'manual',
      }));
      const { error: upsertErr } = await supabase.from('crm_regua_automacoes').upsert(fullRows);
      if (upsertErr && isColunaAusente(upsertErr)) {
        const basePosVendaRows = faltantes
          .filter((r) => r.escopo !== 'funil')
          .map((r) => ({
            id: r.id,
            empresa_id: r.empresaId,
            codigo: r.codigo,
            nome: r.nome,
            gatilho: r.gatilho,
            ativo: r.ativo,
            canal: r.canal,
            template_mensagem: r.templateMensagem,
            webhook_n8n_url: r.webhookN8nUrl || null,
          }));
        if (basePosVendaRows.length > 0) {
          await supabase.from('crm_regua_automacoes').upsert(basePosVendaRows);
        }
      }
    }

    return { regras: consolidada, usandoLocal: false };
  } catch {
    const { consolidada } = completarRegrasFaltantes(locais);
    salvarLocal(LS_REGUA_REGRAS, consolidada);
    return { regras: consolidada, usandoLocal: true };
  }
};

export const salvarRegraReguaCrm = async (regra: CrmRegraAutomacao): Promise<void> => {
  const agora = new Date().toISOString();
  const registro: CrmRegraAutomacao = {
    ...regra,
    escopo: regra.escopo || (regra.gatilho.startsWith('etapa_') || regra.gatilho.startsWith('agendamento_') ? 'funil' : 'pos_venda'),
    delayDias: regra.delayDias ?? 0,
    antecedenciaHoras:
      regra.gatilho === 'agendamento_lembrete'
        ? Math.max(1, Number(regra.antecedenciaHoras ?? 24))
        : regra.antecedenciaHoras,
    modoEnvio: regra.modoEnvio || 'manual',
    createdAt: regra.createdAt || agora,
    updatedAt: agora,
  };

  const locais = lerLocal<CrmRegraAutomacao>(LS_REGUA_REGRAS);
  const idx = locais.findIndex((r) => r.id === registro.id);
  if (idx >= 0) {
    locais[idx] = registro;
  } else {
    locais.push(registro);
  }
  salvarLocal(LS_REGUA_REGRAS, locais);

  try {
    const basePayload = {
      id: registro.id,
      empresa_id: registro.empresaId,
      codigo: registro.codigo,
      nome: registro.nome,
      gatilho: registro.gatilho,
      ativo: registro.ativo,
      canal: registro.canal,
      template_mensagem: registro.templateMensagem,
      webhook_n8n_url: registro.webhookN8nUrl || null,
      updated_at: agora,
    };

    const { error } = await supabase.from('crm_regua_automacoes').upsert({
      ...basePayload,
      escopo: registro.escopo || 'pos_venda',
      etapa_id: registro.etapaId || null,
      delay_dias: registro.delayDias ?? 0,
      antecedencia_horas:
        registro.gatilho === 'agendamento_lembrete'
          ? Math.max(1, Number(registro.antecedenciaHoras ?? 24))
          : null,
      modo_envio: registro.modoEnvio || 'manual',
    });
    if (error && isColunaAusente(error)) {
      const { error: retryErr } = await supabase.from('crm_regua_automacoes').upsert(basePayload);
      if (retryErr && !isTabelaAusente(retryErr)) {
        console.warn('Aviso ao salvar regra da régua no Supabase:', retryErr.message);
      }
    } else if (error && !isTabelaAusente(error)) {
      console.warn('Aviso ao salvar regra da régua no Supabase:', error.message);
    }
  } catch (err) {
    console.warn('Erro ao salvar regra da régua no Supabase:', err);
  }
};

export const salvarRegraAutomacaoCrm = salvarRegraReguaCrm;

export const excluirRegraReguaCrm = async (id: string): Promise<void> => {
  const locais = lerLocal<CrmRegraAutomacao>(LS_REGUA_REGRAS).filter((r) => r.id !== id);
  salvarLocal(LS_REGUA_REGRAS, locais);

  try {
    await supabase.from('crm_regua_automacoes').delete().eq('id', id);
  } catch {
    // fallback local já aplicado
  }
};

export const obterDisparosReguaCrm = async (): Promise<{
  disparos: CrmReguaDisparo[];
  usandoLocal: boolean;
}> => {
  const locais = lerLocal<CrmReguaDisparo>(LS_REGUA_DISPAROS);
  try {
    const { data, error } = await supabase
      .from('crm_regua_disparos')
      .select('*')
      .order('disparado_em', { ascending: false })
      .limit(200);

    if (error) {
      return { disparos: locais, usandoLocal: isTabelaAusente(error) };
    }
    const remotas = (data || []).map(mapDisparoReguaRow);
    salvarLocal(LS_REGUA_DISPAROS, remotas);
    return { disparos: remotas, usandoLocal: false };
  } catch {
    return { disparos: locais, usandoLocal: true };
  }
};

export const salvarDisparoReguaCrm = async (disparo: CrmReguaDisparo): Promise<void> => {
  const agora = disparo.disparadoEm || new Date().toISOString();
  const registro: CrmReguaDisparo = { ...disparo, disparadoEm: agora };

  const locais = [registro, ...lerLocal<CrmReguaDisparo>(LS_REGUA_DISPAROS)].slice(0, 200);
  salvarLocal(LS_REGUA_DISPAROS, locais);

  try {
    const basePayload = {
      id: registro.id,
      empresa_id: registro.empresaId,
      regra_codigo: registro.regraCodigo,
      cliente_id: registro.clienteId || null,
      cliente_nome: registro.clienteNome || null,
      venda_id: registro.vendaId || null,
      mes_chave: registro.mesChave || null,
      telefone: registro.telefone || null,
      canal: registro.canal,
      mensagem: registro.mensagem,
      status: registro.status,
      resposta_webhook: registro.respostaWebhook || null,
      usuario_nome: registro.usuarioNome || null,
      disparado_em: registro.disparadoEm,
    };

    const { error } = await supabase.from('crm_regua_disparos').upsert({
      ...basePayload,
      oportunidade_id: registro.oportunidadeId || null,
      provedor: registro.provedor || 'atendecon',
      external_message_id: registro.externalMessageId || null,
    });
    if (error && isColunaAusente(error)) {
      const { error: retryErr } = await supabase.from('crm_regua_disparos').upsert(basePayload);
      if (retryErr && !isTabelaAusente(retryErr)) {
        console.warn('Aviso ao salvar disparo da régua no Supabase:', retryErr.message);
      }
    } else if (error && !isTabelaAusente(error)) {
      console.warn('Aviso ao salvar disparo da régua no Supabase:', error.message);
    }
  } catch (err) {
    console.warn('Erro ao salvar disparo da régua no Supabase:', err);
  }
};

export const interpolarTemplateRegua = (
  template: string,
  vars: {
    cliente?: string;
    pac?: string;
    valorParcela?: number;
    vencimento?: string;
    vendedor?: string;
    administradora?: string;
    etapa?: string;
    segmento?: string;
    credito?: number;
    dataReuniao?: string;
    horaReuniao?: string;
    linkMeet?: string;
  }
): string => {
  const linkMeetFormatado = vars.linkMeet ? `Link da reunião: ${vars.linkMeet}. ` : '';
  return (template || '')
    .replace(/\{cliente\}/g, vars.cliente || 'Cliente')
    .replace(/\{pac\}/g, vars.pac || 'S/N')
    .replace(/\{valor_parcela\}/g, vars.valorParcela != null ? formatarMoeda(vars.valorParcela) : '—')
    .replace(/\{vencimento\}/g, vars.vencimento ? formatarData(vars.vencimento) : '—')
    .replace(/\{vendedor\}/g, vars.vendedor || 'Equipe Comercial')
    .replace(/\{administradora\}/g, vars.administradora || 'Consórcio')
    .replace(/\{etapa\}/g, vars.etapa || 'Funil')
    .replace(/\{segmento\}/g, vars.segmento || 'Consórcio')
    .replace(/\{credito\}/g, vars.credito != null ? formatarMoeda(vars.credito) : '—')
    .replace(/\{data_reuniao\}/g, vars.dataReuniao ? formatarData(vars.dataReuniao) : '—')
    .replace(/\{hora_reuniao\}/g, vars.horaReuniao || '—')
    .replace(/\{link_meet\}/g, linkMeetFormatado);
};

export const dispararWebhookReguaN8n = async (
  webhookUrl: string,
  payload: Record<string, unknown>
): Promise<{ ok: boolean; status?: number; mensagem: string }> => {
  const urlLimpa = (webhookUrl || '').trim();
  if (!/^https?:\/\//i.test(urlLimpa)) {
    return { ok: false, mensagem: 'URL de webhook inválida. Use http:// ou https://.' };
  }
  try {
    const resp = await fetch(urlLimpa, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const text = await resp.text().catch(() => '');
    if (!resp.ok) {
      return {
        ok: false,
        status: resp.status,
        mensagem: `Webhook retornou HTTP ${resp.status}${text ? `: ${text.slice(0, 120)}` : ''}`,
      };
    }
    return {
      ok: true,
      status: resp.status,
      mensagem: text ? text.slice(0, 140) : 'Disparo aceito pelo n8n.',
    };
  } catch (err) {
    return {
      ok: false,
      mensagem: `Falha de rede/CORS ao chamar n8n: ${(err as Error).message}`,
    };
  }
};

export interface ItemFilaRegua {
  chaveDeduplicacao: string;
  regra: CrmRegraAutomacao;
  venda: LancamentoVenda;
  cliente?: Cliente;
  telefone?: string;
  mesChave?: string;
  numeroParcela?: number;
  dataVencimento?: string;
  diasAtraso?: number;
  valorParcela: number;
  mensagemPronta: string;
  whatsappUrl: string;
  ultimoDisparo?: CrmReguaDisparo;
  jaTemTarefaAberta: boolean;
  prioridadeSugerida: CrmPrioridadeTarefa;
}

const extrairDigitosTelefone = (tel?: string): string => (tel || '').replace(/\D/g, '');

const formatarDataISO = (d: Date): string => {
  const a = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dia = String(d.getDate()).padStart(2, '0');
  return `${a}-${m}-${dia}`;
};

export const calcularFilaReguaCarteira = (params: {
  vendas: LancamentoVenda[];
  clientes: Cliente[];
  regras: CrmRegraAutomacao[];
  disparos: CrmReguaDisparo[];
  tarefas: CrmTarefa[];
  empresaAtivaId: string;
}): ItemFilaRegua[] => {
  const { vendas, clientes, regras, disparos, tarefas, empresaAtivaId } = params;

  const regrasPorGatilho = new Map<CrmGatilhoRegua, CrmRegraAutomacao>();
  const regrasEmpresa = regras.filter((r) => r.empresaId === empresaAtivaId);
  const fonteRegras =
    regrasEmpresa.length > 0 ? regrasEmpresa : construirRegrasReguaPadraoLocal(empresaAtivaId);
  fonteRegras.forEach((r) => {
    if (r.ativo) regrasPorGatilho.set(r.gatilho, r);
  });

  if (regrasPorGatilho.size === 0) return [];

  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  const daqui3Dias = new Date(hoje);
  daqui3Dias.setDate(daqui3Dias.getDate() + 3);
  const hojeISO = formatarDataISO(hoje);
  const daqui3DiasISO = formatarDataISO(daqui3Dias);
  const mesAtualYM = hojeISO.slice(0, 7);

  const chavesTarefasAbertas = new Set<string>();
  tarefas.forEach((t) => {
    if ((t.status === 'pendente' || t.status === 'em_andamento') && t.chaveDeduplicacao) {
      chavesTarefasAbertas.add(t.chaveDeduplicacao);
    }
  });

  const disparosRecentesMap = new Map<string, CrmReguaDisparo>();
  disparos.forEach((d) => {
    const key = `${d.regraCodigo}__${d.vendaId || ''}__${d.mesChave || ''}`;
    const prev = disparosRecentesMap.get(key);
    if (!prev || d.disparadoEm > prev.disparadoEm) {
      disparosRecentesMap.set(key, d);
    }
  });

  const fila: ItemFilaRegua[] = [];

  const montarItem = (opts: {
    regra: CrmRegraAutomacao;
    venda: LancamentoVenda;
    cliente?: Cliente;
    mesChave?: string;
    numeroParcela?: number;
    dataVencimento?: string;
    diasAtraso?: number;
    valorParcela: number;
    chaveDeduplicacao: string;
    prioridadeSugerida: CrmPrioridadeTarefa;
  }): ItemFilaRegua => {
    const telefone = opts.cliente?.telefone;
    const digitos = extrairDigitosTelefone(telefone);
    const mensagemPronta = interpolarTemplateRegua(opts.regra.templateMensagem, {
      cliente: opts.cliente?.nome || opts.venda.cliente,
      pac: opts.venda.pac || 'S/N',
      valorParcela: opts.valorParcela,
      vencimento: opts.dataVencimento || opts.venda.dataVencimentoCliente,
      vendedor: opts.venda.vendedorNome,
      administradora: opts.venda.administradoraNome,
    });
    const numeroWhats = digitos
      ? digitos.startsWith('55')
        ? digitos
        : `55${digitos}`
      : '';
    const whatsappUrl = numeroWhats
      ? `https://wa.me/${numeroWhats}?text=${encodeURIComponent(mensagemPronta)}`
      : '';
    const disparoKey = `${opts.regra.codigo}__${opts.venda.id}__${opts.mesChave || ''}`;

    return {
      chaveDeduplicacao: opts.chaveDeduplicacao,
      regra: opts.regra,
      venda: opts.venda,
      cliente: opts.cliente,
      telefone,
      mesChave: opts.mesChave,
      numeroParcela: opts.numeroParcela,
      dataVencimento: opts.dataVencimento,
      diasAtraso: opts.diasAtraso,
      valorParcela: opts.valorParcela,
      mensagemPronta,
      whatsappUrl,
      ultimoDisparo: disparosRecentesMap.get(disparoKey),
      jaTemTarefaAberta: chavesTarefasAbertas.has(opts.chaveDeduplicacao),
      prioridadeSugerida: opts.prioridadeSugerida,
    };
  };

  vendas.forEach((venda) => {
    if (venda.isVendaEspelho || venda.statusCliente === 'Cancelado') return;
    const cliente =
      clientes.find((c) => c.id === venda.clienteId) ||
      clientes.find((c) => c.nome.trim().toLowerCase() === venda.cliente.trim().toLowerCase());

    // 1. Gatilhos por Pós-Venda crítico
    if (venda.statusPosVenda === 'Vai Cancelar') {
      const regra = regrasPorGatilho.get('status_vai_cancelar');
      if (regra) {
        fila.push(
          montarItem({
            regra,
            venda,
            cliente,
            valorParcela: venda.valorParcela || 0,
            chaveDeduplicacao: `posvenda_${venda.id}_Vai Cancelar_${mesAtualYM}`,
            prioridadeSugerida: 'urgente',
          })
        );
      }
    } else if (venda.statusPosVenda === 'Vai Atrasar') {
      const regra = regrasPorGatilho.get('status_vai_atrasar');
      if (regra) {
        fila.push(
          montarItem({
            regra,
            venda,
            cliente,
            valorParcela: venda.valorParcela || 0,
            chaveDeduplicacao: `posvenda_${venda.id}_Vai Atrasar_${mesAtualYM}`,
            prioridadeSugerida: 'alta',
          })
        );
      }
    }

    // 2. Gatilhos por parcela (D-3 a vencer / D+1 / D+7 vencida)
    const proj = venda.projecaoMensal || {};
    const chaves = Object.keys(proj)
      .filter((k) => /^\d{4}-\d{2}$/.test(k) && (proj[k]?.valorVenda || 0) > 0)
      .sort();

    chaves.forEach((mesChave, idx) => {
      const cel = proj[mesChave];
      const dtVenc = cel.dataVencimento || `${mesChave}-15`;
      const statusEf = obterStatusEfetivo(cel.status, dtVenc);
      const valorParc = cel.valorParcela || venda.valorParcela || 0;

      if (statusEf === 'A vencer' && dtVenc >= hojeISO && dtVenc <= daqui3DiasISO) {
        const regra = regrasPorGatilho.get('parcela_vencer_3d');
        if (regra) {
          fila.push(
            montarItem({
              regra,
              venda,
              cliente,
              mesChave,
              numeroParcela: idx + 1,
              dataVencimento: dtVenc,
              diasAtraso: 0,
              valorParcela: valorParc,
              chaveDeduplicacao: `regua_d3_${venda.id}_${mesChave}`,
              prioridadeSugerida: 'media',
            })
          );
        }
      } else if (statusEf === 'Vencida') {
        const dtVencObj = new Date(`${dtVenc}T00:00:00`);
        const diffDias = Math.max(
          1,
          Math.floor((hoje.getTime() - dtVencObj.getTime()) / (1000 * 60 * 60 * 24))
        );
        if (diffDias >= 7) {
          const regra = regrasPorGatilho.get('parcela_vencida_7d');
          if (regra) {
            fila.push(
              montarItem({
                regra,
                venda,
                cliente,
                mesChave,
                numeroParcela: idx + 1,
                dataVencimento: dtVenc,
                diasAtraso: diffDias,
                valorParcela: valorParc,
                chaveDeduplicacao: `regua_d7_${venda.id}_${mesChave}`,
                prioridadeSugerida: 'urgente',
              })
            );
          }
        } else {
          const regra = regrasPorGatilho.get('parcela_vencida_1d');
          if (regra) {
            fila.push(
              montarItem({
                regra,
                venda,
                cliente,
                mesChave,
                numeroParcela: idx + 1,
                dataVencimento: dtVenc,
                diasAtraso: diffDias,
                valorParcela: valorParc,
                chaveDeduplicacao: `regua_d1_${venda.id}_${mesChave}`,
                prioridadeSugerida: 'alta',
              })
            );
          }
        }
      }
    });
  });

  const pesoPrioridade: Record<CrmPrioridadeTarefa, number> = {
    urgente: 0,
    alta: 1,
    media: 2,
    baixa: 3,
  };
  return fila.sort((a, b) => {
    const pDiff = pesoPrioridade[a.prioridadeSugerida] - pesoPrioridade[b.prioridadeSugerida];
    if (pDiff !== 0) return pDiff;
    return (b.diasAtraso || 0) - (a.diasAtraso || 0);
  });
};

// ============================================================================
// Fase 2 — Agenda Comercial (`crm_agendamentos`) + Google Agenda / .ICS
// ============================================================================

const mapAgendamentoRow = (row: any): CrmAgendamento => ({
  id: row.id,
  empresaId: row.empresa_id,
  clienteId: row.cliente_id || undefined,
  clienteNome: row.cliente_nome || undefined,
  oportunidadeId: row.oportunidade_id || undefined,
  vendedorId: row.vendedor_id || undefined,
  vendedorNome: row.vendedor_nome || undefined,
  titulo: row.titulo,
  modalidade: row.modalidade === 'presencial' ? 'presencial' : 'online',
  primeiroAtendimento: Boolean(row.primeiro_atendimento),
  inicioEm: row.inicio_em,
  fimEm: row.fim_em,
  localOuObs: row.local_ou_obs || undefined,
  status: row.status || 'agendado',
  realizadoEm: row.realizado_em || undefined,
  remarcadoDeId: row.remarcado_de_id || undefined,
  googleCalendarId: row.google_calendar_id || undefined,
  googleEventId: row.google_event_id || undefined,
  googleHtmlLink: row.google_html_link || undefined,
  googleMeetLink: row.google_meet_link || undefined,
  syncStatus: row.sync_status || 'local',
  syncErro: row.sync_erro || undefined,
  lastSyncedAt: row.last_synced_at || undefined,
  createdAt: row.created_at || undefined,
  updatedAt: row.updated_at || undefined,
});

export const obterAgendamentosCrm = async (): Promise<{
  agendamentos: CrmAgendamento[];
  usandoLocal: boolean;
}> => {
  const locais = lerLocal<CrmAgendamento>(LS_AGENDAMENTOS);
  try {
    const { data, error } = await supabase
      .from('crm_agendamentos')
      .select('*')
      .order('inicio_em', { ascending: false });

    if (error) {
      return { agendamentos: locais, usandoLocal: isTabelaAusente(error) };
    }
    const remotas = (data || []).map(mapAgendamentoRow);
    salvarLocal(LS_AGENDAMENTOS, remotas);
    return { agendamentos: remotas, usandoLocal: false };
  } catch {
    return { agendamentos: locais, usandoLocal: true };
  }
};

export const salvarAgendamentoCrm = async (agendamento: CrmAgendamento): Promise<void> => {
  const agora = new Date().toISOString();
  const registro: CrmAgendamento = {
    ...agendamento,
    modalidade: agendamento.modalidade || 'online',
    primeiroAtendimento: Boolean(agendamento.primeiroAtendimento),
    status: agendamento.status || 'agendado',
    syncStatus: agendamento.syncStatus || 'local',
    realizadoEm:
      agendamento.status === 'compareceu'
        ? agendamento.realizadoEm || agora
        : agendamento.realizadoEm,
    createdAt: agendamento.createdAt || agora,
    updatedAt: agora,
  };

  const locais = lerLocal<CrmAgendamento>(LS_AGENDAMENTOS);
  const idx = locais.findIndex((a) => a.id === registro.id);
  if (idx >= 0) {
    locais[idx] = registro;
  } else {
    locais.unshift(registro);
  }
  salvarLocal(LS_AGENDAMENTOS, locais);

  try {
    const { error } = await supabase.from('crm_agendamentos').upsert({
      id: registro.id,
      empresa_id: registro.empresaId,
      cliente_id: registro.clienteId || null,
      cliente_nome: registro.clienteNome || null,
      oportunidade_id: registro.oportunidadeId || null,
      vendedor_id: registro.vendedorId || null,
      vendedor_nome: registro.vendedorNome || null,
      titulo: registro.titulo,
      modalidade: registro.modalidade,
      primeiro_atendimento: registro.primeiroAtendimento,
      inicio_em: registro.inicioEm,
      fim_em: registro.fimEm,
      local_ou_obs: registro.localOuObs || null,
      status: registro.status,
      realizado_em: registro.realizadoEm || null,
      remarcado_de_id: registro.remarcadoDeId || null,
      google_calendar_id: registro.googleCalendarId || null,
      google_event_id: registro.googleEventId || null,
      google_html_link: registro.googleHtmlLink || null,
      google_meet_link: registro.googleMeetLink || null,
      sync_status: registro.syncStatus,
      sync_erro: registro.syncErro || null,
      last_synced_at: registro.lastSyncedAt || null,
      updated_at: agora,
    });
    if (error && !isTabelaAusente(error)) {
      console.warn('Aviso ao salvar agendamento CRM no Supabase:', error.message);
    }
  } catch (err) {
    console.warn('Erro ao salvar agendamento CRM no Supabase:', err);
  }
};

export const excluirAgendamentoCrm = async (id: string): Promise<void> => {
  const locais = lerLocal<CrmAgendamento>(LS_AGENDAMENTOS).filter((a) => a.id !== id);
  salvarLocal(LS_AGENDAMENTOS, locais);
  try {
    await supabase.from('crm_agendamentos').delete().eq('id', id);
  } catch {
    // ignore
  }
};

const formatarDataUtcGoogle = (iso?: string, fallbackMs = Date.now()): string => {
  const d = iso ? new Date(iso) : new Date(fallbackMs);
  const dt = Number.isNaN(d.getTime()) ? new Date(fallbackMs) : d;
  const yyyy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  const hh = String(dt.getUTCHours()).padStart(2, '0');
  const mi = String(dt.getUTCMinutes()).padStart(2, '0');
  const ss = String(dt.getUTCSeconds()).padStart(2, '0');
  return `${yyyy}${mm}${dd}T${hh}${mi}${ss}Z`;
};

const escaparTextoIcs = (texto: string): string =>
  (texto || '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');

export const gerarLinkGoogleAgenda = (ag: CrmAgendamento): string => {
  const inicioMs = new Date(ag.inicioEm).getTime();
  const inicioValido = Number.isNaN(inicioMs) ? Date.now() : inicioMs;
  const fimFallback = inicioValido + 45 * 60 * 1000;

  const dates = `${formatarDataUtcGoogle(ag.inicioEm, inicioValido)}/${formatarDataUtcGoogle(ag.fimEm, fimFallback)}`;
  const detalhesLinhas = [
    ag.clienteNome ? `Cliente: ${ag.clienteNome}` : '',
    ag.vendedorNome ? `Consultor: ${ag.vendedorNome}` : '',
    `Modalidade: ${ag.modalidade === 'presencial' ? 'Presencial' : 'Online'}${ag.primeiroAtendimento ? ' (1º Atendimento)' : ''}`,
    ag.googleMeetLink ? `Link da reunião: ${ag.googleMeetLink}` : '',
    ag.localOuObs ? `Observações: ${ag.localOuObs}` : '',
  ].filter(Boolean);

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: ag.titulo || (ag.clienteNome ? `Atendimento — ${ag.clienteNome}` : 'Atendimento Consórcio'),
    dates,
    details: detalhesLinhas.join('\n'),
  });

  const localizacao = ag.googleMeetLink || ag.localOuObs;
  if (localizacao) {
    params.set('location', localizacao);
  }

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
};

export const gerarConteudoIcsAgendamento = (ag: CrmAgendamento): string => {
  const inicioMs = new Date(ag.inicioEm).getTime();
  const inicioValido = Number.isNaN(inicioMs) ? Date.now() : inicioMs;
  const fimFallback = inicioValido + 45 * 60 * 1000;

  const dtStamp = formatarDataUtcGoogle(new Date().toISOString());
  const dtStart = formatarDataUtcGoogle(ag.inicioEm, inicioValido);
  const dtEnd = formatarDataUtcGoogle(ag.fimEm, fimFallback);
  const summary = ag.titulo || (ag.clienteNome ? `Atendimento — ${ag.clienteNome}` : 'Atendimento Consórcio');
  const description = [
    ag.clienteNome ? `Cliente: ${ag.clienteNome}` : '',
    ag.vendedorNome ? `Consultor: ${ag.vendedorNome}` : '',
    `Modalidade: ${ag.modalidade === 'presencial' ? 'Presencial' : 'Online'}${ag.primeiroAtendimento ? ' (1º Atendimento)' : ''}`,
    ag.googleMeetLink ? `Link da reunião: ${ag.googleMeetLink}` : '',
    ag.localOuObs ? `Observações: ${ag.localOuObs}` : '',
  ]
    .filter(Boolean)
    .join('\n');
  const location = ag.googleMeetLink || ag.localOuObs || '';

  const linhas = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Gestao de Parcelas CRM//Agenda Comercial//PT-BR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${escaparTextoIcs(ag.id)}@crm-consorcio.local`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    `SUMMARY:${escaparTextoIcs(summary)}`,
    description ? `DESCRIPTION:${escaparTextoIcs(description)}` : '',
    location ? `LOCATION:${escaparTextoIcs(location)}` : '',
    'STATUS:CONFIRMED',
    'END:VEVENT',
    'END:VCALENDAR',
  ].filter(Boolean);

  return `${linhas.join('\r\n')}\r\n`;
};

export const baixarArquivoIcsAgendamento = (ag: CrmAgendamento): void => {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const conteudo = gerarConteudoIcsAgendamento(ag);
  const blob = new Blob([conteudo], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const slug = (ag.titulo || ag.clienteNome || 'agendamento')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toLowerCase()
    .slice(0, 48);

  const link = document.createElement('a');
  link.href = url;
  link.download = `${slug || 'agendamento'}.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

// ============================================================================
// Fase 3 — Integração WhatsApp AtendeCon / n8n e Fila de Automação do Funil
// ============================================================================

const mapIntegracaoAtendeConRow = (row: any): CrmIntegracaoAtendeCon => ({
  empresaId: row.empresa_id,
  ativo: Boolean(row.ativo),
  provedor: row.provedor === 'n8n' ? 'n8n' : 'atendecon',
  baseUrl: row.base_url || undefined,
  endpointEnvio: row.endpoint_envio || '/send-message',
  apiToken: row.api_token || undefined,
  instanciaSessao: row.instancia_sessao || undefined,
  modoEnvioPadrao: row.modo_envio_padrao === 'automatico' ? 'automatico' : 'manual',
  horarioInicio: row.horario_inicio || '08:00',
  horarioFim: row.horario_fim || '19:00',
  webhookInboundSecret: row.webhook_inbound_secret || undefined,
  criarLeadInbound: row.criar_lead_inbound !== false,
  ultimoTesteEm: row.ultimo_teste_em || undefined,
  ultimoTesteOk: row.ultimo_teste_ok != null ? Boolean(row.ultimo_teste_ok) : undefined,
  updatedAt: row.updated_at || undefined,
});

const mapAutomacaoFilaRow = (row: any): CrmAutomacaoFilaItem => ({
  id: row.id,
  empresaId: row.empresa_id,
  regraCodigo: row.regra_codigo,
  escopo: row.escopo === 'pos_venda' ? 'pos_venda' : 'funil',
  clienteId: row.cliente_id || undefined,
  clienteNome: row.cliente_nome || undefined,
  oportunidadeId: row.oportunidade_id || undefined,
  agendamentoId: row.agendamento_id || undefined,
  telefone: row.telefone || undefined,
  mensagem: row.mensagem,
  status: row.status || 'pendente',
  modoEnvio: row.modo_envio === 'automatico' ? 'automatico' : 'manual',
  agendadoPara: row.agendado_para || undefined,
  enviadoEm: row.enviado_em || undefined,
  erroDetalhe: row.erro_detalhe || undefined,
  chaveDeduplicacao: row.chave_deduplicacao || undefined,
  createdAt: row.created_at || undefined,
});

export const construirConfigAtendeConPadrao = (empresaId: string): CrmIntegracaoAtendeCon => ({
  empresaId,
  ativo: false,
  provedor: 'atendecon',
  baseUrl: '',
  endpointEnvio: '/send-message',
  apiToken: '',
  instanciaSessao: '',
  modoEnvioPadrao: 'manual',
  horarioInicio: '08:00',
  horarioFim: '19:00',
  webhookInboundSecret: '',
  criarLeadInbound: true,
});

export const obterIntegracaoAtendeCon = async (
  empresaId: string
): Promise<{ config: CrmIntegracaoAtendeCon; usandoLocal: boolean }> => {
  const emp = empresaId || 'emp_vertex';
  const locais = lerLocal<CrmIntegracaoAtendeCon>(LS_INTEGRACAO_ATENDECON);
  const localEmp = locais.find((c) => c.empresaId === emp) || construirConfigAtendeConPadrao(emp);

  try {
    const { data, error } = await supabase
      .from('crm_integracao_atendecon')
      .select('*')
      .eq('empresa_id', emp)
      .maybeSingle();

    if (error) {
      return { config: localEmp, usandoLocal: isTabelaAusente(error) };
    }
    if (!data) {
      return { config: localEmp, usandoLocal: false };
    }

    const remoto = mapIntegracaoAtendeConRow(data);
    const atualizados = [remoto, ...locais.filter((c) => c.empresaId !== emp)];
    salvarLocal(LS_INTEGRACAO_ATENDECON, atualizados);
    return { config: remoto, usandoLocal: false };
  } catch {
    return { config: localEmp, usandoLocal: true };
  }
};

export const salvarIntegracaoAtendeCon = async (config: CrmIntegracaoAtendeCon): Promise<void> => {
  const agora = new Date().toISOString();
  const registro: CrmIntegracaoAtendeCon = {
    ...config,
    provedor: config.provedor === 'n8n' ? 'n8n' : 'atendecon',
    endpointEnvio: config.endpointEnvio || '/send-message',
    modoEnvioPadrao: config.modoEnvioPadrao === 'automatico' ? 'automatico' : 'manual',
    horarioInicio: config.horarioInicio || '08:00',
    horarioFim: config.horarioFim || '19:00',
    criarLeadInbound: config.criarLeadInbound !== false,
    updatedAt: agora,
  };

  const locais = lerLocal<CrmIntegracaoAtendeCon>(LS_INTEGRACAO_ATENDECON);
  const atualizados = [registro, ...locais.filter((c) => c.empresaId !== registro.empresaId)];
  salvarLocal(LS_INTEGRACAO_ATENDECON, atualizados);

  try {
    const { error } = await supabase.from('crm_integracao_atendecon').upsert({
      empresa_id: registro.empresaId,
      ativo: registro.ativo,
      provedor: registro.provedor,
      base_url: registro.baseUrl || null,
      endpoint_envio: registro.endpointEnvio || '/send-message',
      api_token: registro.apiToken || null,
      instancia_sessao: registro.instanciaSessao || null,
      modo_envio_padrao: registro.modoEnvioPadrao,
      horario_inicio: registro.horarioInicio || '08:00',
      horario_fim: registro.horarioFim || '19:00',
      webhook_inbound_secret: registro.webhookInboundSecret || null,
      criar_lead_inbound: registro.criarLeadInbound,
      ultimo_teste_em: registro.ultimoTesteEm || null,
      ultimo_teste_ok: registro.ultimoTesteOk ?? null,
      updated_at: agora,
    });
    if (error && !isTabelaAusente(error)) {
      console.warn('Aviso ao salvar integração AtendeCon no Supabase:', error.message);
    }
  } catch (err) {
    console.warn('Erro ao salvar integração AtendeCon no Supabase:', err);
  }
};

export const obterFilaAutomacaoCrm = async (): Promise<{
  fila: CrmAutomacaoFilaItem[];
  usandoLocal: boolean;
}> => {
  const locais = lerLocal<CrmAutomacaoFilaItem>(LS_AUTOMACAO_FILA);
  try {
    const { data, error } = await supabase
      .from('crm_automacao_fila')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(300);

    if (error) {
      return { fila: locais, usandoLocal: isTabelaAusente(error) };
    }
    const remotas = (data || []).map(mapAutomacaoFilaRow);
    salvarLocal(LS_AUTOMACAO_FILA, remotas);
    return { fila: remotas, usandoLocal: false };
  } catch {
    return { fila: locais, usandoLocal: true };
  }
};

export const salvarItemFilaAutomacaoCrm = async (item: CrmAutomacaoFilaItem): Promise<void> => {
  const agora = new Date().toISOString();
  const registro: CrmAutomacaoFilaItem = {
    ...item,
    escopo: item.escopo || 'funil',
    status: item.status || 'pendente',
    modoEnvio: item.modoEnvio || 'manual',
    agendadoPara: item.agendadoPara || agora,
    createdAt: item.createdAt || agora,
  };

  const locais = lerLocal<CrmAutomacaoFilaItem>(LS_AUTOMACAO_FILA);
  const idx = locais.findIndex(
    (f) =>
      f.id === registro.id ||
      (registro.chaveDeduplicacao && f.chaveDeduplicacao === registro.chaveDeduplicacao)
  );
  if (idx >= 0) {
    locais[idx] = { ...locais[idx], ...registro, id: locais[idx].id };
  } else {
    locais.unshift(registro);
  }
  salvarLocal(LS_AUTOMACAO_FILA, locais.slice(0, 300));

  try {
    const { error } = await supabase.from('crm_automacao_fila').upsert({
      id: registro.id,
      empresa_id: registro.empresaId,
      regra_codigo: registro.regraCodigo,
      escopo: registro.escopo || 'funil',
      cliente_id: registro.clienteId || null,
      cliente_nome: registro.clienteNome || null,
      oportunidade_id: registro.oportunidadeId || null,
      agendamento_id: registro.agendamentoId || null,
      telefone: registro.telefone || null,
      mensagem: registro.mensagem,
      status: registro.status,
      modo_envio: registro.modoEnvio,
      agendado_para: registro.agendadoPara || agora,
      enviado_em: registro.enviadoEm || null,
      erro_detalhe: registro.erroDetalhe || null,
      chave_deduplicacao: registro.chaveDeduplicacao || null,
      created_at: registro.createdAt || agora,
    });
    if (error && !isTabelaAusente(error)) {
      console.warn('Aviso ao salvar item na fila de automação CRM:', error.message);
    }
  } catch (err) {
    console.warn('Erro ao salvar item na fila de automação CRM:', err);
  }
};

export const excluirItemFilaAutomacaoCrm = async (id: string): Promise<void> => {
  const locais = lerLocal<CrmAutomacaoFilaItem>(LS_AUTOMACAO_FILA).filter((f) => f.id !== id);
  salvarLocal(LS_AUTOMACAO_FILA, locais);
  try {
    await supabase.from('crm_automacao_fila').delete().eq('id', id);
  } catch {
    // ignore
  }
};

const parseHoraMinutos = (hhmm?: string, fallbackMin = 480): number => {
  const match = /^(\d{1,2}):(\d{2})$/.exec((hhmm || '').trim());
  if (!match) return fallbackMin;
  const h = Math.min(23, Math.max(0, Number(match[1])));
  const m = Math.min(59, Math.max(0, Number(match[2])));
  return h * 60 + m;
};

export const estaDentroHorarioComercial = (
  config?: CrmIntegracaoAtendeCon | null,
  referencia: Date = new Date()
): boolean => {
  const inicioMin = parseHoraMinutos(config?.horarioInicio, 8 * 60);
  const fimMin = parseHoraMinutos(config?.horarioFim, 19 * 60);
  const atualMin = referencia.getHours() * 60 + referencia.getMinutes();

  if (inicioMin <= fimMin) {
    return atualMin >= inicioMin && atualMin <= fimMin;
  }
  // Janela que cruza meia-noite
  return atualMin >= inicioMin || atualMin <= fimMin;
};

const formatarTelefoneAtendeCon = (telefone: string): string => {
  const digitos = extrairDigitosTelefone(telefone);
  if (!digitos) return '';
  if (digitos.startsWith('55') && digitos.length >= 12) return digitos;
  if (digitos.length === 10 || digitos.length === 11) return `55${digitos}`;
  return digitos;
};

const montarUrlEndpoint = (baseUrl?: string, endpoint?: string): string => {
  const base = (baseUrl || '').trim().replace(/\/+$/, '');
  const ep = (endpoint || '').trim();
  if (!base) return '';
  if (!ep) return base;
  if (/^https?:\/\//i.test(ep)) return ep;
  return `${base}/${ep.replace(/^\/+/, '')}`;
};

export const dispararMensagemAtendeCon = async (
  config: CrmIntegracaoAtendeCon,
  params: {
    telefone: string;
    mensagem: string;
    clienteNome?: string;
    metadata?: Record<string, unknown>;
  }
): Promise<{ ok: boolean; status: number; resposta: string; externalMessageId?: string }> => {
  const numero = formatarTelefoneAtendeCon(params.telefone);
  if (!numero) {
    return { ok: false, status: 400, resposta: 'Telefone do destinatário inválido ou ausente.' };
  }
  const msg = (params.mensagem || '').trim();
  if (!msg) {
    return { ok: false, status: 400, resposta: 'Mensagem vazia.' };
  }

  const base = (config.baseUrl || '').trim();
  if (!/^https?:\/\//i.test(base)) {
    return {
      ok: false,
      status: 400,
      resposta: 'URL base da integração inválida. Configure http:// ou https://.',
    };
  }

  const urlJaEhEndpointCompleto = /\/v\d+\/api\/external\/|\/api\/external\//i.test(base);
  const endpointCustom = (config.endpointEnvio ?? '').trim();
  const endpoint =
    config.provedor === 'atendecon'
      ? urlJaEhEndpointCompleto && (!endpointCustom || endpointCustom === '/send-message')
        ? base.replace(/\/+$/, '')
        : montarUrlEndpoint(base, endpointCustom)
      : montarUrlEndpoint(base, endpointCustom && endpointCustom !== '/send-message' ? endpointCustom : '');

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (config.apiToken?.trim()) {
    headers.Authorization = `Bearer ${config.apiToken.trim()}`;
  }

  const bodyPayload =
    config.provedor === 'atendecon'
      ? urlJaEhEndpointCompleto
        ? {
            body: msg,
            number: numero,
            externalKey: String(params.metadata?.externalKey || `crm_${Date.now()}`),
          }
        : {
            number: numero,
            body: msg,
            message: msg,
            token: config.apiToken || undefined,
            session: config.instanciaSessao || undefined,
            ...(params.metadata ? { metadata: params.metadata } : {}),
          }
      : {
          provedor: 'n8n',
          number: numero,
          telefone: numero,
          body: msg,
          mensagem: msg,
          clienteNome: params.clienteNome || undefined,
          session: config.instanciaSessao || undefined,
          empresaId: config.empresaId,
          ...(params.metadata || {}),
        };

  try {
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(bodyPayload),
    });
    const rawText = await resp.text().catch(() => '');
    let parsed: any = null;
    try {
      parsed = rawText ? JSON.parse(rawText) : null;
    } catch {
      parsed = null;
    }

    const externalMessageId =
      parsed?.id ||
      parsed?.messageId ||
      parsed?.message_id ||
      parsed?.key?.id ||
      parsed?.data?.id ||
      undefined;

    if (!resp.ok) {
      return {
        ok: false,
        status: resp.status,
        resposta: `HTTP ${resp.status}${rawText ? `: ${rawText.slice(0, 180)}` : ''}`,
      };
    }

    return {
      ok: true,
      status: resp.status,
      resposta: rawText ? rawText.slice(0, 180) : 'Mensagem aceita pelo provedor.',
      externalMessageId: externalMessageId ? String(externalMessageId) : undefined,
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      resposta: `Falha de rede/CORS ao enviar mensagem: ${(err as Error).message}`,
    };
  }
};

const formatarHoraLocal = (iso?: string): string => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

export const avaliarGatilhosFunilParaFila = (params: {
  empresaId: string;
  regras: CrmRegraAutomacao[];
  oportunidades: CrmOportunidade[];
  etapas: CrmEtapaFunil[];
  clientes: Cliente[];
  agendamentos: CrmAgendamento[];
  filaExistente: CrmAutomacaoFilaItem[];
  configAtendeCon?: CrmIntegracaoAtendeCon | null;
  agora?: Date;
}): CrmAutomacaoFilaItem[] => {
  const {
    empresaId,
    regras,
    oportunidades,
    etapas,
    clientes,
    agendamentos,
    filaExistente,
    configAtendeCon,
    agora = new Date(),
  } = params;

  const agoraMs = agora.getTime();
  const agoraIso = agora.toISOString();
  const hojeIso = formatarDataISO(agora);

  const regrasFunilAtivas = regras.filter(
    (r) =>
      r.empresaId === empresaId &&
      r.ativo &&
      (r.escopo === 'funil' ||
        r.gatilho === 'etapa_entrou' ||
        r.gatilho === 'etapa_parado_dias' ||
        r.gatilho === 'agendamento_lembrete' ||
        r.gatilho === 'agendamento_nao_compareceu')
  );

  if (regrasFunilAtivas.length === 0) return [];

  const chavesExistentes = new Set<string>(
    filaExistente
      .filter((f) => f.empresaId === empresaId && f.chaveDeduplicacao)
      .map((f) => f.chaveDeduplicacao as string)
  );

  const clienteMap = new Map<string, Cliente>(clientes.map((c) => [c.id, c]));
  const etapaMap = new Map<string, CrmEtapaFunil>(etapas.map((e) => [e.id, e]));
  const novosItens: CrmAutomacaoFilaItem[] = [];

  const adicionarSeNovo = (item: CrmAutomacaoFilaItem) => {
    if (item.chaveDeduplicacao && chavesExistentes.has(item.chaveDeduplicacao)) return;
    if (item.chaveDeduplicacao) chavesExistentes.add(item.chaveDeduplicacao);
    novosItens.push(item);
  };

  for (const regra of regrasFunilAtivas) {
    const modoEnvio = regra.modoEnvio || configAtendeCon?.modoEnvioPadrao || 'manual';

    if (regra.gatilho === 'etapa_entrou' || regra.gatilho === 'etapa_parado_dias') {
      const delayDias = Math.max(0, Number(regra.delayDias ?? (regra.gatilho === 'etapa_parado_dias' ? 2 : 0)));

      for (const op of oportunidades) {
        if (op.empresaId !== empresaId || op.status !== 'aberta') continue;
        if (regra.etapaId && op.etapaId !== regra.etapaId) continue;

        const etapa = etapaMap.get(op.etapaId);
        if (etapa && (etapa.tipo === 'ganho' || etapa.tipo === 'perdido')) continue;

        const refIso = op.etapaAlteradaEm || op.updatedAt || op.createdAt;
        const refMs = refIso ? new Date(refIso).getTime() : NaN;
        if (Number.isNaN(refMs)) continue;

        const diffDias = (agoraMs - refMs) / (1000 * 60 * 60 * 24);

        if (regra.gatilho === 'etapa_entrou') {
          // Considera entradas recentes (últimos 7 dias) para não inundar com leads antigos
          if (diffDias < 0 || diffDias > 7) continue;
        } else {
          if (diffDias < delayDias) continue;
        }

        const cli = clienteMap.get(op.clienteId);
        const telefone = cli?.telefone;
        const clienteNome = op.clienteNome || cli?.nome || 'Cliente';
        const dataRefChave = (refIso || hojeIso).slice(0, 10);
        const chaveDedup =
          regra.gatilho === 'etapa_entrou'
            ? `funil_entrou_${regra.codigo}_${op.id}_${op.etapaId}`
            : `funil_parado_${regra.codigo}_${op.id}_${op.etapaId}_${dataRefChave}`;

        const mensagem = interpolarTemplateRegua(regra.templateMensagem, {
          cliente: clienteNome,
          vendedor: op.vendedorNome,
          administradora: op.administradoraNome,
          valorParcela: op.valorParcelaEstimado,
          etapa: etapa?.nome || 'Funil',
          segmento: op.segmento,
          credito: op.valorCreditoEstimado,
        });

        adicionarSeNovo({
          id: `fil_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          empresaId,
          regraCodigo: regra.codigo,
          escopo: 'funil',
          clienteId: op.clienteId,
          clienteNome,
          oportunidadeId: op.id,
          telefone,
          mensagem,
          status: 'pendente',
          modoEnvio,
          agendadoPara: agoraIso,
          chaveDeduplicacao: chaveDedup,
          createdAt: agoraIso,
        });
      }
    }

    if (regra.gatilho === 'agendamento_lembrete') {
      for (const ag of agendamentos) {
        if (ag.empresaId !== empresaId || ag.status !== 'agendado') continue;
        const inicioMs = new Date(ag.inicioEm).getTime();
        if (Number.isNaN(inicioMs)) continue;

        const antecedenciaHoras = Math.max(1, Number(regra.antecedenciaHoras ?? 24));
        const horasAteReuniao = (inicioMs - agoraMs) / (1000 * 60 * 60);
        // Lembrete para reuniões futuras dentro da janela de antecedência configurada
        if (horasAteReuniao < 0 || horasAteReuniao > antecedenciaHoras) continue;

        const cli = ag.clienteId ? clienteMap.get(ag.clienteId) : undefined;
        const clienteNome = ag.clienteNome || cli?.nome || 'Cliente';
        const dataReuniaoIso = formatarDataISO(new Date(inicioMs));
        const horaReuniao = formatarHoraLocal(ag.inicioEm);
        const chaveDedup = `agend_lembrete_${regra.codigo}_${ag.id}_${dataReuniaoIso}`;

        const mensagem = interpolarTemplateRegua(regra.templateMensagem, {
          cliente: clienteNome,
          vendedor: ag.vendedorNome,
          dataReuniao: dataReuniaoIso,
          horaReuniao,
          linkMeet: ag.googleMeetLink || ag.googleHtmlLink,
        });

        adicionarSeNovo({
          id: `fil_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          empresaId,
          regraCodigo: regra.codigo,
          escopo: 'funil',
          clienteId: ag.clienteId,
          clienteNome,
          oportunidadeId: ag.oportunidadeId,
          agendamentoId: ag.id,
          telefone: cli?.telefone,
          mensagem,
          status: 'pendente',
          modoEnvio,
          agendadoPara: agoraIso,
          chaveDeduplicacao: chaveDedup,
          createdAt: agoraIso,
        });
      }
    }

    if (regra.gatilho === 'agendamento_nao_compareceu') {
      for (const ag of agendamentos) {
        if (ag.empresaId !== empresaId || ag.status !== 'nao_compareceu') continue;
        const refMs = new Date(ag.updatedAt || ag.inicioEm).getTime();
        if (Number.isNaN(refMs)) continue;

        const diffDias = (agoraMs - refMs) / (1000 * 60 * 60 * 24);
        if (diffDias < 0 || diffDias > 7) continue;

        const cli = ag.clienteId ? clienteMap.get(ag.clienteId) : undefined;
        const clienteNome = ag.clienteNome || cli?.nome || 'Cliente';
        const dataReuniaoIso = formatarDataISO(new Date(ag.inicioEm));
        const horaReuniao = formatarHoraLocal(ag.inicioEm);
        const chaveDedup = `agend_noshow_${regra.codigo}_${ag.id}`;

        const mensagem = interpolarTemplateRegua(regra.templateMensagem, {
          cliente: clienteNome,
          vendedor: ag.vendedorNome,
          dataReuniao: dataReuniaoIso,
          horaReuniao,
          linkMeet: ag.googleMeetLink || ag.googleHtmlLink,
        });

        adicionarSeNovo({
          id: `fil_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          empresaId,
          regraCodigo: regra.codigo,
          escopo: 'funil',
          clienteId: ag.clienteId,
          clienteNome,
          oportunidadeId: ag.oportunidadeId,
          agendamentoId: ag.id,
          telefone: cli?.telefone,
          mensagem,
          status: 'pendente',
          modoEnvio,
          agendadoPara: agoraIso,
          chaveDeduplicacao: chaveDedup,
          createdAt: agoraIso,
        });
      }
    }
  }

  return novosItens;
};
