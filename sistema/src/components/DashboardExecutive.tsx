import React, { useMemo } from "react";
import {
  Activity,
  AlertTriangle,
  Bug,
  CalendarClock,
  CheckCircle2,
  CircleDollarSign,
  ShieldAlert,
  TrendingDown,
  Users,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  buildCalendarHelpers,
  computeEVM,
  fmtBRL0,
  fmtDateBR,
  fmtNum,
  type AgileMetrics,
  type EVMSummary,
  type NetworkResult,
  type ScenarioSimulation,
} from "../engine/calculations";
import type { CsvRow, ProjectDatabase } from "../types/project";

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
  void scenarios;

  const violacoesAlcada = governance.mudancasAuditadas.filter((m) => !m.conformeAlcada).length;
  const ptsPedidosDiretos = governance.pedidosDiretos.reduce((a, p) => a + Number(p.pontos || 0), 0);
  const desvioCusto = evm.entTotal - evm.ontTotal;
  const desvioPct = evm.ontTotal > 0 ? (desvioCusto / evm.ontTotal) * 100 : 0;
  const reservaCobre = governance.reservaContingencia >= governance.exposicaoTotalVme;

  const lastFunil = db["37_funil_piloto_semanal"][db["37_funil_piloto_semanal"].length - 1];
  const lastPulso = db["35_pulso_equipe"][db["35_pulso_equipe"].length - 1];
  const totalDefeitos = db["24_defeitos"].length;
  const openImpsCount = db["22_impedimentos"].filter((i) => !i.data_fechamento).length;

  const folhaMensal = useMemo(
    () =>
      db["39_cargos_salarios"].reduce((acc, r) => {
        const rem = Number(r.remuneracao_mensal_rs || 0);
        const encRaw = Number(r.encargos_pct || 0);
        const enc = encRaw > 1 ? encRaw / 100 : encRaw;
        const ben = Number(r.beneficios_mensais_rs || 0);
        return acc + rem * (1 + enc) + ben;
      }, 0),
    [db]
  );

  const totalHoras = useMemo(
    () =>
      db["18_apontamento_horas"].reduce(
        (acc, h) => acc + Number(h.horas_normais || 0) + Number(h.horas_extras || 0),
        0
      ),
    [db]
  );

  // Curva S mensal (R$ mil) até a data de status
  const curvaS = useMemo(() => {
    const calH = buildCalendarHelpers(db["11_calendario"]);
    const dates = [
      "2026-02-28",
      "2026-03-31",
      "2026-04-30",
      "2026-05-31",
      "2026-06-30",
      "2026-07-31",
      "2026-08-31",
      "2026-09-25",
      "2026-10-30",
      "2026-11-13",
    ].filter((d) => d <= statusDate);

    return dates.map((d) => {
      const e = computeEVM(db, d, calH, network);
      return {
        data: fmtDateBR(d).slice(0, 5),
        vp: Math.round(e.vpTotal / 1000),
        va: Math.round(e.vaTotal / 1000),
        cr: Math.round(e.crTotal / 1000),
      };
    });
  }, [db, statusDate, network]);

  const backlogPct =
    agile.itensTotaisBacklog > 0
      ? (agile.itensConcluidosTotal / agile.itensTotaisBacklog) * 100
      : 0;

  return (
    <div className="space-y-5">
      {/* Linha 1: 4 Indicadores Executivos Principais */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <button
          type="button"
          onClick={() => onNavigate("network")}
          className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4 text-left transition hover:border-sky-500/50"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-400">
            <span>Término previsto</span>
            <CalendarClock className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2 text-2xl font-bold tabular-nums text-white">
            {fmtDateBR(network.forecastEndDate)}
          </div>
          <div className="mt-1 text-xs text-amber-300">
            +{network.atrasoContratualDu} du vs. contrato (22/01/2027)
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("evm")}
          className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4 text-left transition hover:border-sky-500/50"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-400">
            <span>Custo previsto (ENT)</span>
            <CircleDollarSign className="h-4 w-4 text-rose-400" />
          </div>
          <div className="mt-2 text-2xl font-bold tabular-nums text-white">{fmtMi(evm.entTotal)}</div>
          <div className="mt-1 text-xs text-rose-300">
            +{fmtNum(desvioPct, 1)}% vs. orçamento ({fmtMi(evm.ontTotal)})
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("evm")}
          className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4 text-left transition hover:border-sky-500/50"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-400">
            <span>Índices EVM (IDP · IDC)</span>
            <Activity className="h-4 w-4 text-sky-400" />
          </div>
          <div className="mt-2 text-2xl font-bold tabular-nums text-white">
            {fmtNum(evm.idpTotal, 2)} <span className="text-slate-600">·</span>{" "}
            <span className={evm.idcTotal < 0.85 ? "text-rose-300" : "text-emerald-300"}>
              {fmtNum(evm.idcTotal, 2)}
            </span>
          </div>
          <div className="mt-1 text-xs text-slate-400">
            VA {fmtMi(evm.vaTotal)} · CR {fmtMi(evm.crTotal)}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("agile")}
          className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4 text-left transition hover:border-sky-500/50"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-400">
            <span>Ritmo ágil & Backlog</span>
            <TrendingDown className="h-4 w-4 text-sky-400" />
          </div>
          <div className="mt-2 text-2xl font-bold tabular-nums text-white">
            {fmtNum(agile.velocidadeMedia, 1)}{" "}
            <span className="text-xs font-normal text-slate-400">pts/sprint</span>
          </div>
          <div className="mt-1 text-xs text-slate-400">
            {fmtNum(backlogPct, 0)}% entregue · R2 {fmtDateBR(agile.dataPrevistaR2).slice(0, 5)} · R3{" "}
            {fmtDateBR(agile.dataPrevistaR3).slice(0, 5)}
          </div>
        </button>
      </div>

      {/* Linha 2: 4 Indicadores de Controle Operacional */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => onNavigate("governance")}
          className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 text-left transition hover:border-sky-500/50"
        >
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <ShieldAlert className="h-4 w-4 text-amber-400" />
            Riscos abertos (VME)
          </div>
          <div className="mt-1 text-lg font-bold tabular-nums text-white">
            {fmtBRL0(governance.exposicaoTotalVme)}
          </div>
          <div className={`mt-0.5 text-xs ${reservaCobre ? "text-emerald-400" : "text-rose-300"}`}>
            Reserva: {fmtBRL0(governance.reservaContingencia)}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("governance")}
          className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 text-left transition hover:border-sky-500/50"
        >
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <AlertTriangle className="h-4 w-4 text-rose-400" />
            Escopo & Alçadas
          </div>
          <div className="mt-1 text-lg font-bold tabular-nums text-white">
            {governance.pedidosDiretos.length} dir. · {violacoesAlcada} alç.
          </div>
          <div className="mt-0.5 text-xs text-slate-400">
            {ptsPedidosDiretos} pts diretos · {violacoesAlcada} SMs fora do limite
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("agile")}
          className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 text-left transition hover:border-sky-500/50"
        >
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Bug className="h-4 w-4 text-sky-400" />
            Qualidade & Piloto
          </div>
          <div className="mt-1 text-lg font-bold tabular-nums text-white">
            NPS {lastFunil?.nps ?? "—"} · {totalDefeitos} bugs
          </div>
          <div className="mt-0.5 text-xs text-slate-400">
            Pulso {lastPulso?.satisfacao_media ?? "—"}/5 · {openImpsCount} imped.
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("people")}
          className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 text-left transition hover:border-sky-500/50"
        >
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Users className="h-4 w-4 text-sky-400" />
            Equipe & Folha Mensal
          </div>
          <div className="mt-1 text-lg font-bold tabular-nums text-white">{fmtBRL0(folhaMensal)}</div>
          <div className="mt-0.5 text-xs text-slate-400">
            {db["04_equipe"].length} pessoas · {fmtNum(totalHoras, 1)} h
          </div>
        </button>
      </div>

      {/* Linha 3: 2 Gráficos Gerenciais Principais */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-white">Curva S — Evolução Financeira (R$ mil)</h2>
              <p className="text-xs text-slate-400">Valor Planejado (VP) × Valor Agregado (VA) × Custo Real (CR)</p>
            </div>
            <CheckCircle2 className="h-4 w-4 text-sky-400" />
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={curvaS}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="data" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} />
                <Tooltip contentStyle={{ backgroundColor: "#0e1620", borderColor: "#1e2b3a", fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line type="monotone" dataKey="vp" name="VP (Planejado)" stroke="#64748b" strokeWidth={2} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="va" name="VA (Agregado)" stroke="#2dd4bf" strokeWidth={2.5} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="cr" name="CR (Custo Real)" stroke="#b85d53" strokeWidth={2.2} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <div className="mb-3">
            <h2 className="text-sm font-semibold text-white">Velocidade por Sprint (Story Points)</h2>
            <p className="text-xs text-slate-400">Pontos concluídos por sprint × meta de linha de base (17,3 pts)</p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={agile.velocidadesSprints}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="id" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} />
                <Tooltip contentStyle={{ backgroundColor: "#0e1620", borderColor: "#1e2b3a", fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <ReferenceLine y={17.3} stroke="#b89456" strokeDasharray="4 4" />
                <Bar dataKey="pontosPlanejados" name="Na Sprint" fill="#1e3a5f" radius={[4, 4, 0, 0]} />
                <Bar dataKey="pontosConcluidos" name="Concluídos" fill="#139297" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};
