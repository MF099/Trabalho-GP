import React, { useMemo, useState } from "react";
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
  CheckCircle2,
  GitBranch,
  Layers,
  Play,
  RotateCcw,
  Sliders,
  Users,
} from "lucide-react";
import {
  fmtBRL0,
  fmtDateBR,
  fmtNum,
  leversFromPreset,
  num,
  simulateCustomLevers,
  type AgileMetrics,
  type CalendarHelpers,
  type CustomScenarioLevers,
  type EVMSummary,
  type NetworkResult,
  type ScenarioSimulation,
} from "../engine/calculations";
import type { AuditEntry, ProjectDatabase } from "../types/project";

interface Props {
  db: ProjectDatabase;
  statusDate: string;
  calH: CalendarHelpers;
  agile: AgileMetrics;
  evm: EVMSummary;
  network: NetworkResult;
  scenarios: ScenarioSimulation[];
  operador?: string;
  appliedScenarioLabel?: string | null;
  onApplyScenarioToProject?: (levers: CustomScenarioLevers, log: AuditEntry) => void;
  onRestoreC1?: () => void;
}

const LINE_COLORS: Record<string, string> = {
  SIM: "#38bdf8",
  C1: "#94a3b8",
  C2: "#b85d53",
  C3: "#b89456",
  C4: "#2dd4bf",
  C5: "#60a5fa",
  C6: "#a78bfa",
  "C2+C4": "#f472b6",
  "C2+C6": "#34d399",
  "C2+C3": "#fbbf24",
  "C2+C5": "#c084fc",
};

export const ScenarioSimulatorView: React.FC<Props> = ({
  db,
  statusDate,
  calH,
  agile,
  evm,
  network,
  scenarios,
  operador = "Gestor",
  appliedScenarioLabel = null,
  onApplyScenarioToProject,
  onRestoreC1,
}) => {
  const [levers, setLevers] = useState<CustomScenarioLevers>(() =>
    leversFromPreset(db, ["C4"])
  );
  const [chartKeys, setChartKeys] = useState<string[]>(["C1", "C3", "C4", "SIM"]);
  const [applyMsg, setApplyMsg] = useState<string>("");

  const c1 = useMemo(
    () => scenarios.find((s) => s.idKey === "C1") ?? scenarios[0],
    [scenarios]
  );

  const simResult = useMemo(
    () => simulateCustomLevers(db, statusDate, calH, agile, evm, network, levers),
    [db, statusDate, calH, agile, evm, network, levers]
  );

  const loadPreset = (ids: string[]) => {
    setLevers(leversFromPreset(db, ids));
    setApplyMsg("");
  };

  const toggleActMod = (key: string) => {
    setLevers((prev) => {
      const exists = prev.actModKeys.includes(key);
      const nextActs = exists
        ? prev.actModKeys.filter((k) => k !== key)
        : [...prev.actModKeys, key];
      return {
        ...prev,
        label: "Personalizado",
        presetIds: [],
        actModKeys: nextActs,
        anteciparOnda1: nextActs.includes("C6:N05") ? prev.anteciparOnda1 : false,
      };
    });
  };

  const toggleBackMod = (key: string) => {
    setLevers((prev) => {
      const exists = prev.backModKeys.includes(key);
      const nextBack = exists
        ? prev.backModKeys.filter((k) => k !== key)
        : [...prev.backModKeys, key];
      return {
        ...prev,
        label: "Personalizado",
        presetIds: [],
        backModKeys: nextBack,
      };
    });
  };

  const toggleChartKey = (key: string) => {
    setChartKeys((prev) => {
      if (prev.includes(key)) {
        return prev.length > 1 ? prev.filter((k) => k !== key) : prev;
      }
      return [...prev, key];
    });
  };

  const handleApplyToProject = () => {
    if (!onApplyScenarioToProject) return;
    const label = levers.label || "Simulação Personalizada";
    const normalizedLevers: CustomScenarioLevers = { ...levers, label };
    const log: AuditEntry = {
      id: `${Date.now()}`,
      timestamp: new Date().toISOString(),
      registradoPor: operador,
      tipo: "DECISAO_CENARIO",
      resumo: `Cenário ${label} aplicado ao projeto (Término ${fmtDateBR(simResult.terminoPrevistoDate)}, ENT ${fmtBRL0(simResult.entCenario)})`,
      dados: { label, levers: normalizedLevers },
    };
    onApplyScenarioToProject(normalizedLevers, log);
    setApplyMsg(
      `Decisão "${label}" aplicada ao projeto! Término previsto agora é ${fmtDateBR(simResult.terminoPrevistoDate)} e Custo previsto (ENT) agora é ${fmtBRL0(simResult.entCenario)} em todas as abas.`
    );
  };

  const deltaDu = simResult.atrasoContratualDu - (c1?.atrasoContratualDu ?? 0);
  const deltaEnt = simResult.entCenario - (c1?.entCenario ?? 0);
  const deltaVpl = simResult.vpl - (c1?.vpl ?? 0);
  const deltaRes = simResult.resultadoLiquido - (c1?.resultadoLiquido ?? 0);

  // Séries para os 2 gráficos comparativos (cenários marcados + Simulação Atual se "SIM" estiver ativo)
  const chartSeries = useMemo(() => {
    const list: { key: string; name: string; sim: ScenarioSimulation }[] = [];
    for (const k of chartKeys) {
      if (k === "SIM") {
        list.push({
          key: "SIM",
          name: `Simulado (${levers.label})`,
          sim: simResult,
        });
      } else {
        const found = scenarios.find((s) => s.idKey === k);
        if (found) list.push({ key: k, name: k, sim: found });
      }
    }
    return list;
  }, [chartKeys, scenarios, simResult, levers.label]);

  const cashFlowChart = useMemo(() => {
    const base = c1?.fluxoAnual ?? [];
    return base.map((row, idx) => {
      const point: Record<string, string | number> = { ano: `Ano ${row.ano}` };
      for (const item of chartSeries) {
        point[item.key] = Math.round((item.sim.fluxoAnual[idx]?.fluxoAcumulado ?? 0) / 1000);
      }
      return point;
    });
  }, [c1, chartSeries]);

  const barData = useMemo(
    () =>
      chartSeries.map((item) => ({
        nome: item.key === "SIM" ? `★ ${levers.label}` : item.key,
        VPL: Math.round(item.sim.vpl / 1000),
        Resultado: Math.round(item.sim.resultadoLiquido / 1000),
      })),
    [chartSeries, levers.label]
  );

  return (
    <div className="space-y-6">
      {/* Banner de Cenário Aplicado ao Projeto */}
      {appliedScenarioLabel && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/40 bg-emerald-950/30 px-4 py-3 text-xs">
          <div className="flex items-center gap-2 text-emerald-200">
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            <span>
              <strong>Decisão ativa no projeto:</strong> Cenário{" "}
              <span className="font-mono font-bold text-white">{appliedScenarioLabel}</span> aplicado às tabelas de
              cronograma e backlog.
            </span>
          </div>
          {onRestoreC1 && (
            <button
              type="button"
              onClick={() => {
                onRestoreC1();
                setApplyMsg("Projeto restaurado para a situação original (C1 em 13/11/2026).");
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Restaurar Plano Original (C1)
            </button>
          )}
        </div>
      )}

      {applyMsg && (
        <div className="rounded-xl border border-sky-500/30 bg-sky-950/30 px-4 py-2.5 text-xs font-medium text-sky-200">
          {applyMsg}
        </div>
      )}

      {/* BLOCO 1: MESA DE SIMULAÇÃO DO GESTOR (Presets + Alavancas Reais) */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <Sliders className="h-4 w-4 text-sky-400" />
              <h2 className="text-base font-bold text-white">Mesa de Simulação e Decisão do Gestor</h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-400">
              Carregue uma proposta do dossiê (C1 a C6) ou altere manualmente qualquer alavanca de prazo, escopo,
              equipe e receita para testar decisões em tempo real.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[11px] text-slate-400">Carregar proposta:</span>
            {[["C1"], ["C2"], ["C3"], ["C4"], ["C5"], ["C6"], ["C2", "C4"], ["C2", "C6"], ["C2", "C3"]].map((ids) => {
              const key = ids.join("+");
              const isLoaded = levers.label === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => loadPreset(ids)}
                  className={`rounded-lg px-2.5 py-1.5 font-mono text-xs font-bold transition ${
                    isLoaded
                      ? "bg-sky-500 text-white"
                      : "border border-slate-700 bg-slate-950 text-slate-300 hover:bg-slate-800"
                  }`}
                >
                  {key}
                </button>
              );
            })}
          </div>
        </div>

        {/* 3 Colunas de Alavancas Reais do Projeto */}
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
          {/* Coluna A: Alavancas de Cronograma e Rede (Tabela 44) */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            <div className="mb-2.5 flex items-center gap-2 text-xs font-bold text-white">
              <GitBranch className="h-4 w-4 text-amber-400" />
              1. Ações no Cronograma (Tab. 44)
            </div>
            <div className="space-y-2 text-xs">
              {db["44_cenario_atividades"].map((a) => {
                const key = `${a.id_cenario}:${a.id_atividade}`;
                const checked = levers.actModKeys.includes(key);
                const custo = num(a.custo_adicional_rs);
                return (
                  <label
                    key={key}
                    className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-2 transition ${
                      checked
                        ? "border-sky-500/50 bg-sky-950/25 text-white"
                        : "border-slate-800/80 bg-slate-900/40 text-slate-300 hover:border-slate-700"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleActMod(key)}
                      className="mt-0.5 rounded border-slate-600"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-mono text-[11px] font-bold text-sky-300">
                          [{a.id_cenario}] {a.id_atividade} · {a.acao === "ALTERAR_DURACAO" ? `Comprimir p/ ${a.duracao_du} du` : a.acao === "EXCLUIR" ? "Cortar atividade" : `Nova (${a.duracao_du} du)`}
                        </span>
                        <span className={`font-mono text-[11px] ${custo > 0 ? "text-rose-300" : "text-emerald-300"}`}>
                          {custo >= 0 ? `+${fmtBRL0(custo)}` : fmtBRL0(custo)}
                        </span>
                      </div>
                      <div className="line-clamp-1 text-[11px] text-slate-400">{a.nome_atividade}</div>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Coluna B: Alavancas de Escopo / Backlog (Tabela 45) */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            <div className="mb-2.5 flex items-center justify-between text-xs font-bold text-white">
              <span className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-sky-400" />
                2. Ações no Backlog do App (Tab. 45)
              </span>
              <span className="font-mono text-[11px] text-slate-400">
                +{simResult.ptsIncl} / −{simResult.ptsExcl} pts
              </span>
            </div>
            <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1 text-xs">
              {db["45_cenario_backlog"].map((b) => {
                const key = `${b.id_cenario}:${b.id_item}`;
                const checked = levers.backModKeys.includes(key);
                const isCut = b.acao === "EXCLUIR";
                return (
                  <label
                    key={key}
                    className={`flex cursor-pointer items-start gap-2 rounded-lg border p-2 transition ${
                      checked
                        ? "border-sky-500/50 bg-sky-950/25 text-white"
                        : "border-slate-800/80 bg-slate-900/40 text-slate-300 hover:border-slate-700"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleBackMod(key)}
                      className="mt-0.5 rounded border-slate-600"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-mono text-[11px] font-bold text-sky-300">
                          [{b.id_cenario}] {b.id_item} ({b.id_release})
                        </span>
                        <span className={`font-mono text-[10px] font-bold ${isCut ? "text-amber-300" : "text-emerald-300"}`}>
                          {isCut ? `CORTAR −${b.pontos} pts` : `INCLUIR +${b.pontos} pts`}
                        </span>
                      </div>
                      <div className="line-clamp-1 text-[11px] text-slate-400">{b.titulo}</div>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Coluna C: Equipe Ágil (Tabela 46) e Parâmetros de Negócio (Tabela 43) */}
          <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            <div className="flex items-center gap-2 text-xs font-bold text-white">
              <Users className="h-4 w-4 text-emerald-400" />
              3. Reforço de Equipe & Negócio (Tab. 43/46)
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                  + Desenvolvedores PL
                </label>
                <input
                  type="number"
                  min={0}
                  max={5}
                  value={levers.extraDevs}
                  onChange={(e) =>
                    setLevers((p) => ({ ...p, label: "Personalizado", presetIds: [], extraDevs: Number(e.target.value) }))
                  }
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                />
                <span className="text-[10px] text-slate-500">+3,2 pts/sp · R$ 16,1k/mês</span>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                  + Analistas QA PL
                </label>
                <input
                  type="number"
                  min={0}
                  max={4}
                  value={levers.extraQas}
                  onChange={(e) =>
                    setLevers((p) => ({ ...p, label: "Personalizado", presetIds: [], extraQas: Number(e.target.value) }))
                  }
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                />
                <span className="text-[10px] text-slate-500">+1,3 pts/sp · R$ 13,1k/mês</span>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                  Meses de reforço
                </label>
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={levers.mesesReforco}
                  onChange={(e) =>
                    setLevers((p) => ({ ...p, label: "Personalizado", presetIds: [], mesesReforco: Number(e.target.value) }))
                  }
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                  Variação Benefício (%)
                </label>
                <input
                  type="number"
                  step="0.5"
                  value={levers.varBeneficioPct}
                  onChange={(e) =>
                    setLevers((p) => ({
                      ...p,
                      label: "Personalizado",
                      presetIds: [],
                      varBeneficioPct: Number(e.target.value),
                    }))
                  }
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                  Custo Op. Extra (R$/ano)
                </label>
                <input
                  type="number"
                  step="1000"
                  value={levers.varCustoOpAnual}
                  onChange={(e) =>
                    setLevers((p) => ({
                      ...p,
                      label: "Personalizado",
                      presetIds: [],
                      varCustoOpAnual: Number(e.target.value),
                    }))
                  }
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                  Invest. Extra (R$)
                </label>
                <input
                  type="number"
                  step="1000"
                  value={levers.invAdicional}
                  onChange={(e) =>
                    setLevers((p) => ({
                      ...p,
                      label: "Personalizado",
                      presetIds: [],
                      invAdicional: Number(e.target.value),
                    }))
                  }
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                />
              </div>
            </div>

            <label className="flex cursor-pointer items-center gap-2 pt-1 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={levers.anteciparOnda1}
                onChange={(e) =>
                  setLevers((p) => ({
                    ...p,
                    label: "Personalizado",
                    presetIds: [],
                    anteciparOnda1: e.target.checked,
                  }))
                }
              />
              <span>Antecipar 50% do benefício na 1ª onda (N05 · C6)</span>
            </label>
          </div>
        </div>

        {/* Painel de Resultado Instantâneo da Simulação + Botão Aplicar ao Projeto */}
        <div className="mt-4 rounded-2xl border border-sky-500/40 bg-slate-950/90 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-sky-400">
                Resultado da Simulação Atual: {levers.label}
              </span>
              <p className="text-xs text-slate-400">
                Comparação direta com o cenário de referência C1 (Seguir como está)
              </p>
            </div>
            {onApplyScenarioToProject && (
              <button
                type="button"
                onClick={handleApplyToProject}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-500"
              >
                <Play className="h-3.5 w-3.5" /> Aplicar esta Decisão ao Projeto
              </button>
            )}
          </div>

          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
              <div className="text-[11px] text-slate-400">Novo término</div>
              <div className="mt-0.5 font-mono text-base font-bold text-white">
                {fmtDateBR(simResult.terminoPrevistoDate)}
              </div>
              <div className={`text-[11px] ${deltaDu <= 0 ? "text-emerald-400" : "text-amber-300"}`}>
                {simResult.atrasoContratualDu} du ({deltaDu > 0 ? `+${deltaDu}` : deltaDu} du vs C1)
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
              <div className="text-[11px] text-slate-400">Custo final (ENT)</div>
              <div className="mt-0.5 font-mono text-base font-bold text-white">{fmtBRL0(simResult.entCenario)}</div>
              <div className={`text-[11px] ${deltaEnt <= 0 ? "text-emerald-400" : "text-rose-300"}`}>
                {deltaEnt >= 0 ? `+${fmtBRL0(deltaEnt)}` : fmtBRL0(deltaEnt)} vs C1
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
              <div className="text-[11px] text-slate-400">Custo do atraso</div>
              <div className="mt-0.5 font-mono text-base font-bold text-rose-300">{fmtBRL0(simResult.custoAtraso)}</div>
              <div className="text-[11px] text-slate-400">{simResult.atrasoContratualDu} du × R$ 5.400</div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
              <div className="text-[11px] text-slate-400">VPL (TMA 14%)</div>
              <div className="mt-0.5 font-mono text-base font-bold text-emerald-300">{fmtBRL0(simResult.vpl)}</div>
              <div className={`text-[11px] ${deltaVpl >= 0 ? "text-emerald-400" : "text-rose-300"}`}>
                {deltaVpl >= 0 ? `+${fmtBRL0(deltaVpl)}` : fmtBRL0(deltaVpl)} vs C1
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
              <div className="text-[11px] text-slate-400">Resultado (VPL − Atraso)</div>
              <div className="mt-0.5 font-mono text-base font-bold text-sky-300">
                {fmtBRL0(simResult.resultadoLiquido)}
              </div>
              <div className={`text-[11px] font-semibold ${deltaRes >= 0 ? "text-emerald-400" : "text-rose-300"}`}>
                {deltaRes >= 0 ? `+${fmtBRL0(deltaRes)}` : fmtBRL0(deltaRes)} vs C1
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
              <div className="text-[11px] text-slate-400">Payback & Velocidade</div>
              <div className="mt-0.5 font-mono text-base font-bold text-white">
                {simResult.paybackAnos ? `${fmtNum(simResult.paybackAnos, 2)} anos` : ">7 anos"}
              </div>
              <div className="text-[11px] text-slate-400">Vel. {fmtNum(simResult.velFinal, 1)} pts/sp</div>
            </div>
          </div>
        </div>
      </div>

      {/* BLOCO 2: COMPARADOR VISUAL NOS GRÁFICOS */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-white">Comparar Cenários nos Gráficos</h3>
            <p className="text-xs text-slate-400">
              Ative ou desative quais cenários aparecem nos gráficos abaixo (incluindo sua Simulação Atual).
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[
              { k: "SIM", label: `★ Simulado (${levers.label})` },
              { k: "C1", label: "C1" },
              { k: "C2", label: "C2" },
              { k: "C3", label: "C3" },
              { k: "C4", label: "C4" },
              { k: "C5", label: "C5" },
              { k: "C6", label: "C6" },
              { k: "C2+C4", label: "C2+C4" },
              { k: "C2+C6", label: "C2+C6" },
            ].map((item) => {
              const active = chartKeys.includes(item.k);
              const col = LINE_COLORS[item.k] ?? "#38bdf8";
              return (
                <button
                  key={item.k}
                  type="button"
                  onClick={() => toggleChartKey(item.k)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                    active
                      ? "border-sky-400 bg-sky-500/15 text-white"
                      : "border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: col }} />
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            <h4 className="mb-2 text-xs font-semibold text-white">Fluxo de Caixa Acumulado (Ano 0 a Ano 7 · R$ mil)</h4>
            <div className="h-68 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={cashFlowChart}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="ano" stroke="#94a3b8" fontSize={11} />
                  <YAxis stroke="#94a3b8" fontSize={11} />
                  <ReferenceLine y={0} stroke="#475569" strokeDasharray="3 3" />
                  <Tooltip
                    contentStyle={{ backgroundColor: "#0e1620", borderColor: "#1e2b3a", fontSize: 12 }}
                    formatter={(v: number) => [`R$ ${fmtNum(v, 0)} mil`, ""]}
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  {chartSeries.map((item) => (
                    <Line
                      key={item.key}
                      type="monotone"
                      dataKey={item.key}
                      name={item.name}
                      stroke={LINE_COLORS[item.key] ?? "#38bdf8"}
                      strokeWidth={item.key === "SIM" ? 3 : 2}
                      dot={{ r: item.key === "SIM" ? 4 : 3 }}
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            <h4 className="mb-2 text-xs font-semibold text-white">VPL × Resultado Líquido (R$ mil)</h4>
            <div className="h-68 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={barData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="nome" stroke="#94a3b8" fontSize={11} />
                  <YAxis stroke="#94a3b8" fontSize={11} />
                  <ReferenceLine y={0} stroke="#475569" strokeDasharray="3 3" />
                  <Tooltip
                    contentStyle={{ backgroundColor: "#0e1620", borderColor: "#1e2b3a", fontSize: 12 }}
                    formatter={(v: number) => [`R$ ${fmtNum(v, 0)} mil`, ""]}
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="VPL" name="VPL (14% a.a.)" fill="#139297" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Resultado" name="Resultado (VPL − Atraso)" fill="#b89456" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
