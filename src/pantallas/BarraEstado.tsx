// Franja que dice si hay señal y cuántos datos faltan por subir.
// Se actualiza sola cuando cambian las capturas (useLiveQuery).
import { useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../local";
import { subirPendientes } from "../sincronizar";

export default function BarraEstado() {
  const [enLinea, setEnLinea] = useState(navigator.onLine);
  // Suma datos + notas + fotos pendientes, y cuántos tuvieron error al intentar subir
  const pendientes = useLiveQuery(async () => {
    const [a, b, c] = await Promise.all([
      db.capturas.where("estado").equals("pendiente").count(),
      db.notas.where("estado").equals("pendiente").count(),
      db.fotos.where("estado").equals("pendiente").count(),
    ]);
    return a + b + c;
  }, []); // undefined mientras se cuenta
  const conError = useLiveQuery(async () => {
    const [a, b, c] = await Promise.all([
      db.capturas.where("estado").equals("pendiente").filter((x) => !!x.error).count(),
      db.notas.where("estado").equals("pendiente").filter((x) => !!x.error).count(),
      db.fotos.where("estado").equals("pendiente").filter((x) => !!x.error).count(),
    ]);
    return a + b + c;
  }, []) ?? 0;

  useEffect(() => {
    const on = () => setEnLinea(true);
    const off = () => setEnLinea(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);

  return (
    <div className={`estado ${enLinea ? "ok" : "sin-senal"}`}>
      <span>{enLinea ? "Con señal" : "Sin señal: todo se guarda en el teléfono"}</span>
      <span>
        {pendientes === undefined ? "…" : pendientes === 0 ? "Todo subido" : `${pendientes} por subir`}
        {conError > 0 && ` (${conError} con error)`}
      </span>
      {!!pendientes && enLinea && (
        <button className="secundario chico" onClick={() => void subirPendientes()}>Subir ahora</button>
      )}
    </div>
  );
}
