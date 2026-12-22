// Pantalla de captura de UNA parcela.
// Muestra las variables de hoy con su valor actual. Al presionar "Guardar":
//   - solo se guardan los valores que cambiaron
//   - se guardan primero en el teléfono (capturas pendientes)
//   - se intenta subir de inmediato; si no hay señal, se suben después solas
//   - el teléfono vibra y sale un aviso "Guardado" que se va solo
import { useEffect, useMemo, useRef, useState } from "react";
import { db, deviceId, esCategorica, esNumerica, esVariableFoto, type Captura, type EstudioDescargado, type Variable } from "../local";
import { subirPendientes } from "../sincronizar";
import type { ValorVigente } from "../valores";
import FotoVariable from "./FotoVariable";

type Props = {
  estudio: EstudioDescargado;
  posicion: number; // índice de la parcela en estudio.parcelas
  variables: Variable[]; // variables de hoy
  valores: Map<string, ValorVigente>;
  // ¿A la parcela en esa posición le falta alguna de estas variables? (para "Sig. pendiente")
  falta?: (posicion: number, variables: string[]) => boolean;
  onIr: (posicion: number) => void;
  onCerrar: () => void;
};

const numero = (texto: string) => Number(texto.trim().replace(",", "."));

export default function Parcela({ estudio, posicion, variables: todas, valores, falta, onIr, onCerrar }: Props) {
  // Pestaña elegida: "todas" o el nombre de UNA variable. Se recuerda al cambiar de parcela.
  const claveFoco = `foco_${estudio.study_dbid}`;
  const [foco, setFoco] = useState(() => localStorage.getItem(claveFoco) ?? "todas");
  useEffect(() => localStorage.setItem(claveFoco, foco), [claveFoco, foco]);
  const enFoco = todas.find((v) => v.variable_name === foco);
  const variables = enFoco ? [enFoco] : todas; // las que se muestran y se guardan ahora
  const nombres = variables.map((v) => v.variable_name);
  const pendientes = falta ? estudio.parcelas.map((_, i) => i).filter((i) => falta(i, nombres)) : [];

  const p = estudio.parcelas[posicion];
  const anterior = posicion > 0 ? estudio.parcelas[posicion - 1] : null;
  const actual = (v: Variable, obs = p.obs_unit_id) => valores.get(`${obs}|${v.variable_name}`);

  // borrador = lo que el técnico está escribiendo, por variable
  const [borrador, setBorrador] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const reloj = useRef<number | undefined>(undefined);

  // Siguiente parcela pendiente después de esta (si no hay, la siguiente normal)
  const sigPendiente = pendientes.find((i) => i > posicion) ?? (posicion < estudio.parcelas.length - 1 ? posicion + 1 : null);

  // Mediana de cada variable numérica en todo el estudio, para avisar valores raros
  const medianas = useMemo(() => {
    const m = new Map<string, number>();
    for (const v of variables) {
      if (!esNumerica(v) || esCategorica(v)) continue;
      const lista = estudio.parcelas.map((x) => numero(actual(v, x.obs_unit_id)?.value ?? "")).filter((n) => !isNaN(n) && n > 0).sort((a, b) => a - b);
      if (lista.length >= 3) m.set(v.variable_name, lista[Math.floor(lista.length / 2)]);
    }
    return m;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [variables, valores]);

  // ¿El valor escrito es muy distinto al resto del estudio? (más del triple o menos de un tercio)
  const raro = (v: Variable, texto: string) => {
    const med = medianas.get(v.variable_name);
    const n = numero(texto);
    return !!texto.trim() && med !== undefined && !isNaN(n) && (n > med * 3 || n < med / 3);
  };

  // Al cambiar de parcela, el borrador arranca con los valores actuales
  useEffect(() => {
    const inicial: Record<string, string> = {};
    for (const v of todas) inicial[v.variable_name] = actual(v)?.value ?? "";
    setBorrador(inicial);
    setError(null);
    window.scrollTo(0, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.obs_unit_id]);

  useEffect(() => () => window.clearTimeout(reloj.current), []);

  function avisar(texto: string) {
    setToast(texto);
    window.clearTimeout(reloj.current);
    reloj.current = window.setTimeout(() => setToast(null), 2000);
  }

  // Revisa los valores antes de guardar. Devuelve un mensaje si algo está mal.
  function validar(): string | null {
    for (const v of variables) {
      const valor = (borrador[v.variable_name] ?? "").trim();
      if (valor && esNumerica(v) && !esCategorica(v) && !/^-?\d+([.,]\d+)?$/.test(valor)) {
        return `${v.variable_name}: "${valor}" no es un número`;
      }
    }
    return null;
  }

  async function guardar(siguiente: boolean) {
    const problema = validar();
    if (problema) return setError(problema);
    setError(null);

    const ahora = new Date().toISOString();
    const nuevas: Captura[] = [];
    for (const v of variables) {
      if (esVariableFoto(v)) continue;
      const valor = (borrador[v.variable_name] ?? "").trim().replace(",", ".");
      if (!valor || valor === actual(v)?.value) continue; // vacío o sin cambio: no se guarda
      nuevas.push({
        id: crypto.randomUUID(),
        study_dbid: estudio.study_dbid,
        obs_unit_id: p.obs_unit_id,
        variable_name: v.variable_name,
        value: valor,
        device_id: deviceId(),
        client_captured_at: ahora,
        estado: "pendiente",
      });
    }
    if (nuevas.length) {
      await db.capturas.bulkAdd(nuevas);
      void subirPendientes(); // no se espera: si no hay señal, queda en cola
      navigator.vibrate?.(60); // vibración corta (en Android)
    }
    avisar(nuevas.length ? `✓ Guardado (${nuevas.length})` : "Sin cambios");
    if (siguiente && sigPendiente !== null) onIr(sigPendiente);
  }

  return (
    <div className="pagina-parcela">
      <header className="encabezado">
        <div className="barra">
          <button className="btn-volver" onClick={onCerrar}>‹ Parcelas</button>
          <small>{posicion + 1} de {estudio.parcelas.length}</small>
        </div>
        <div>
          <small>PARCELA</small>
          <p className="numero-grande">{p.plot_no}</p>
        </div>
        <strong>{p.designation}</strong>
        <div className="etiquetas">
          <span>Entrada {p.entry_no}</span>
          {p.entry_type && <span>{p.entry_type}</span>}
          {p.fila && <span>Fila {p.fila}</span>}
          {p.columna && <span>Columna {p.columna}</span>}
        </div>
      </header>

      <div className="contenido">
        {todas.length > 1 && (
          <div className="chips" role="tablist" aria-label="Qué capturar">
            <button role="tab" className={`chip ${!enFoco ? "activo" : ""}`} aria-selected={!enFoco} onClick={() => setFoco("todas")}>Todas</button>
            {todas.map((v) => (
              <button key={v.variable_name} role="tab" className={`chip ${foco === v.variable_name ? "activo" : ""}`}
                aria-selected={foco === v.variable_name} onClick={() => setFoco(v.variable_name)}>{v.variable_name}</button>
            ))}
          </div>
        )}
        {variables.map((v) => {
          // Variable de foto: botón de cámara en lugar de caja para escribir
          if (esVariableFoto(v)) {
            return <FotoVariable key={v.variable_name} study_dbid={estudio.study_dbid} obs_unit_id={p.obs_unit_id} variable={v} />;
          }
          const vigente = actual(v);
          const valor = borrador[v.variable_name] ?? "";
          const previa = anterior ? actual(v, anterior.obs_unit_id) : undefined;
          const med = medianas.get(v.variable_name);
          const revisar = raro(v, valor);
          return (
            <div key={v.variable_name} className="tarjeta campo">
              <div className="titulo">
                <strong>{v.variable_name}</strong>
                <small>{vigente ? `Antes: ${vigente.value}${vigente.pendiente ? " (por subir)" : ""}` : "Sin valor"}</small>
              </div>
              {esCategorica(v) && v.categories?.length ? (
                <div className="opciones">
                  {v.categories.map((c) => (
                    <button key={c.id} type="button" className={valor === c.name ? "activo" : ""} aria-pressed={valor === c.name}
                      onClick={() => setBorrador({ ...borrador, [v.variable_name]: valor === c.name ? "" : c.name })}>
                      {c.name}
                    </button>
                  ))}
                </div>
              ) : (
                <input className={`grande ${revisar ? "revisar" : ""}`} inputMode={esNumerica(v) ? "decimal" : "text"} value={valor}
                  aria-label={v.variable_name} onChange={(e) => setBorrador({ ...borrador, [v.variable_name]: e.target.value })} />
              )}
              {revisar && <div className="aviso" role="alert">⚠ Muy distinto al resto del estudio (lo normal es cerca de {med}). Revisa antes de guardar.</div>}
              {(previa || med !== undefined) && (
                <div className="comparar">
                  {previa && anterior && <span>Parcela {anterior.plot_no}: <b>{previa.value}</b></span>}
                  {med !== undefined && <span>Mediana del estudio: <b>{med}</b></span>}
                </div>
              )}
            </div>
          );
        })}

        {error && <p className="error">{error}</p>}
      </div>

      {toast && <div className="toast" role="status">{toast}</div>}

      <nav className="pie-fijo">
        <button className="secundario" disabled={posicion === 0} onClick={() => onIr(posicion - 1)} aria-label="Parcela anterior">‹</button>
        <button className="secundario" onClick={() => void guardar(false)}>Guardar</button>
        <button className="doble" onClick={() => void guardar(true)} disabled={sigPendiente === null}>
          <span>{pendientes.some((i) => i > posicion) ? "Sig. pendiente ›" : "Siguiente ›"}</span>
          {sigPendiente !== null && <small>Parcela {estudio.parcelas[sigPendiente].plot_no}</small>}
        </button>
      </nav>
    </div>
  );
}
