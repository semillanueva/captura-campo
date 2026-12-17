// Línea de estado para el encabezado: si hay señal y cuántos datos faltan por subir
// Se actualiza sola cuando cambian las capturas (useLiveQuery).
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../local";
import { subirPendientes } from "../sincronizar";
import { useEnLinea } from "../enLinea";

// Cuenta datos + notas + fotos por subir (y cuántos tuvieron error). La usa también la portada.
export function usePendientes() {
    return useLiveQuery(async () => {
        const tablas = [db.capturas, db.notas, db.fotos] as const;
        let total = 0;
        let conError = 0;
        for (const t of tablas) {
            const lista = await t.where("estado").equals("pendiente").toArray();
            total += lista.length;
            conError += lista.filter((x) => !!x.error).length;
        }
        return { total, conError }
    }, []): // undefined mientras se cuenta
}

export default function BarraEstado({ extra}: { extra?: string }) {
    const enLinea = useEnLinea();
    const p = usePendientes();

    return (
        <div className="estado-linea">
            <span className={`pildora ${enLinea ? "" : "sin-senal"}`} > {enLinea ? "Con Señal" : "Sin señal"}</span>
            <small>
                {p === undefined ? "..." : p.total === 0 ? "Todo subido" : `${p.total} por subir`}
                {p && p.conError > 0 && ` (${p.conError} con error)`}
                {extra && ` · ${extra}`}
            </small>
            {!!p?.total && enLinea && <button onCLick={() => void subirPendientes()}>Subir ahora</button>}
        </div>
    );
}
