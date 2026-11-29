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
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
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

  // Gráfico 1: Percentual Planejado × Concluído por Frente (Preditiva, Ágil, Total)
  const avancoFrentes = useMemo(() => {
    const pct = (v: number, t: number) => (t > 0 ? Math.round((v / t) * 1000) / 10 : 0);
    return [
      {
        frente: "Frente Preditiva",
        planejado: pct(evm.vpPred, evm.ontPred),
        concluido: pct(evm.vaPred, evm.ontPred),
      },
      {
        frente: "Frente Ágil",
        planejado: pct(evm.vpAgil, evm.ontAgil),
        concluido: pct(evm.vaAgil, evm.ontAgil),
      },
      {
        frente: "Projeto Total",
        planejado: pct(evm.vpTotal, evm.ontTotal),
        concluido: pct(evm.vaTotal, evm.ontTotal),
      },
    ];
  }, [evm]);

  // Gráfico 2: Percentual Concluído por Épico do Produto Digital (EP01–EP08)
  const avancoEpicos = useMemo(() => {
    return db["13_epicos"].map((ep) => {
      const itens = db["14_backlog_itens"].filter((b) => b.id_epico === ep.id_epico);
      const ptsTot = itens.reduce((a, b) => a + Number(b.pontos || 0), 0);
      const ptsDone = itens
        .filter((b) => b.status === "CONCLUIDO" && (!b.data_conclusao || b.data_conclusao <= statusDate))
        .reduce((a, b) => a + Number(b.pontos || 0), 0);
      return {
        epico: ep.id_epico,
        nome: `${ep.id_epico} — ${ep.nome_epico}`,
        concluido: ptsTot > 0 ? Math.round((ptsDone / ptsTot) * 100) : 0,
        ptsDone,
        ptsTot,
      };
    });
  }, [db, statusDate]);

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

      {/* Linha 3: 2 Gráficos Gerenciais Exclusivos (sem repetição com outras abas) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-white">Avanço Planejado × Concluído por Frente (%)</h2>
              <p className="text-xs text-slate-400">Percentual de valor planejado vs. entregue em cada frente</p>
            </div>
            <CheckCircle2 className="h-4 w-4 text-sky-400" />
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={avancoFrentes}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="frente" stroke="#94a3b8" fontSize={11} />
                <YAxis domain={[0, 100]} stroke="#94a3b8" fontSize={11} unit="%" />
                <Tooltip
                  contentStyle={{ backgroundColor: "#0e1620", borderColor: "#1e2b3a", fontSize: 12 }}
                  formatter={(v: number) => [`${fmtNum(v, 1)}%`, ""]}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="planejado" name="Planejado (%)" fill="#1e3a5f" radius={[4, 4, 0, 0]} />
                <Bar dataKey="concluido" name="Concluído (%)" fill="#139297" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <div className="mb-3">
            <h2 className="text-sm font-semibold text-white">Conclusão por Épico do Produto (%)</h2>
            <p className="text-xs text-slate-400">Percentual de story points concluídos em cada épico (EP01–EP08)</p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={avancoEpicos} layout="vertical" margin={{ left: 6, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis type="number" domain={[0, 100]} stroke="#94a3b8" fontSize={11} unit="%" />
                <YAxis type="category" dataKey="epico" stroke="#94a3b8" fontSize={11} width={44} />
                <Tooltip
                  contentStyle={{ backgroundColor: "#0e1620", borderColor: "#1e2b3a", fontSize: 12 }}
                  labelFormatter={(_, payload) => payload?.[0]?.payload?.nome ?? ""}
                  formatter={(v: number) => [`${v}%`, "Concluído"]}
                />
                <Bar dataKey="concluido" name="Concluído (%)" fill="#2dd4bf" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};
