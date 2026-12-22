// Botón "Enviar a BMS": llama a la Edge Function fieldbook-a-bms, que ya existe
// en Supabase y manda a BMS el último valor de cada parcela + variable del estudio.
// Antes de enviar, sube lo que esté pendiente en este teléfono.
import { useState } from "react";
import { supabase } from "../supabase";
import { db } from "../local";
import { subirPendientes } from "../sincronizar";
import { useEnLinea } from "../enLinea";

type Resumen = {
  creados: number; corregidos: number; iguales: number; respetados_bms: number; fotos_enviadas?: number;
  pendientes: number; errores: { obs_unit_id?: string; variable?: string; mensaje: string }[];
};

export default function EnviarBms({ study_dbid }: { study_dbid: number }) {
  const enLinea = useEnLinea();
  const [enviando, setEnviando] = useState(false);
  const [resumen, setResumen] = useState<Resumen | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function enviar() {
    if (!confirm("¿Enviar a BMS los datos de este estudio?")) return;
    setEnviando(true);
    setError(null);
    setResumen(null);
    try {
      // 1) Subir lo de este teléfono, para que también se envíe
      await subirPendientes();
      const quedan = await db.capturas.where("estado").equals("pendiente").count();
      if (quedan > 0) throw new Error(`Hay ${quedan} datos de este teléfono que no se pudieron subir. Revisa la señal e intenta de nuevo.`);

      // 2) Llamar a la función. Si se le acaba el tiempo, devuelve pendientes > 0
      //    y se vuelve a llamar hasta terminar.
      let total: Resumen | null = null;
      for (let vuelta = 0; vuelta < 10; vuelta++) {
        const { data, error } = await supabase.functions.invoke<Resumen & { error?: string }>("fieldbook-a-bms", {
          body: { study_dbid },
        });
        if (error) {
          // El cuerpo del error trae el mensaje de la función (p.ej. "estudio no habilitado")
          const detalle = await (error as { context?: Response }).context?.json?.().catch(() => null);
          throw new Error(detalle?.error ?? error.message);
        }
        if (!data) throw new Error("La función no devolvió respuesta");
        total = total
          ? { ...data, creados: total.creados + data.creados, corregidos: total.corregidos + data.corregidos,
              iguales: data.iguales, respetados_bms: data.respetados_bms,
              fotos_enviadas: (total.fotos_enviadas ?? 0) + (data.fotos_enviadas ?? 0), errores: [...total.errores, ...data.errores] }
          : data;
        if (!data.pendientes) break;
      }
      setResumen(total);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    setEnviando(false);
  }

  return (
    <div className="tarjeta">
      <div className="barra">
        <span>
          <strong>Enviar a BMS</strong><br />
          <small style={{ color: "var(--suave)" }}>{enLinea ? "Manda lo capturado en este estudio" : "Necesitas señal para enviar"}</small>
        </span>
        <button onClick={() => void enviar()} disabled={enviando || !enLinea}>
          {enviando ? "Enviando…" : "Enviar"}
        </button>
      </div>
      {error && <p className="error">{error}</p>}
      {resumen && (
        <div className="resumen-bms">
          <p>
            Nuevos: <b>{resumen.creados}</b><br />
            Corregidos: <b>{resumen.corregidos}</b><br />
            Ya iguales: <b>{resumen.iguales}</b>
            {resumen.respetados_bms > 0 && <><br />Respetados (cambiados en BMS): <b>{resumen.respetados_bms}</b></>}
            {(resumen.fotos_enviadas ?? 0) > 0 && <><br />Fotos: <b>{resumen.fotos_enviadas}</b></>}
          </p>
          {resumen.pendientes > 0 && <p className="error">Quedaron {resumen.pendientes} sin enviar. Vuelve a presionar.</p>}
          {resumen.errores.length > 0 && (
            <details>
              <summary className="error">{resumen.errores.length} con error</summary>
              <ul>{resumen.errores.map((e, i) => <li key={i}>{e.obs_unit_id ?? ""} {e.variable ?? ""}: {e.mensaje}</li>)}</ul>
            </details>
          )}
        </div>
      )}
    </div>
  );
}
