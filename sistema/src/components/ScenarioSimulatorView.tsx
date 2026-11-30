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
import { CheckCircle2 } from "lucide-react";
import {
  fmtBRL0,
  fmtDateBR,
  fmtNum,
  type AgileMetrics,
  type CalendarHelpers,
  type EVMSummary,
  type NetworkResult,
  type ScenarioSimulation,
} from "../engine/calculations";
import type { ProjectDatabase } from "../types/project";

interface Props {
  db: ProjectDatabase;
  statusDate: string;
  calH: CalendarHelpers;
  agile: AgileMetrics;
  evm: EVMSummary;
  network: NetworkResult;
  scenarios: ScenarioSimulation[];
}

const LINE_COLORS: Record<string, string> = {
  C1: "#94a3b8",
  C2: "#b85d53",
  C3: "#b89456",
  C4: "#2dd4bf",
  C5: "#60a5fa",
  C6: "#a78bfa",
  "C2+C4": "#f472b6",
  "C2+C6": "#38bdf8",
  "C2+C3": "#fbbf24",
  "C2+C5": "#c084fc",
  "C2+C3+C6": "#818cf8",
  "C2+C5+C6": "#fb923c",
};

export const ScenarioSimulatorView: React.FC<Props> = ({
  db,
  scenarios,
}) => {
  const [activeKeys, setActiveKeys] = useState<string[]>(["C1", "C3", "C4"]);

  const toggleKey = (key: string) => {
    setActiveKeys((prev) => {
      if (prev.includes(key)) {
        return prev.length > 1 ? prev.filter((k) => k !== key) : prev;
      }
      return [...prev, key];
    });
  };

  const scenMap = useMemo(
    () => new Map(scenarios.map((s) => [s.idKey, s])),
    [scenarios]
  );

  const mainScenarios = useMemo(
    () => scenarios.filter((s) => s.scenarioIds.length === 1),
    [scenarios]
  );

  const comboScenarios = useMemo(
    () => scenarios.filter((s) => s.scenarioIds.length > 1),
    [scenarios]
  );

  const activeScenarios = useMemo(
    () => activeKeys.map((k) => scenMap.get(k)).filter(Boolean) as ScenarioSimulation[],
    [activeKeys, scenMap]
  );

  const bestResult = useMemo(
    () => Math.max(...scenarios.map((s) => s.resultadoLiquido)),
    [scenarios]
  );

  // Gráfico 1: Fluxo de caixa acumulado apenas dos cenários ativados
  const cashFlowChart = useMemo(() => {
    const base = scenarios[0]?.fluxoAnual ?? [];
    return base.map((row, idx) => {
      const point: Record<string, string | number> = { ano: `Ano ${row.ano}` };
      for (const s of activeScenarios) {
        point[s.idKey] = Math.round((s.fluxoAnual[idx]?.fluxoAcumulado ?? 0) / 1000);
      }
      return point;
    });
  }, [scenarios, activeScenarios]);

  // Gráfico 2: VPL e Resultado Líquido apenas dos cenários ativados
  const barData = useMemo(
    () =>
      activeScenarios.map((s) => ({
        nome: s.idKey,
        VPL: Math.round(s.vpl / 1000),
        Resultado: Math.round(s.resultadoLiquido / 1000),
      })),
    [activeScenarios]
  );

  const nomeCurto = (s: ScenarioSimulation) =>
    s.scenarioIds
      .map((id) => db["43_cenarios"].find((c) => c.id_cenario === id)?.nome_cenario ?? id)
      .join(" + ");

  return (
    <div className="space-y-6">
      {/* Seletor de Cenários para Comparar nos Gráficos */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-white">Selecione os cenários para comparar no gráfico</h2>
            <p className="text-xs text-slate-400">
              Clique nos botões para adicionar ou remover cenários da comparação visual.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setActiveKeys(["C1", "C3", "C4"])}
              className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-700"
            >
              Padrão (C1, C3, C4)
            </button>
            <button
              type="button"
              onClick={() => setActiveKeys(["C1", "C2", "C3", "C4", "C5", "C6"])}
              className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-700"
            >
              Todos (C1–C6)
            </button>
          </div>
        </div>

        {/* 6 Cenários principais */}
        <div className="grid grid-cols-2 gap-2 md:grid-cols-3 lg:grid-cols-6">
          {mainScenarios.map((s) => {
            const active = activeKeys.includes(s.idKey);
            const col = LINE_COLORS[s.idKey] ?? "#2dd4bf";
            const isBest = Math.abs(s.resultadoLiquido - bestResult) < 1;
            return (
              <button
                key={s.idKey}
                type="button"
                onClick={() => toggleKey(s.idKey)}
                className={`rounded-xl border p-3 text-left transition ${
                  active
                    ? "border-sky-400/70 bg-slate-900 text-white shadow-sm"
                    : "border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700 hover:text-slate-200"
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="flex items-center gap-1.5 font-mono text-xs font-bold">
                    <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ backgroundColor: col }} />
                    {s.idKey}
                  </span>
                  {active && <CheckCircle2 className="h-3.5 w-3.5 text-sky-400" />}
                </div>
                <div className="mt-1 line-clamp-1 text-xs font-semibold">{nomeCurto(s)}</div>
                <div className="mt-1 text-[10px] text-slate-400">
                  {fmtDateBR(s.terminoPrevistoDate)} {isBest && <span className="text-emerald-400">· Melhor saldo</span>}
                </div>
              </button>
            );
          })}
        </div>

        {/* Combinações */}
        {comboScenarios.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-800 pt-3">
            <span className="text-[11px] font-medium text-slate-400">Combinações:</span>
            {comboScenarios.map((s) => {
              const active = activeKeys.includes(s.idKey);
              const col = LINE_COLORS[s.idKey] ?? "#38bdf8";
              return (
                <button
                  key={s.idKey}
                  type="button"
                  onClick={() => toggleKey(s.idKey)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                    active
                      ? "border-sky-400/70 bg-sky-500/15 text-white"
                      : "border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700 hover:text-slate-200"
                  }`}
                >
                  <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: col }} />
                  {s.idKey}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 2 Gráficos Comparativos Interativos */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <h3 className="mb-3 text-sm font-semibold text-white">Fluxo de caixa acumulado (R$ mil)</h3>
          <div className="h-72 w-full">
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
                {activeScenarios.map((s) => (
                  <Line
                    key={s.idKey}
                    type="monotone"
                    dataKey={s.idKey}
                    name={s.idKey}
                    stroke={LINE_COLORS[s.idKey] ?? "#2dd4bf"}
                    strokeWidth={2.5}
                    dot={{ r: 3 }}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <h3 className="mb-3 text-sm font-semibold text-white">VPL × Resultado Líquido (R$ mil)</h3>
          <div className="h-72 w-full">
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

      {/* Cards Resumo dos Cenários Selecionados */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {activeScenarios.map((s) => {
          const col = LINE_COLORS[s.idKey] ?? "#2dd4bf";
          const isBest = Math.abs(s.resultadoLiquido - bestResult) < 1;
          return (
            <div
              key={s.idKey}
              className={`rounded-2xl border p-4 ${
                isBest ? "border-emerald-500/40 bg-emerald-950/15" : "border-slate-800 bg-slate-900/60"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ backgroundColor: col }} />
                  <span className="font-mono text-sm font-bold text-white">{s.idKey}</span>
                  <span className="text-xs text-slate-400">{nomeCurto(s)}</span>
                </div>
                {isBest && (
                  <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                    Melhor saldo
                  </span>
                )}
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2.5 text-xs">
                <div>
                  <div className="text-[11px] text-slate-400">Término</div>
                  <div className="font-mono font-bold text-white">{fmtDateBR(s.terminoPrevistoDate)}</div>
                  <div className="text-[11px] text-amber-300">+{s.atrasoContratualDu} du</div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-400">Custo (ENT)</div>
                  <div className="font-mono font-bold text-white">{fmtBRL0(s.entCenario)}</div>
                  <div className="text-[11px] text-rose-300">Atraso: {fmtBRL0(s.custoAtraso)}</div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-400">VPL · Payback</div>
                  <div className="font-mono font-semibold text-emerald-300">
                    {fmtBRL0(s.vpl)} · {s.paybackAnos ? `${fmtNum(s.paybackAnos, 2)}a` : ">7a"}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-400">Resultado líquido</div>
                  <div className="font-mono font-bold text-sky-300">{fmtBRL0(s.resultadoLiquido)}</div>
                </div>
              </div>

              <div className="mt-3 border-t border-slate-800/80 pt-2 text-[11px] text-slate-400">
                <strong className="text-slate-300">Trade-off:</strong> {s.oQueSePerde}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
