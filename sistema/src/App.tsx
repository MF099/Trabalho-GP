import React, { useEffect, useMemo, useState } from "react";
import {
  Activity,
  Compass,
  FileSpreadsheet,
  GitBranch,
  Kanban,
  LayoutDashboard,
  LogIn,
  Menu,
  Settings,
  ShieldAlert,
  Smartphone,
  UserCircle2,
  Users,
  X,
} from "lucide-react";
import seedJson from "./data/seedData.json";
import {
  buildCalendarHelpers,
  computeActiveProjectWithLevers,
  computeAgileMetrics,
  computeEVM,
  computeNetwork,
  fmtBRL0,
  fmtDateBR,
  simulateScenarios,
  type CustomScenarioLevers,
} from "./engine/calculations";
import { computeGovernanceAndProcurement } from "./engine/extraCalculations";
import { applyQuinzenaBoletins } from "./engine/quinzenaData";
import { logEntryToSupabase, pullStateFromSupabase } from "./lib/supabase";
import type { AuditEntry, CsvRow, ProjectDatabase, TableName } from "./types/project";
import { DashboardExecutive } from "./components/DashboardExecutive";
import { DataEntryView } from "./components/DataEntryView";
import { SettingsView } from "./components/SettingsView";
import { NetworkCpmView } from "./components/NetworkCpmView";
import { EapGanttView } from "./components/EapGanttView";
import { EvmView } from "./components/EvmView";
import { AgileBoardView } from "./components/AgileBoardView";
import { GovernanceProcurementView } from "./components/GovernanceProcurementView";
import { PeopleProductivityView } from "./components/PeopleProductivityView";
import { ScenarioSimulatorView } from "./components/ScenarioSimulatorView";
import { ProductMockupsView } from "./components/ProductMockupsView";
import { AiAssistantFloating } from "./components/AiAssistantView";

const STORAGE_KEY = "mare-seguros-war-room-db-v1";
const LOG_KEY = "mare-seguros-war-room-logs-v1";
const USER_KEY = "mare-seguros-war-room-user-v1";

/** Base da data de status oficial: histórico até 30/10 + boletins B1–B9 da quinzena (até 13/11). */
function buildBase1311(): ProjectDatabase {
  return applyQuinzenaBoletins(seedJson as unknown as ProjectDatabase).nextDb;
}

export function App() {
  // Lido uma única vez, ANTES do efeito que grava no localStorage — senão o pull do Supabase nunca roda.
  const [hadSavedState] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) !== null;
    } catch {
      return false;
    }
  });

  const [db, setDb] = useState<ProjectDatabase>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return JSON.parse(saved) as ProjectDatabase;
    } catch {
      // ignore storage read error
    }
    // Primeira visita (ex.: professor abrindo o link): abre direto com os dados até 13/11.
    // A volta para 30/10 e o relançamento pelas telas continuam em "Lançamentos".
    return buildBase1311();
  });

  const [statusDate, setStatusDate] = useState<string>("2026-11-13");
  const [operador, setOperador] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(USER_KEY);
      if (saved && saved.trim()) return saved.trim();
    } catch {
      // ignore
    }
    return "Matheus França";
  });
  const [loginOpen, setLoginOpen] = useState<boolean>(false);
  const [loginDraft, setLoginDraft] = useState<string>("");
  const [activeTab, setActiveTab] = useState<string>("dashboard");
  const [appliedLevers, setAppliedLevers] = useState<CustomScenarioLevers | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState<boolean>(false);
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>(() => {
    try {
      const saved = localStorage.getItem(LOG_KEY);
      return saved ? (JSON.parse(saved) as AuditEntry[]) : [];
    } catch {
      return [];
    }
  });

  // Na primeira abertura sem estado salvo local, tenta carregar snapshot da nuvem ou aplica B1-B9 apenas se usuário clicar
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    } catch {
      // ignore
    }
  }, [db]);

  useEffect(() => {
    try {
      localStorage.setItem(LOG_KEY, JSON.stringify(auditLogs));
    } catch {
      // ignore
    }
  }, [auditLogs]);

  useEffect(() => {
    try {
      localStorage.setItem(USER_KEY, operador);
    } catch {
      // ignore
    }
  }, [operador]);

  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = loginDraft.trim();
    if (!cleaned) return;
    setOperador(cleaned);
    setLoginDraft("");
    setLoginOpen(false);
  };

  useEffect(() => {
    // Primeira visita: usa o snapshot da nuvem se ele já tiver a quinzena completa (≥ 134 itens no backlog),
    // para um snapshot antigo de 30/10 não sobrescrever os dados de 13/11.
    if (hadSavedState) return;
    pullStateFromSupabase().then((res) => {
      if (res.ok && res.db && (res.db["14_backlog_itens"]?.length ?? 0) >= 134) {
        setDb(res.db);
        if (res.statusDate) setStatusDate(res.statusDate);
      }
    });
  }, [hadSavedState]);

  const calH = useMemo(() => buildCalendarHelpers(db["11_calendario"]), [db]);
  const baseAgile = useMemo(() => computeAgileMetrics(db, statusDate, calH), [db, statusDate, calH]);
  const baseNetwork = useMemo(() => computeNetwork(db, statusDate, calH, baseAgile), [db, statusDate, calH, baseAgile]);
  const baseEvm = useMemo(() => computeEVM(db, statusDate, calH, baseNetwork), [db, statusDate, calH, baseNetwork]);
  const governance = useMemo(() => computeGovernanceAndProcurement(db, statusDate), [db, statusDate]);

  const scenarios = useMemo(() => {
    const combos = [
      ["C1"], ["C2"], ["C3"], ["C4"], ["C5"], ["C6"],
      ["C2", "C4"], ["C2", "C6"], ["C2", "C3"], ["C2", "C5"], ["C2", "C3", "C6"], ["C2", "C5", "C6"],
    ];
    return combos.map((ids) => simulateScenarios(db, statusDate, calH, baseAgile, baseEvm, baseNetwork, ids));
  }, [db, statusDate, calH, baseAgile, baseEvm, baseNetwork]);

  const activeProject = useMemo(
    () =>
      appliedLevers
        ? computeActiveProjectWithLevers(db, statusDate, calH, baseAgile, baseEvm, baseNetwork, appliedLevers)
        : { viewDb: db, agile: baseAgile, network: baseNetwork, evm: baseEvm, sim: null },
    [db, statusDate, calH, baseAgile, baseEvm, baseNetwork, appliedLevers]
  );
  const { viewDb, agile, network, evm } = activeProject;

  const handleUpdateDb = (nextDb: ProjectDatabase, log?: AuditEntry) => {
    setDb(nextDb);
    if (log) {
      setAuditLogs((prev) => [log, ...prev].slice(0, 100));
      void logEntryToSupabase(log);
    }
  };

  const handleApplyQuinzena = () => {
    const { nextDb, logs } = applyQuinzenaBoletins(db, [
      "Matheus França",
      "Lucas Sampaio",
      "Beatriz Silva",
      "Julia Rodrigues",
    ]);
    setDb(nextDb);
    setStatusDate("2026-11-13");
    setAuditLogs((prev) => [...logs, ...prev].slice(0, 100));
  };

  const handleResetBase = () => {
    const fresh = seedJson as unknown as ProjectDatabase;
    setDb(fresh);
    setStatusDate("2026-10-30");
    setAuditLogs([]);
    setAppliedLevers(null);
  };

  const handleApplyScenarioToProject = (levers: CustomScenarioLevers, log: AuditEntry) => {
    setAppliedLevers(levers);
    setAuditLogs((prev) => [log, ...prev].slice(0, 100));
    void logEntryToSupabase(log);
  };

  const handleRestoreC1 = () => {
    setAppliedLevers(null);
  };

  const handleDeleteEntry = (entryId: string) => {
    const entry = auditLogs.find((l) => l.id === entryId);
    if (entry && entry.dados && typeof entry.dados._table === "string" && entry.dados._row) {
      const tbl = entry.dados._table as TableName;
      const snap = entry.dados._row as CsvRow;
      const snapJson = JSON.stringify(snap);
      const next: ProjectDatabase = JSON.parse(JSON.stringify(db));
      const rows = next[tbl];
      if (Array.isArray(rows)) {
        for (let i = rows.length - 1; i >= 0; i--) {
          if (JSON.stringify(rows[i]) === snapJson) {
            rows.splice(i, 1);
            break;
          }
        }
        setDb(next);
      }
    }
    setAuditLogs((prev) => prev.filter((l) => l.id !== entryId));
  };

  const handleClearLogs = () => {
    setAuditLogs([]);
  };

  const handleMoveCard = (itemId: string, toStatus: string) => {
    const next: ProjectDatabase = JSON.parse(JSON.stringify(db));
    const item = next["14_backlog_itens"].find((b) => b.id_item === itemId);
    if (!item || item.status === toStatus) return;
    const fromStatus = item.status;
    item.status = toStatus;
    if (toStatus === "EM_ANDAMENTO" && !item.data_inicio) item.data_inicio = statusDate;
    if (toStatus === "CONCLUIDO") item.data_conclusao = statusDate;
    next["21_itens_transicoes"].push({
      id_transicao: `TR-${String(next["21_itens_transicoes"].length + 1).padStart(4, "0")}`,
      id_item: itemId,
      data: statusDate,
      status_origem: fromStatus,
      status_destino: toStatus,
      id_pessoa: "P15",
    });
    const si = next["20_sprint_itens"].find((x) => x.id_item === itemId && x.id_sprint === "S15");
    if (si) si.concluido_na_sprint = toStatus === "CONCLUIDO" ? "1" : "0";
    handleUpdateDb(next, {
      id: `${Date.now()}`,
      timestamp: new Date().toISOString(),
      registradoPor: operador,
      tipo: "KANBAN_MOVE",
      resumo: `${itemId}: ${fromStatus} → ${toStatus}`,
      dados: { itemId, fromStatus, toStatus },
    });
  };

  const navItems = [
    { id: "dashboard", label: "Início", icon: LayoutDashboard },
    { id: "entry", label: "Lançamentos", icon: FileSpreadsheet },
    { id: "network", label: "Cronograma", icon: GitBranch },
    { id: "evm", label: "Custo e valor agregado", icon: Activity },
    { id: "agile", label: "Painel Ágil", icon: Kanban },
    { id: "people", label: "Pessoas e produtividade", icon: Users },
    { id: "governance", label: "Riscos e contratos", icon: ShieldAlert },
    { id: "scenarios", label: "Cenários (C1–C6)", icon: Compass },
    { id: "mockups", label: "Mockups do Produto", icon: Smartphone },
  ];

  const activeLabel =
    activeTab === "settings"
      ? "Configurações"
      : navItems.find((n) => n.id === activeTab)?.label ?? "Início";

  const handleSelectTab = (id: string) => {
    setActiveTab(id);
    setMobileNavOpen(false);
    window.scrollTo(0, 0);
  };

  return (
    <div className="mare-shell flex min-h-screen text-slate-100">
      {/* Overlay mobile */}
      {mobileNavOpen && (
        <div
          onClick={() => setMobileNavOpen(false)}
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs lg:hidden"
        />
      )}

      {/* Sidebar Vertical (identidade visual Maré Seguros) */}
      <aside
        id="project-navigation"
        className={`fixed inset-y-0 left-0 z-50 flex w-64 shrink-0 flex-col border-r border-[#1e2b3a] bg-[#0e1620] shadow-xl shadow-black/10 transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          mobileNavOpen ? "translate-x-0" : "invisible -translate-x-full lg:visible"
        }`}
      >
        {/* Brand com Logo Maré Seguros em destaque */}
        <div className="border-b border-[#1e2b3a] p-3.5">
          <div className="flex items-start justify-between gap-2">
            <div className="h-16 w-full overflow-hidden rounded-xl bg-white shadow-sm">
              <img
                src="/mare_seguros.jpeg"
                alt="Maré Seguros"
                className="h-full w-full scale-[1.15] object-contain"
              />
            </div>
            <button
              onClick={() => setMobileNavOpen(false)}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 lg:hidden"
              aria-label="Fechar menu"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-2.5 flex items-center justify-between px-1">
            <span className="text-[11px] font-medium text-slate-400">Sala de Guerra · ENGN62</span>
            <span className="rounded bg-[#12323a] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#5eead4]">
              G3
            </span>
          </div>
        </div>

        {/* Navigation List */}
        <nav aria-label="Seções do projeto" className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleSelectTab(item.id)}
                aria-current={active ? "page" : undefined}
                className={`flex w-full items-center gap-3.5 rounded-xl px-3.5 py-2.5 text-left text-[13px] font-medium transition ${
                  active
                    ? "bg-[#12323a] text-[#5eead4] ring-1 ring-inset ring-sky-400/25"
                    : "text-slate-400 hover:bg-[#14202e] hover:text-slate-100"
                }`}
              >
                <Icon className={`h-[18px] w-[18px] shrink-0 ${active ? "text-[#2dd4bf]" : "text-slate-500"}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Sidebar Footer — Conta / Login + Configurações */}
        <div className="space-y-1.5 border-t border-[#1e2b3a] p-3">
          <button
            type="button"
            onClick={() => {
              setLoginDraft(operador);
              setLoginOpen(true);
            }}
            className="flex w-full items-center gap-3 rounded-xl border border-[#1e2b3a] bg-[#0a1017] px-3 py-2 text-left transition hover:border-sky-500/40"
          >
            <UserCircle2 className="h-5 w-5 shrink-0 text-[#2dd4bf]" />
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-semibold text-white">{operador}</div>
              <div className="text-[10px] text-slate-400">Trocar usuário / Login</div>
            </div>
            <LogIn className="h-3.5 w-3.5 shrink-0 text-slate-500" />
          </button>

          <button
            onClick={() => handleSelectTab("settings")}
            aria-current={activeTab === "settings" ? "page" : undefined}
            className={`flex w-full items-center gap-3.5 rounded-xl px-3.5 py-2.5 text-left text-[13px] font-medium transition ${
              activeTab === "settings"
                ? "bg-[#12323a] text-[#5eead4] ring-1 ring-inset ring-sky-400/25"
                : "text-slate-400 hover:bg-[#14202e] hover:text-slate-100"
            }`}
          >
            <Settings
              className={`h-[18px] w-[18px] shrink-0 ${
                activeTab === "settings" ? "text-[#2dd4bf]" : "text-slate-500"
              }`}
            />
            <span className="truncate">Configurações</span>
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topbar minimalista */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-[#1e2b3a] bg-[#0a1017]/90 px-4 py-3.5 backdrop-blur lg:px-8">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileNavOpen(true)}
              className="rounded-lg border border-[#1e2b3a] bg-[#101822] p-2.5 text-slate-300 lg:hidden"
              aria-label="Abrir menu"
              aria-expanded={mobileNavOpen}
              aria-controls="project-navigation"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div>
              <h1 className="text-base font-semibold tracking-tight text-white sm:text-lg">{activeLabel}</h1>
              <p className="hidden text-[11px] text-slate-400 sm:block">
                Maré Seguros · Acompanhamento do projeto
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-3 text-xs">
            {appliedLevers && (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-950/30 px-2.5 py-1.5 text-emerald-200">
                <span>
                  Cenário ativo: <strong className="font-mono text-white">{appliedLevers.label}</strong>
                </span>
                <button
                  type="button"
                  onClick={handleRestoreC1}
                  className="rounded border border-emerald-500/40 bg-emerald-900/40 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-emerald-800/60"
                >
                  Restaurar C1
                </button>
              </div>
            )}
            <div className="hidden rounded-lg border border-[#1e2b3a] bg-[#101822] px-3 py-1.5 text-slate-400 xl:block">
              Término previsto:{" "}
              <strong className="font-mono text-amber-300">{fmtDateBR(network.forecastEndDate)}</strong>
              <span className="mx-2 text-slate-700">|</span>
              Custo previsto: <strong className="font-mono text-slate-100">{fmtBRL0(evm.entTotal)}</strong>
            </div>
            <label className="flex flex-col gap-0.5 rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-1.5 sm:px-3">
              <span className="text-[11px] font-medium text-slate-400">Data de status</span>
              <select
                value={statusDate}
                onChange={(event) => setStatusDate(event.target.value)}
                className="bg-slate-900 font-semibold tabular-nums text-sky-300"
              >
                <option value="2026-09-25">25/09/2026</option>
                <option value="2026-10-30">30/10/2026</option>
                <option value="2026-11-13">13/11/2026</option>
              </select>
            </label>
          </div>
        </header>

        {/* Main Content */}
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 pt-6 pb-24 lg:px-8">
        {activeTab === "dashboard" && (
          <DashboardExecutive
            db={viewDb}
            statusDate={statusDate}
            network={network}
            evm={evm}
            agile={agile}
            scenarios={scenarios}
            governance={governance}
            onNavigate={handleSelectTab}
          />
        )}
        {activeTab === "entry" && (
          <DataEntryView
            db={db}
            statusDate={statusDate}
            operador={operador}
            auditLogs={auditLogs}
            onUpdateDb={handleUpdateDb}
          />
        )}
        {activeTab === "settings" && (
          <SettingsView
            db={db}
            statusDate={statusDate}
            operador={operador}
            auditLogs={auditLogs}
            onChangeStatusDate={setStatusDate}
            onUpdateDb={handleUpdateDb}
            onApplyQuinzena={handleApplyQuinzena}
            onResetBase={handleResetBase}
            onDeleteEntry={handleDeleteEntry}
            onClearLogs={handleClearLogs}
          />
        )}
        {activeTab === "network" && (
          <NetworkCpmView db={viewDb} network={network}>
            <EapGanttView db={viewDb} network={network} statusDate={statusDate} />
          </NetworkCpmView>
        )}
        {activeTab === "evm" && <EvmView db={viewDb} statusDate={statusDate} network={network} agile={agile} evm={evm} />}
        {activeTab === "agile" && (
          <AgileBoardView db={viewDb} statusDate={statusDate} agile={agile} onMoveCard={handleMoveCard} />
        )}
        {activeTab === "governance" && <GovernanceProcurementView db={viewDb} statusDate={statusDate} />}
        {activeTab === "people" && (
          <PeopleProductivityView
            db={viewDb}
            statusDate={statusDate}
            forecastEndDate={network.forecastEndDate}
            calH={calH}
          />
        )}
        {activeTab === "scenarios" && (
          <ScenarioSimulatorView
            db={db}
            statusDate={statusDate}
            calH={calH}
            agile={baseAgile}
            evm={baseEvm}
            network={baseNetwork}
            scenarios={scenarios}
            operador={operador}
            appliedScenarioLabel={appliedLevers?.label ?? null}
            onApplyScenarioToProject={handleApplyScenarioToProject}
            onRestoreC1={handleRestoreC1}
          />
        )}
        {activeTab === "mockups" && <ProductMockupsView db={viewDb} statusDate={statusDate} />}
        </main>
      </div>

      {/* Modal de Login / Troca de Usuário */}
      {loginOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleLoginSubmit}
            className="w-full max-w-sm rounded-2xl border border-slate-700 bg-[#0e1620] p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-white">Identificação do Usuário</h2>
              <button
                type="button"
                onClick={() => setLoginOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800"
                aria-label="Fechar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Informe seu nome para entrar. Todos os lançamentos e movimentações ficarão registrados na sua conta.
            </p>
            <div className="mt-4">
              <label className="mb-1.5 block text-xs font-semibold text-slate-300">Seu nome</label>
              <input
                autoFocus
                value={loginDraft}
                onChange={(e) => setLoginDraft(e.target.value)}
                placeholder="Digite seu nome completo"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-sky-500 focus:outline-none"
              />
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setLoginOpen(false)}
                className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-700"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="rounded-xl bg-sky-500 px-4 py-2 text-xs font-bold text-white hover:bg-sky-400"
              >
                Entrar
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Assistente de IA flutuante: disponível em todas as telas */}
      <AiAssistantFloating
        db={db}
        statusDate={statusDate}
        network={network}
        evm={evm}
        agile={agile}
        scenarios={scenarios}
        activeTab={activeTab}
      />
    </div>
  );
}

export default App;
