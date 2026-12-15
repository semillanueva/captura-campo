// Calcula el valor vigente de cada parcela + variable, juntando:
//   - lo que ya estaba en Supabase cuando se descargó el estudio
//   - lo capturado en este teléfono (subido o pendiente)
// Gana el más reciente por client_captured_at, igual que en Supabase y en el envío a BMS.
import type { Captura, ValorServidor } from "./local";

export type ValorVigente = { value: string; at: number; pendiente: boolean }; // at = fecha en milisegundos

const ms = (fecha: string | null) => (fecha ? Date.parse(fecha) : 0);

export function valoresActuales(servidor: ValorServidor[], capturas: Captura[]): Map<string, ValorVigente> {
  const mapa = new Map<string, ValorVigente>();
  const poner = (clave: string, nuevo: ValorVigente) => {
    const actual = mapa.get(clave);
    if (!actual || nuevo.at >= actual.at) mapa.set(clave, nuevo);
  };
  for (const s of servidor) {
    poner(`${s.obs_unit_id}|${s.variable_name}`, { value: s.value, at: ms(s.client_captured_at), pendiente: false });
  }
  for (const c of capturas) {
    poner(`${c.obs_unit_id}|${c.variable_name}`, { value: c.value, at: ms(c.client_captured_at), pendiente: c.estado === "pendiente" });
  }
  return mapa;
}
