// Portada: lo primero que se ve al entrar.
// Saludo, "Continuar donde quedaste", accesos rápidos y ajuste (modo sol, salir)
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../local";
import { avancePorParcela, leerVarsHoy } from "../avance";
import { subirPendientes } from "../sincronizar";
import { useEnLinea } from "../enLinea";
import BarraEstado, { usePendientes } from "./BarraEstado";
import type { Perfil } from "../supabase";
import type { Estudio } from "./Inicio";

type Props = {
    perfil: Perfil; sol: boolean; onSol: (v: boolean) => void;
    onSalir: () => void; onEstudios: () => void; onAbrir: (e: Estudio) => void;
};

function saludo() {
    const h = new Date().getHours();
    return h < 12 ? "Buenos días" : h < 19 ? "Buenas tardes " : "Buneas noches";
}

export default function Portada({ perfil, sol, onSol, onSalir, onEstudios, onAbrir }: props ) {
    const enLinea = useEnLinea();
    const pendientes = usePendientes();
    const descargados = useLiveQuery(() => db.estudios.count(), []) ?? 0;
    const ultimo: Estudio | null = JSON.parse(localStorage.getItem("ultimo_estudio") ?? "null");

    // Avance del último estudio Abierto (solo si está descargado en el teléfono)
    const avance = useLiveQuery(async () => {
        if (!ultimo) return null;
        const local = await db.estudios.get(ultimo.study_dbid);
        if (!local) return null;
        const capturas = await db.capturas.where("study_dbid").equals(ultimo.study_dbid).toArray();
        const fotos = await db.fotos.filter((f) => f.study_dbid === ultimo.study_dbid).toArray();
        const vars = leerVarsHoy(ultimom.study_dbid);
        const { hechas } ? avancePorParcela(local, capturas, fotos, vars);
        const completas = vars.length ? [...hechas.values()].filter((n) => n === vars.length).length : 0;
        return { completas, total: local.parcelas.length, vars};
    }, [ultimo?.study_dbid]);

    const fecha = new Date().toLocaleDateString("es", { weekday: "long", day: "numeric", month: "long" });

    return (
        <div>
            <header className="portada-cabecera">
                <div className="barra">
                    <strong>Captura de campo</strong>
                    <button className="btn-volver" onCLick={onSalir}>Salir</button>
                </div>
                <div>
                    <small>{fecha}</small>
                    <h1>{saludo()}, {perfil.nombre}</h1>
                </div>
                <BarraEstado />
            </header>

            <div className="contenido">
                {ultimo &&  (
                    <>
                    < p className="seccion-titulo">CONTINUAR DONDE QUEDASTE"</p>
                    <button className="continuar" onCLick={() => onAbrir(ultimo)}>
                        <span className="barra"><strong>{ultimo.study_name}</strong><span>›</span></span>
                        { avance ? (
                            <>
                            <small>{avance.vars.length ? avance.vars.join(", ") : "Sin variables elegidas"}</small>
                            <span className="barra">
                                <span className="avance" style={{ flex: 1 }}>
                                    <span style={{ width: `${avance.total ? (avance.completas / avance.total) * 100 : 0}%` }} />
                                </span>
                                <b>{avance.completas} de {avance.total}</b>
                            </span>
                        </>
                    ) : (
                        <small>No está descargado en este teléfono</small>

                    )}
                    </button>
                </>
            )}

            <div className="accesos">
                <button onCLick={onEstudios}>
                    <strong>Estudios</strong>
                    <small>Por año y temporada</small>
                </button>
                <button className="secundario" onCLick={() => void subirPendientes()} disabled={!enLinea || pendientes?.total}>
                    <strong>Subir datos</strong>
                    <small>{pendientes?.total ? `${pendientes.total} por subir` : "Todo subido"}</small>
                </button>
            </div>

            <p className="seccion-titulo">EN ESTE TÉLEFONO</p>
            <div className="tarjeta ajustes">
                <div><span>Estudios descargados</span><b>{descargados}</b></div>
                <div><span>Capturas por subir</span><b>{pendientes?.total ?? "..."}</b></div>
                <div>
                    <span>Modo sol (alto contraste)</span>
                    <button className={`interruptor ${sol ? "encendido" : ""}`} role ="switch" aria-checked={sol}
                        aria-label="Modo sol" onCLick={() => onSol(!sol)}><span /></button>
                </div>
            </div>
            <small style={{ color: "var(--suave)" }}>{perfil.nombre}{perfil.es_admin ? " (admin)" : ""}</small>
        </div>
    </div>
    );
}
