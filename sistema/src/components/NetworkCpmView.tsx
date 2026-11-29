import React from "react";
import { fmtDateBR, type NetworkResult } from "../engine/calculations";
import type { ProjectDatabase } from "../types/project";

interface Props {
  db: ProjectDatabase;
  network: NetworkResult;
  children?: React.ReactNode;
}

export const NetworkCpmView: React.FC<Props> = ({ db, network, children }) => {
  void db;

  return (
    <div className="space-y-6">
      {/* Resumo do prazo */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="text-xs text-slate-400">Término planejado</div>
          <div className="mt-1 text-xl font-bold text-white">{fmtDateBR(network.terminoLbDate)}</div>
          <div className="mt-1 text-xs text-slate-400">Linha de base ({network.duracaoLbDu} du)</div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="text-xs text-slate-400">Término previsto hoje</div>
          <div className="mt-1 text-xl font-bold text-amber-300">{fmtDateBR(network.forecastEndDate)}</div>
          <div className="mt-1 text-xs text-rose-300">+{network.atrasoContratualDu} du após o contrato (22/01/2027)</div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="text-xs text-slate-400">Atividades críticas</div>
          <div className="mt-1 text-xl font-bold text-white">{network.criticalPathForecast.length}</div>
          <div className="mt-1 text-xs text-slate-400">Sem folga até o término</div>
        </div>
      </div>

      {/* Caminho crítico */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
        <h3 className="mb-3 text-sm font-semibold text-white">Caminho crítico previsto</h3>
        <ol className="grid gap-2 py-1" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(135px, 1fr))" }}>
          {network.criticalPathForecast.map((id, idx) => {
            const act = network.activities.find((a) => a.id === id);
            const marco = act?.tipo === "MARCO_AGIL";
            return (
              <li
                key={id}
                className={`min-w-0 rounded-xl border px-3 py-2 text-xs ${
                  marco ? "border-indigo-400/60 bg-indigo-950/40" : "border-rose-500/40 bg-rose-950/20"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`font-mono font-bold ${marco ? "text-indigo-300" : "text-rose-300"}`}>
                    {idx + 1}. {id}
                  </span>
                  <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[10px] text-slate-300">
                    {marco ? "release" : act?.disciplina}
                  </span>
                </div>
                <div className="mt-1 line-clamp-2 text-[11px] leading-snug text-slate-200" title={act?.nome}>
                  {act?.nome}
                </div>
                <div className="mt-1 font-mono text-[10px] text-slate-400">
                  até {fmtDateBR(act?.forecastEndDate ?? "")}
                </div>
              </li>
            );
          })}
        </ol>
      </div>

      {/* EAP e Gantt */}
      {children}
    </div>
  );
};
