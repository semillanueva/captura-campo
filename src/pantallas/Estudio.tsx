// Pantalla de un estudio:
//   1. Si no está en el teléfono, lo descarga (necesita señal una vez).
//   2. El técnico marca qué variables va a capturar hoy.
//   3. Lista de parcelas por plot_no, con búsqueda por número y avance.
//   4. Al tocar una parcela se abre la pantalla de captura.
//   5. Botón Enviar a BMS.
import { useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, esVariableFoto, type EstudioDescargado } from "../local";
import { descargarEstudio } from "../sincronizar";
import { valoresActuales } from "../valores";
import BarraEstado from "./BarraEstado";
import Parcela from "./Parcela";
import EnviarBms from "./EnviarBms";
import type { Estudio as EstudioResumen } from "./Inicio";

export default function Estudio({ estudio, onVolver }: { estudio: EstudioResumen; onVolver: () => void }) {
  const id = estudio.study_dbid;
  // undefined = todavía leyendo; null = no está en el teléfono
  const local = useLiveQuery(async () => (await db.estudios.get(id)) ?? null, [id]);
  const capturas = useLiveQuery(() => db.capturas.where("study_dbid").equals(id).toArray(), [id]) ?? [];
  // Fotos con variable tomadas en este télefono, para contar el avance de las variables de foto
  const fotos = useLiveQuery(() => db.fotos.filter((f) => f.study_dbid === id && !!f.variable_name).toArray(), [id]) ?? [];
  const [descargando, setDescargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [buscar, setBuscar] = useState("");
  const [abierta, setAbierta] = useState<number | null>(null); // posición de la parcela abierta

  // Variables elegidas para hoy, guardadas en el teléfono por estudio
  const claveVars = `vars_hoy_${id}`;
  const [varsHoy, setVarsHoy] = useState<string[]>(() => JSON.parse(localStorage.getItem(claveVars) ?? "[]"));
  useEffect(() => localStorage.setItem(claveVars, JSON.stringify(varsHoy)), [claveVars, varsHoy]);
  const [elegirVars, setElegirVars] = useState(() => !varsHoy.length); // abierto si aún no hay ninguna

  async function actualizar() {
    setDescargando(true);
    setError(null);
    try {
      await descargarEstudio(id, estudio.study_name);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    setDescargando(false);
  }

  // Primera vez: descargar. Si ya está y hay señal, refrescar en segundo plano.
  useEffect(() => {
    if (local === undefined) return; // todavía leyendo del teléfono
    if (local === null || navigator.onLine) void actualizar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [local === undefined]);

  const valores = useMemo(() => valoresActuales(local?.valores ?? [], capturas), [local, capturas]);
  const conFoto = useMemo(() => new Set(fotos.map((f) => `${f.obs_unit_id}|${f.varible_name}`)), [fotos]);

  if (local === undefined) return <p className="centro">Cargando…</p>;
  if (!local) {
    return (
      <div className="centro">
        <p>{descargando ? "Descargando estudio…" : error ? `No se pudo descargar: ${error}` : "Este estudio no está en el teléfono."}</p>
        {!descargando && <p>Necesitas señal la primera vez que abres un estudio.</p>}
        <button className="secundario" onClick={onVolver}>Volver</button>
      </div>
    );
  }

  const variablesHoy = local.variables.filter((v) => varHoy.includes(v.variable_name));
varsHoy.includes(v.variable_name));

  if (abierta !== null) {
    return (
      <Parcela
        estudio={local}
        posicion={abierta}
        variables={variablesHoy}
        valores={valores}
        onIr={setAbierta}
        onCerrar={() => setAbierta(null)}
      />
    );
  }

  const parcelas = local.parcelas.filter((p) => !buscar || String(p.plot_no ?? "").startsWith(buscar.trim()));

  return (
    <div className="pagina">
      <header className="barra">
        <button className="secundario" onClick={onVolver}>← Estudios</button>
        <button className="secundario" onClick={actualizar} disabled={descargando || !navigator.onLine}>
          {descargando ? "Actualizando…" : "Actualizar"}
        </button>
      </header>
      <h2>{local.study_name}</h2>
      <small>Descargado {new Date(local.descargado_at).toLocaleString()}</small>
      {error && <p className="error">No se pudo actualizar: {error}</p>}
      <BarraEstado />

      <SelectorVariables estudio={local} elegidas={varsHoy} abierto={elegirVars}
        onCambiar={setVarsHoy} onAbrir={() => setElegirVars(!elegirVars)} />

      <EnviarBms study_dbid={id} />

      <input inputMode="numeric" placeholder="Buscar parcela (plot_no)…" value={buscar} onChange={(e) => setBuscar(e.target.value)} />
      <ul className="lista">
        {parcelas.map((p) => {
          const hechas = variableHoy.filter((v) => 
            { const k = `${p.obs_unit_id}|${v.variable_name}`;
              return valores.has(k) || conFoto.has(k);
          }).length;
          const completa = variablesHoy.length > 0 && hechas === variablesHoy.length;
          return (
            <li key={p.obs_unit_id} className={`tarjeta tocable fila-parcela ${completa ? "completa" : ""}`}
                onClick={() => variablesHoy.length && setAbierta(local.parcelas.indexOf(p))}>
              <strong>Parcela {p.plot_no}</strong>
              <small>{p.designation} · entrada {p.entry_no}</small>
              <span className="avance">{hechas}/{variablesHoy.length}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// Lista de casillas para elegir las variables de hoy.
function SelectorVariables({ estudio, elegidas, abierto, onCambiar, onAbrir }: {
  estudio: EstudioDescargado; elegidas: string[]; abierto: boolean;
  onCambiar: (v: string[]) => void; onAbrir: () => void;
}) {
  if (!estudio.variables.length) {
    return <p className="error">Este estudio no tiene variables de captura en BMS todavía.</p>;
  }
  return (
    <div className="tarjeta selector">
      <div className="barra" onClick={onAbrir}>
        <strong>Variables de hoy ({elegidas.length})</strong>
        <span>{abierto ? "▲" : "▼"}</span>
      </div>
      {!elegidas.length && <small>Marca qué variables vas a capturar.</small>}
      {abierto && estudio.variables.map((v) => (
        <label key={v.variable_name} className="casilla">
          <input type="checkbox" checked={elegidas.includes(v.variable_name)}
            onChange={(e) => onCambiar(e.target.checked
              ? [...elegidas, v.variable_name]
              : elegidas.filter((x) => x !== v.variable_name))} />
          {esVariableFoto(v) ? `📷 ${v.variable_name}` : v.variable_name}
        </label>
      ))}
    </div>
  );
}
