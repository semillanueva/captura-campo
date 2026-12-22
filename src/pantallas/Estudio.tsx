// Pantalla de un estudio:
//   1. Si no está en el teléfono, lo descarga (necesita señal una vez).
//   2. El técnico toca los chips de las variables que va a capturar hoy.
//   3. Lista de parcelas con color según avance, filtro Todas / Pendientes / Completas.
//   4. Al tocar una parcela se abre la pantalla de captura.
//   5. Botón Enviar a BMS.
import { useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, esVariableFoto, type Variable } from "../local";
import { descargarEstudio } from "../sincronizar";
import { avancePorParcela } from "../avance";
import { useEnLinea } from "../enLinea";
import BarraEstado from "./BarraEstado";
import Parcela from "./Parcela";
import EnviarBms from "./EnviarBms";
import type { Estudio as EstudioResumen } from "./Inicio";

type Filtro = "todas" | "pendientes" | "completas";

export default function Estudio({ estudio, onVolver }: { estudio: EstudioResumen; onVolver: () => void }) {
  const id = estudio.study_dbid;
  // undefined = todavía leyendo; null = no está en el teléfono
  const local = useLiveQuery(async () => (await db.estudios.get(id)) ?? null, [id]);
  const capturas = useLiveQuery(() => db.capturas.where("study_dbid").equals(id).toArray(), [id]) ?? [];
  // Fotos con variable tomadas en este teléfono, para contar el avance de las variables de foto
  const fotos = useLiveQuery(() => db.fotos.filter((f) => f.study_dbid === id && !!f.variable_name).toArray(), [id]) ?? [];
  const enLinea = useEnLinea();
  const [descargando, setDescargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [buscar, setBuscar] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [abierta, setAbierta] = useState<number | null>(null); // posición de la parcela abierta

  // Variables elegidas para hoy, guardadas en el teléfono por estudio
  const claveVars = `vars_hoy_${id}`;
  const [varsHoy, setVarsHoy] = useState<string[]>(() => JSON.parse(localStorage.getItem(claveVars) ?? "[]"));
  useEffect(() => localStorage.setItem(claveVars, JSON.stringify(varsHoy)), [claveVars, varsHoy]);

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

  // Variables de hoy en el orden en que el técnico las tocó (ese es el orden en la parcela)
  const variablesHoy = useMemo(() => varsHoy.map((n) => local?.variables.find((v) => v.variable_name === n))
    .filter((v): v is Variable => !!v), [local, varsHoy]);
  const { valores, hechas } = useMemo(
    () => (local ? avancePorParcela(local, capturas, fotos, varsHoy) : { valores: new Map(), hechas: new Map<string, number>() }),
    [local, capturas, fotos, varsHoy]);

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

  const total = variablesHoy.length;
  const completa = (obs: string) => total > 0 && hechas.get(obs) === total;
  const nCompletas = local.parcelas.filter((p) => completa(p.obs_unit_id)).length;
  // Para el botón "Sig. pendiente": ¿a la parcela i le falta alguna de estas variables?
  const conFoto = new Set(fotos.map((f) => `${f.obs_unit_id}|${f.variable_name}`));
  const falta = (i: number, nombres: string[]) => nombres.some((n) => {
    const k = `${local.parcelas[i].obs_unit_id}|${n}`;
    return !valores.has(k) && !conFoto.has(k);
  });

  if (abierta !== null) {
    return (
      <Parcela
        estudio={local}
        posicion={abierta}
        variables={variablesHoy}
        valores={valores}
        falta={falta}
        onIr={setAbierta}
        onCerrar={() => setAbierta(null)}
      />
    );
  }

  const parcelas = local.parcelas.filter((p) =>
    (!buscar || String(p.plot_no ?? "").startsWith(buscar.trim())) &&
    (filtro === "todas" || (filtro === "completas") === completa(p.obs_unit_id)));

  const alternarVar = (nombre: string) =>
    setVarsHoy(varsHoy.includes(nombre) ? varsHoy.filter((x) => x !== nombre) : [...varsHoy, nombre]);

  return (
    <div>
      <header className="encabezado">
        <div className="barra">
          <button className="btn-volver" onClick={onVolver}>‹ Estudios</button>
          <button className="btn-icono" onClick={actualizar} disabled={descargando || !enLinea} aria-label="Actualizar estudio">
            {descargando ? "…" : "⟳"}
          </button>
        </div>
        <h1>{local.study_name}</h1>
        <BarraEstado extra={total ? `${nCompletas} de ${local.parcelas.length} completas` : undefined} />
      </header>

      <div className="contenido">
        {error && <p className="error">No se pudo actualizar: {error}</p>}

        <section className="tarjeta">
          <div className="barra">
            <strong>Variables de hoy</strong>
            <small style={{ color: "var(--suave)" }}>Toca para elegir</small>
          </div>
          {!local.variables.length && <p className="error">Este estudio no tiene variables de captura en BMS todavía.</p>}
          <div className="chips">
            {local.variables.map((v) => (
              <button key={v.variable_name} className={`chip ${varsHoy.includes(v.variable_name) ? "activo" : ""}`}
                aria-pressed={varsHoy.includes(v.variable_name)} onClick={() => alternarVar(v.variable_name)}>
                {esVariableFoto(v) ? `📷 ${v.variable_name}` : v.variable_name}
              </button>
            ))}
          </div>
        </section>

        <EnviarBms study_dbid={id} />

        <input inputMode="numeric" placeholder="Ir a parcela (número)…" value={buscar} onChange={(e) => setBuscar(e.target.value)} />
        <div className="segmentos" role="group" aria-label="Filtrar parcelas">
          {([["todas", `Todas (${local.parcelas.length})`], ["pendientes", `Pendientes (${local.parcelas.length - nCompletas})`],
            ["completas", `Completas (${nCompletas})`]] as [Filtro, string][]).map(([f, texto]) => (
            <button key={f} className={filtro === f ? "activo" : ""} aria-pressed={filtro === f} onClick={() => setFiltro(f)}>{texto}</button>
          ))}
        </div>
        {!total && <small style={{ color: "var(--suave)" }}>Elige al menos una variable para abrir las parcelas.</small>}

        <ul className="lista">
          {parcelas.map((p) => {
            const n = hechas.get(p.obs_unit_id) ?? 0;
            const estado = completa(p.obs_unit_id) ? "completa" : n > 0 ? "media" : "";
            return (
              <li key={p.obs_unit_id}>
                <button className={`fila-parcela ${estado}`} disabled={!total}
                  onClick={() => setAbierta(local.parcelas.indexOf(p))}>
                  <span className="insignia">{p.plot_no}</span>
                  <span className="info">
                    <strong>{p.designation}</strong>
                    <small>Entrada {p.entry_no}, {estado === "completa" ? "completa" : estado === "media" ? "a medias" : "sin empezar"}</small>
                    <span className="avance"><span style={{ width: `${total ? (n / total) * 100 : 0}%` }} /></span>
                  </span>
                  <span className="cuenta">{n}/{total}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
