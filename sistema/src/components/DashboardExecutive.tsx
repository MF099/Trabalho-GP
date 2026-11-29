import React from "react";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Bug,
  FileSpreadsheet,
  GitBranch,
  Smartphone,
  CalendarClock,
  CheckCircle2,
  CircleDollarSign,
  Compass,
  ShieldAlert,
  TrendingDown,
  Users,
} from "lucide-react";
import {
  computeControlChecks,
  fmtBRL0,
  fmtDateBR,
  fmtNum,
  type AgileMetrics,
  type EVMSummary,
  type NetworkResult,
  type ScenarioSimulation,
} from "../engine/calculations";
import type { CsvRow, ProjectDatabase } from "../types/project";
import { Detalhes } from "./ui";

interface Props {
  db: ProjectDatabase;
  statusDate: string;
  network: NetworkResult;
  evm: EVMSummary;
  agile: AgileMetrics;
  scenarios: ScenarioSimulation[];
  governance: {
    exposicaoTotalVme: number;
    reservaContingencia: number;
    mudancasAuditadas: { id_mudanca: string; conformeAlcada: boolean }[];
    pedidosDiretos: CsvRow[];
    bugsDePedidosDiretos: CsvRow[];
  };
  onNavigate: (tab: string) => void;
}

/** "R$ 3,97 mi" — leitura rápida para o comitê. */
const fmtMi = (v: number) => `R$ ${fmtNum(v / 1_000_000, 2)} mi`;

export const DashboardExecutive: React.FC<Props> = ({
  db,
  statusDate,
  network,
  evm,
  agile,
  scenarios,
  governance,
  onNavigate,
}) => {
  const controls = computeControlChecks(db);
  const is1311 = statusDate >= "2026-11-13";
  const bestCombined = [...scenarios].sort((a, b) => b.resultadoLiquido - a.resultadoLiquido)[0];
  const nomeCenario = (s?: ScenarioSimulation) =>
    s
      ? s.scenarioIds
          .map((id) => db["43_cenarios"].find((c) => c.id_cenario === id)?.nome_cenario ?? id)
          .join(" + ")
      : "";

  const mudancasForaAlcada = governance.mudancasAuditadas.filter((m) => !m.conformeAlcada);
  const violacoesAlcada = mudancasForaAlcada.length;
  const ptsPedidosDiretos = governance.pedidosDiretos.reduce((a, p) => a + Number(p.pontos || 0), 0);
  const desvioCusto = evm.entTotal - evm.ontTotal;
  const desvioPct = evm.ontTotal > 0 ? (desvioCusto / evm.ontTotal) * 100 : 0;
  const reservaCobre = governance.reservaContingencia >= governance.exposicaoTotalVme;

  // ---- Duas trilhas: preditiva (EAP/ProjectLibre) e ágil (backlog/Jira) ----
  const actById = new Map(network.activities.map((a) => [a.id, a]));
  const atividadesPred = network.activities.filter((a) => a.tipo === "ESTIMADA");
  const predConcluidas = atividadesPred.filter((a) => a.situacao === "CONCLUIDA").length;
  const pct = (v: number, t: number) => (t > 0 ? (v / t) * 100 : 0);
  const pontosTotais = agile.pontosConcluidosTotal + agile.pontosRestantesR3;
  const trilhas = [
    {
      nome: "Frente preditiva",
      ferramenta: "EAP · ProjectLibre",
      descricao: "Regulatório, parcerias, equipamentos, conteúdo, piloto e lançamento",
      entregue: pct(evm.vaPred, evm.ontPred),
      detalhe: `${predConcluidas} de ${atividadesPred.length} atividades concluídas`,
      idc: evm.idcPred,
      idp: evm.idpPred,
      orcamento: evm.ontPred,
    },
    {
      nome: "Frente ágil",
      ferramenta: "Backlog · Jira",
      descricao: "Aplicativo: 8 épicos entregues em 3 releases",
      entregue: pct(evm.vaAgil, evm.ontAgil),
      detalhe: `${agile.pontosConcluidosTotal} de ${pontosTotais} pontos concluídos`,
      idc: evm.idcAgil,
      idp: evm.idpAgil,
      orcamento: evm.ontAgil,
    },
  ];
  const interfaces = [
    { marco: "A40", release: "Release 1 (MVP)", libera: "Piloto com 40 oficinas (A27)" },
    { marco: "A41", release: "Release 2", libera: "Testes finais → entrada em operação (A32 → A35)" },
    { marco: "A42", release: "Release 3", libera: "Encerramento do projeto (A39)" },
  ].map((i) => {
    const a = actById.get(i.marco);
    const status = !a
      ? "—"
      : a.situacao === "CONCLUIDA"
      ? "Entregue"
      : a.criticaForecast
      ? "No caminho crítico"
      : `Folga de ${a.forecastFolga} du`;
    return { ...i, data: a ? fmtDateBR(a.forecastEndDate) : "—", status };
  });
  const releaseCritica = interfaces.find((i) => i.status === "No caminho crítico");

  const controlesOk = controls.filter((c) => {
    const target = is1311 ? c.esperado1311 : c.esperado3010;
    return Math.abs(c.obtido - target) < 0.05;
  }).length;

  const lastFunil = db["37_funil_piloto_semanal"][db["37_funil_piloto_semanal"].length - 1];
  const lastPulso = db["35_pulso_equipe"][db["35_pulso_equipe"].length - 1];
  const folhaMensal = db["39_cargos_salarios"].reduce((acc, r) => {
    const rem = Number(r.remuneracao_mensal_rs || 0);
    const encRaw = Number(r.encargos_pct || 0);
    const enc = encRaw > 1 ? encRaw / 100 : encRaw;
    const ben = Number(r.beneficios_mensais_rs || 0);
    return acc + rem * (1 + enc) + ben;
  }, 0);
  const totalHoras = db["18_apontamento_horas"].reduce(
    (acc, h) => acc + Number(h.horas_normais || 0) + Number(h.horas_extras || 0),
    0
  );
  const totalDefeitos = db["24_defeitos"].length;
  const openImpsCount = db["22_impedimentos"].filter((i) => !i.data_fechamento).length;

  void releaseCritica;

  return (
    <div className="space-y-6">
      <section aria-labelledby="project-summary" className="mare-summary rounded-3xl border border-sky-500/30 p-4 sm:p-6">
        <h2 id="project-summary" className="mb-5 text-2xl font-semibold tracking-tight text-white">Visão do projeto</h2>
        <div className="grid gap-3 md:grid-cols-3">
          <div className="rounded-xl border border-white/12 bg-slate-950/50 p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-200">
                Quando termina?
              </span>
              <CalendarClock className="h-5 w-5 text-amber-400" />
            </div>
            <div className="mt-3 text-3xl font-semibold tracking-tight tabular-nums text-white">{fmtDateBR(network.forecastEndDate)}</div>
            <p className="mt-1 text-sm text-slate-300">
              <strong className="text-amber-300">{network.atrasoContratualDu} dias úteis</strong> depois do prazo do
              contrato (22/01/2027).
            </p>
          </div>

          <div className="rounded-xl border border-white/12 bg-slate-950/50 p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-200">
                Quanto vai custar?
              </span>
              <CircleDollarSign className="h-5 w-5 text-rose-400" />
            </div>
            <div className="mt-3 text-3xl font-semibold tracking-tight tabular-nums text-white">{fmtMi(evm.entTotal)}</div>
            <p className="mt-1 text-sm text-slate-300">
              <strong className="text-rose-300">{fmtNum(desvioPct, 0)}% acima</strong> do orçamento aprovado (
              {fmtMi(evm.ontTotal)}).
            </p>
          </div>

          <div className="rounded-xl border border-white/12 bg-slate-950/50 p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-200">
                O que decidir agora?
              </span>
              <Compass className="h-5 w-5 text-[#2dd4bf]" />
            </div>
            <div className="mt-3 text-xl font-semibold tracking-tight text-white">
              {bestCombined ? `${bestCombined.idKey} · ${nomeCenario(bestCombined)}` : "Simular cenários"}
            </div>
            <p className="mt-1 text-sm text-slate-300">
              Cenário com melhor saldo entre retorno financeiro e custo do atraso.
            </p>
            <button
              onClick={() => onNavigate("scenarios")}
              className="mt-4 rounded-lg bg-sky-300 px-3 py-2 text-xs font-bold text-slate-950 transition hover:bg-sky-400"
            >
              Comparar cenários →
            </button>
          </div>
        </div>
      </section>

      {/* Duas trilhas: o término depende das duas juntas */}
      <section aria-labelledby="duas-trilhas" className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
        <h2 id="duas-trilhas" className="text-lg font-bold text-white">Duas trilhas, um projeto</h2>
        <p className="text-xs text-slate-400">
          A ágil é a frente maior; a preditiva é menor, mas as releases são marcos da rede dela — o término depende das duas.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
          {trilhas.map((t) => (
            <div key={t.nome} className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold text-white">{t.nome}</div>
                  <div className="text-[11px] text-slate-400">{t.descricao}</div>
                </div>
                <span className="shrink-0 rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-slate-300">
                  {t.ferramenta}
                </span>
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="text-2xl font-semibold tabular-nums text-white">{fmtNum(t.entregue, 0)}%</span>
                <span className="text-xs text-slate-400">do valor entregue · orçamento {fmtMi(t.orcamento)}</span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div className="h-full rounded-full bg-sky-400" style={{ width: `${Math.min(100, t.entregue)}%` }} />
              </div>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-300">
                <span>{t.detalhe}</span>
                <span>
                  IDC <strong className={t.idc < 0.9 ? "text-rose-300" : "text-emerald-300"}>{fmtNum(t.idc, 2)}</strong>
                </span>
                <span>
                  IDP <strong className={t.idp < 0.9 ? "text-amber-300" : "text-emerald-300"}>{fmtNum(t.idp, 2)}</strong>
                </span>
              </div>
            </div>
          ))}
        </div>

        <h3 className="mt-5 text-sm font-semibold text-white">Onde as trilhas se encontram</h3>
        <p className="text-xs text-slate-400">Cada release do aplicativo libera uma etapa da frente preditiva.</p>
        <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-3">
          {interfaces.map((i) => (
            <div
              key={i.marco}
              className={`rounded-xl border p-3 text-xs ${
                i.status === "No caminho crítico"
                  ? "border-rose-500/50 bg-rose-950/20"
                  : i.status === "Entregue"
                  ? "border-emerald-500/30 bg-emerald-950/15"
                  : "border-slate-800 bg-slate-950/60"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-white">
                  {i.release} <span className="font-mono text-slate-400">({i.marco})</span>
                </span>
                <span className="font-mono text-slate-300">{i.data}</span>
              </div>
              <div className="mt-1 text-slate-300">→ {i.libera}</div>
              <div
                className={`mt-2 font-semibold ${
                  i.status === "No caminho crítico" ? "text-rose-300" : i.status === "Entregue" ? "text-emerald-300" : "text-slate-400"
                }`}
              >
                {i.status}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="quick-access">
        <h2 id="quick-access" className="mb-3 text-lg font-semibold text-white">Acesso rápido</h2>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {[
            { id: "entry", label: "Registrar lançamentos", icon: FileSpreadsheet },
            { id: "network", label: "Consultar cronograma", icon: GitBranch },
            { id: "mockups", label: "Explorar protótipo", icon: Smartphone },
          ].map(({ id, label, icon: Icon }) => (
            <button key={id} onClick={() => onNavigate(id)} className="group flex min-h-14 items-center gap-3 rounded-xl border border-slate-700 bg-slate-900 p-3 text-left text-sm font-semibold text-slate-100 transition hover:border-sky-400 hover:bg-sky-950">
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-sky-500/15 text-sky-300">
                <Icon aria-hidden="true" className="size-4" />
              </span>
              <span className="flex-1">{label}</span>
              <ArrowUpRight aria-hidden="true" className="size-4 shrink-0 text-slate-400 group-hover:text-sky-300" />
            </button>
          ))}
        </div>
      </section>

      {/* Todos os indicadores de controle do projeto */}
      <section aria-labelledby="project-kpis" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 id="project-kpis" className="text-lg font-semibold text-white">Indicadores de controle do projeto</h2>
            <p className="text-xs text-slate-400">Clique em qualquer indicador para abrir a tela detalhada.</p>
          </div>
          <span className="rounded-full bg-sky-500/15 px-3 py-1 text-xs font-medium text-sky-300">
            Data de status: {fmtDateBR(statusDate)}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <button
            type="button"
            onClick={() => onNavigate("network")}
            className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-left transition hover:border-sky-500/50"
          >
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <CalendarClock className="h-4 w-4 text-amber-400" />
              Desempenho de prazo (IDP)
            </div>
            <div className="mt-1 text-xl font-bold tabular-nums text-white">{fmtNum(evm.idpTotal, 3)}</div>
            <div className="mt-1 text-xs text-slate-400">
              Atraso: +{network.atrasoContratualDu} du · {fmtBRL0(network.atrasoContratualDu * 5400)}
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate("evm")}
            className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-left transition hover:border-sky-500/50"
          >
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <Activity className="h-4 w-4 text-rose-400" />
              Desempenho de custo (IDC)
            </div>
            <div className="mt-1 text-xl font-bold tabular-nums text-white">{fmtNum(evm.idcTotal, 3)}</div>
            <div className="mt-1 text-xs text-slate-400">
              VA {fmtMi(evm.vaTotal)} · CR {fmtMi(evm.crTotal)}
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate("agile")}
            className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-left transition hover:border-sky-500/50"
          >
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <TrendingDown className="h-4 w-4 text-sky-400" />
              Ritmo da equipe ágil
            </div>
            <div className="mt-1 text-xl font-bold tabular-nums text-white">
              {fmtNum(agile.velocidadeMedia, 1)} <span className="text-xs font-normal text-slate-400">pts/sprint</span>
            </div>
            <div className="mt-1 text-xs text-slate-400">
              R2: {fmtDateBR(agile.dataPrevistaR2)} · R3: {fmtDateBR(agile.dataPrevistaR3)}
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate("agile")}
            className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-left transition hover:border-sky-500/50"
          >
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              Backlog entregue
            </div>
            <div className="mt-1 text-xl font-bold tabular-nums text-white">
              {agile.itensTotaisBacklog > 0
                ? `${fmtNum((agile.itensConcluidosTotal / agile.itensTotaisBacklog) * 100, 0)}%`
                : "—"}
            </div>
            <div className="mt-1 text-xs text-slate-400">
              {agile.itensConcluidosTotal}/{agile.itensTotaisBacklog} itens · {agile.pontosConcluidosTotal} pts
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate("governance")}
            className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-left transition hover:border-sky-500/50"
          >
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <ShieldAlert className="h-4 w-4 text-amber-400" />
              Riscos abertos (VME)
            </div>
            <div className="mt-1 text-xl font-bold tabular-nums text-white">{fmtBRL0(governance.exposicaoTotalVme)}</div>
            <div className={`mt-1 text-xs ${reservaCobre ? "text-emerald-400" : "text-rose-300"}`}>
              Reserva: {fmtBRL0(governance.reservaContingencia)} ({reservaCobre ? "cobre" : "insuficiente"})
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate("governance")}
            className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-left transition hover:border-sky-500/50"
          >
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <AlertTriangle className="h-4 w-4 text-rose-400" />
              Escopo & Alçadas
            </div>
            <div className="mt-1 text-xl font-bold tabular-nums text-white">
              {governance.pedidosDiretos.length} dir. · {violacoesAlcada} alç.
            </div>
            <div className="mt-1 text-xs text-slate-400">
              {ptsPedidosDiretos} pts diretos · {mudancasForaAlcada.length} SMs acima do limite
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate("agile")}
            className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-left transition hover:border-sky-500/50"
          >
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <Bug className="h-4 w-4 text-sky-400" />
              Qualidade & Piloto
            </div>
            <div className="mt-1 text-xl font-bold tabular-nums text-white">
              NPS {lastFunil?.nps ?? "—"} · {totalDefeitos} bugs
            </div>
            <div className="mt-1 text-xs text-slate-400">
              Pulso {lastPulso?.satisfacao_media ?? "—"}/5 · {openImpsCount} impedimento(s)
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate("people")}
            className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-left transition hover:border-sky-500/50"
          >
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <Users className="h-4 w-4 text-sky-400" />
              Equipe & Folha Mensal
            </div>
            <div className="mt-1 text-xl font-bold tabular-nums text-white">{fmtBRL0(folhaMensal)}</div>
            <div className="mt-1 text-xs text-slate-400">
              {db["04_equipe"].length} pessoas · {fmtNum(totalHoras, 1)} h apontadas
            </div>
          </button>
        </div>
      </section>

      {/* Conferência dos 13 Números de Controle do Dossiê */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-white">Conferência dos dados</h2>
            <p className="text-xs text-slate-400">
              <strong className={controlesOk === controls.length ? "text-emerald-300" : "text-amber-300"}>
                {controlesOk} de {controls.length}
              </strong>{" "}
              números de controle do dossiê batem com a data de status {fmtDateBR(statusDate)}.
            </p>
          </div>
          <button
            onClick={() => onNavigate("entry")}
            className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
          >
            Ir para Lançamentos
          </button>
        </div>
        <Detalhes titulo="Ver os 13 números de controle" className="mt-3">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 pr-3">Controle</th>
                  <th className="py-2 pr-3 text-right">No sistema</th>
                  <th className="py-2 pr-3 text-right">Meta 30/10</th>
                  <th className="py-2 pr-3 text-right">Meta 13/11</th>
                  <th className="py-2 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {controls.map((c) => {
                  const fmt = (v: number) =>
                    c.format === "brl"
                      ? v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
                      : c.format === "dec1"
                      ? fmtNum(v, 1)
                      : String(Math.round(v));
                  const target = is1311 ? c.esperado1311 : c.esperado3010;
                  const ok = Math.abs(c.obtido - target) < 0.05;
                  return (
                    <tr key={c.label} className="hover:bg-slate-800/30">
                      <td className="py-1.5 pr-3 text-slate-200">{c.label}</td>
                      <td className="py-1.5 pr-3 text-right font-mono font-semibold text-white">{fmt(c.obtido)}</td>
                      <td className="py-1.5 pr-3 text-right font-mono text-slate-400">{fmt(c.esperado3010)}</td>
                      <td className="py-1.5 pr-3 text-right font-mono text-slate-400">{fmt(c.esperado1311)}</td>
                      <td className="py-1.5 text-center">
                        {ok ? (
                          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                            ✓ Confere
                          </span>
                        ) : (
                          <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
                            Δ {fmtNum(c.obtido - target, 2)}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Detalhes>
      </div>
    </div>
  );
};
