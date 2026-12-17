// Pantalla de captura de UNA parcela.
// Muestra las variables de hoy con su valor actual. Al presionar "Guardar":
//   - solo se guardan los valores que cambiaron
//   - se guardan primero en el teléfono (capturas pendientes)
//   - se intenta subir de inmediato; si no hay señal, se suben después solas
import { useEffect, useState } from "react";
import { db, deviceId, esCategorica, esNumerica, esVariableFoto, type Captura, type EstudioDescargado, type Variable } from "../local";
import { subirPendientes } from "../sincronizar";
import type { ValorVigente } from "../valores";
import FotosYNotas from "./FotosYNotas";
import FotoVariable from "./FotoVariable";

type Props = {
  estudio: EstudioDescargado;
  posicion: number; // índice de la parcela en estudio.parcelas
  variables: Variable[]; // variables de hoy
  valores: Map<string, ValorVigente>;
  onIr: (posicion: number) => void;
  onCerrar: () => void;
};

export default function Parcela({ estudio, posicion, variables, valores, onIr, onCerrar }: Props) {
  const p = estudio.parcelas[posicion];
  const actual = (v: Variable) => valores.get(`${p.obs_unit_id}|${v.variable_name}`);

  // borrador = lo que el técnico está escribiendo, por variable
  const [borrador, setBorrador] = useState<Record<string, string>>({});
  const [aviso, setAviso] = useState<string | null>(null);

  // Al cambiar de parcela, el borrador arranca con los valores actuales
  useEffect(() => {
    const inicial: Record<string, string> = {};
    for (const v of variables) inicial[v.variable_name] = actual(v)?.value ?? "";
    setBorrador(inicial);
    setAviso(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.obs_unit_id]);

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
    if (problema) return setAviso(problema);

    const ahora = new Date().toISOString();
    const nuevas: Captura[] = [];
    for (const v of variables) {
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
    }
    if (siguiente && posicion < estudio.parcelas.length - 1) onIr(posicion + 1);
    else setAviso(nuevas.length ? `Guardado (${nuevas.length})` : "Sin cambios");
  }

  return (
    <div className="pagina">
      <header className="barra">
        <button className="secundario" onClick={onCerrar}>← Parcelas</button>
        <span>{posicion + 1} de {estudio.parcelas.length}</span>
      </header>

      <div className="tarjeta encabezado-parcela">
        <h2>Parcela {p.plot_no}</h2>
        <div>{p.designation}</div>
        <small>Entrada {p.entry_no} · {p.entry_type} · fila {p.fila ?? "-"} · col {p.columna ?? "-"}</small>
      </div>

      {variables.map((v) => {
        // Variable de foto: botón de cámara en lugar de caja para escribir
        if (esVariableFoto(v)) {
          return <FotoVariable key={v.variable_name} study_dbid={estudio.study_dbid} obs_unit_id={p.obs_unit_id} variable={v} />;
        }
          
        const vigente = actual(v);
        const valor = borrador[v.variable_name] ?? "";
        return (
          <div key={v.variable_name} className="tarjeta campo">
            <div className="barra">
              <strong>{v.variable_name}</strong>
              {vigente && <small>actual: {vigente.value}{vigente.pendiente ? " (por subir)" : ""}</small>}
            </div>
            {esCategorica(v) && v.categories?.length ? (
              <div className="opciones">
                {v.categories.map((c) => (
                  <button key={c.id} type="button" className={valor === c.name ? "" : "secundario"}
                    onClick={() => setBorrador({ ...borrador, [v.variable_name]: valor === c.name ? "" : c.name })}>
                    {c.name}
                  </button>
                ))}
              </div>
            ) : (
              <input inputMode={esNumerica(v) ? "decimal" : "text"} value={valor}
                onChange={(e) => setBorrador({ ...borrador, [v.variable_name]: e.target.value })} />
            )}
          </div>
        );
      })}

      <FotosYNotas study_dbid={estudio.study_dbid} obs_unit_id={p.obs_unit_id} />
        variablesFoto={estudio.variables.filter(esVariableFoto)} />

      {aviso && <p className={aviso.startsWith("Guardado") || aviso === "Sin cambios" ? "ok-texto" : "error"}>{aviso}</p>}

      <div className="botones-pie">
        <button className="secundario" disabled={posicion === 0} onClick={() => onIr(posicion - 1)}>← Anterior</button>
        <button className="secundario" onClick={() => void guardar(false)}>Guardar</button>
        <button onClick={() => void guardar(true)}>Guardar y siguiente →</button>
      </div>
    </div>
  );
}
