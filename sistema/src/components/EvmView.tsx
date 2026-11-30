import React, { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  addDaysIso,
  buildCalendarHelpers,
  computeEVM,
  fmtBRL0,
  fmtNum,
  type AgileMetrics,
  type EVMSummary,
  type NetworkResult,
} from "../engine/calculations";
import type { ProjectDatabase } from "../types/project";

interface Props {
  db: ProjectDatabase;
  statusDate: string;
  network: NetworkResult;
  agile: AgileMetrics;
  evm?: EVMSummary;
}

const CAT_LABELS: Record<string, string> = {
  EQUIPE_HORAS: "Equipe (Horas)",
  SERVICO_CONTRATADO: "Serviços Contratados",
  EQUIPAMENTO: "Equipamentos",
  LICENCAS_E_NUVEM: "Nuvem e Licenças",
  MATERIAL: "Materiais",
  INDIRETO: "Indiretos / Gestão",
  OUTROS: "Outros / Ocorrências",
};

export const EvmView: React.FC<Props> = ({ db, statusDate, network, evm: propEvm }) => {
  const cutDate = statusDate;
  const calH = useMemo(() => buildCalendarHelpers(db["11_calendario"]), [db]);
  const computedEvm = useMemo(() => computeEVM(db, cutDate, calH, network), [db, cutDate, calH, network]);
  const evm = propEvm ?? computedEvm;

  // Gráfico 1: Orçado (ONT) × Entregue (VA) × Gasto Real (CR) por Entrega/Frente (R$ mil)
  const entregasChart = useMemo(() => {
    const items = evm.entregas.map((e) => ({
      nome: e.codigo,
      labelCompleto: `${e.codigo} — ${e.nome}`,
      ont: Math.round(e.ont / 1000),
      va: Math.round(e.va / 1000),
      cr: Math.round(e.cr / 1000),
    }));
    items.push({
      nome: "Ágil",
      labelCompleto: "Frente Ágil (Sprints)",
      ont: Math.round(evm.ontAgil / 1000),
      va: Math.round(evm.vaAgil / 1000),
      cr: Math.round(evm.crAgil / 1000),
    });
    return items;
  }, [evm]);

  // Gráfico 2: Composição do Gasto Real por Categoria até cutDate (R$ mil)
  const categoriasChart = useMemo(() => {
    const fatorHe = Number(
      db["01_projeto_parametros"].find((p) => p.parametro === "fator_hora_extra")?.valor ?? "1.5"
    );
    const eqCost = new Map(db["04_equipe"].map((p) => [p.id_pessoa, Number(p.custo_hora_rs || 0)]));
    const totals = new Map<string, number>();

    let horasTotal = 0;
    for (const h of db["18_apontamento_horas"]) {
      if (addDaysIso(h.semana_inicio, 4) <= cutDate) {
        const custoH = eqCost.get(h.id_pessoa) ?? 0;
        horasTotal += (Number(h.horas_normais || 0) + Number(h.horas_extras || 0) * fatorHe) * custoH;
      }
    }
    totals.set("EQUIPE_HORAS", horasTotal);

    for (const c of db["19_custos_realizados"]) {
      if (c.data <= cutDate) {
        const key = c.categoria_custo || "OUTROS";
        totals.set(key, (totals.get(key) ?? 0) + Number(c.valor_rs || 0));
      }
    }

    return Array.from(totals.entries())
      .filter(([, v]) => v > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([k, v]) => ({
        categoria: CAT_LABELS[k] ?? k,
        valor: Math.round(v / 1000),
      }));
  }, [db, cutDate]);

  return (
    <div className="space-y-6">
      {/* Resumo Frentes */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
        {[
          { title: "Orçamento aprovado (ONT)", val: fmtBRL0(evm.ontTotal), sub: "Soma das frentes preditiva e ágil" },
          { title: "Custo previsto no fim (ENT)", val: fmtBRL0(evm.entTotal), sub: `${fmtBRL0(evm.entTotal - evm.ontTotal)} acima do orçamento` },
          { title: "Eficiência de custo (IDC)", val: fmtNum(evm.idcTotal, 2), sub: `Cada R$ 1 gasto entrega R$ ${fmtNum(evm.idcTotal, 2)}` },
          { title: "Eficiência de prazo (IDP)", val: fmtNum(evm.idpTotal, 2), sub: `Entregou ${fmtNum(evm.idpTotal * 100, 0)}% do planejado` },
        ].map((c) => (
          <div key={c.title} className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="text-xs text-slate-400">{c.title}</div>
            <div className="mt-1 text-xl font-bold text-white">{c.val}</div>
            <div className="mt-1 text-xs text-slate-400">{c.sub}</div>
          </div>
        ))}
      </div>

      {/* Curva S */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
        <h3 className="mb-3 text-sm font-semibold text-white">Curva S do projeto (R$ mil)</h3>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={evm.curvaS}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="label" stroke="#94a3b8" fontSize={12} />
              <YAxis stroke="#94a3b8" fontSize={12} />
              <Tooltip
                contentStyle={{ backgroundColor: "#0e1620", borderColor: "#1e2b3a", color: "#f8fafc" }}
                formatter={(v: number) => [`R$ ${fmtNum(v, 1)} mil`, ""]}
              />
              <Legend />
              <Line type="monotone" dataKey="vp" name="VP (Planejado)" stroke="#64748b" strokeWidth={2.2} dot={{ r: 3 }} />
              <Line type="monotone" dataKey="va" name="VA (Agregado)" stroke="#2dd4bf" strokeWidth={2.5} dot={{ r: 3 }} />
              <Line type="monotone" dataKey="cr" name="CR (Custo Real)" stroke="#b85d53" strokeWidth={2.5} dot={{ r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Dois novos gráficos analíticos: Por Entrega e Por Categoria */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <h3 className="mb-3 text-sm font-semibold text-white">Orçado × Entregue × Gasto por Entrega (R$ mil)</h3>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={entregasChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="nome" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} />
                <Tooltip
                  contentStyle={{ backgroundColor: "#0e1620", borderColor: "#1e2b3a", color: "#f8fafc", fontSize: 12 }}
                  labelFormatter={(_, payload) => payload?.[0]?.payload?.labelCompleto ?? ""}
                  formatter={(v: number) => [`R$ ${fmtNum(v, 0)} mil`, ""]}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="ont" name="Orçado (ONT)" fill="#1e3a5f" radius={[4, 4, 0, 0]} />
                <Bar dataKey="va" name="Entregue (VA)" fill="#139297" radius={[4, 4, 0, 0]} />
                <Bar dataKey="cr" name="Gasto Real (CR)" fill="#b85d53" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <h3 className="mb-3 text-sm font-semibold text-white">Gasto Real por Categoria (R$ mil)</h3>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoriasChart} layout="vertical" margin={{ left: 20, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis type="number" stroke="#94a3b8" fontSize={11} />
                <YAxis type="category" dataKey="categoria" stroke="#94a3b8" fontSize={11} width={130} />
                <Tooltip
                  contentStyle={{ backgroundColor: "#0e1620", borderColor: "#1e2b3a", color: "#f8fafc", fontSize: 12 }}
                  formatter={(v: number) => [`R$ ${fmtNum(v, 0)} mil`, "Gasto Real"]}
                />
                <Bar dataKey="valor" name="Gasto Real (R$ mil)" fill="#139297" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};
