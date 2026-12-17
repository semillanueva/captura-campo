// Avance de captura: cuántas variables de hoy tiene cada parcela.
// Lo usan la lista de parcelas (Estudio) y el botón "Continuar" de la Portada.
import type { Captura, EstudioDescargado, Foto } from "./local";
import { valoresActuales } from "./valores";

// Variables de hoy guardadas en el teléfono para un estudio
export const leerVarsHoy = (id: number): string[] => JSON.parse(localStorage.getItem(`vars_hoy_${id}`) ?? "[]");

// Devuelve, por obs_unit_id, cuantas variables de hoy ya tienen dato (o foto)
export function avancePorParcela(estudio: EstudioDescargado, capturas: Captura[], fotos: Foto[], varsHoy: string[]) {
    const valores = valoresActuales(estudio.valores, capturas);
    const conFoto = new Set(fotos.filter((f) => f.variable_name).map((f) => `${f.obs_unit_id}|${f.variable_name}`));
    const hechas = new Map<string, number>();
    for (const p of estudio.parcelas) {
        const n = varsHoy.filter((v) => valores.has(`${p.obs_unit_id}|${v}`) || conFoto.has(`${p.obs_unit_id}|${v}`)).length;
        hechas.set(p.obs_unit_id, n);
    }
    return { valores, hechas };
}
