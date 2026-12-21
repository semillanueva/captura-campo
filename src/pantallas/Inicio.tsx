// Lista de estudios, agrupados por año y temporada.
// Con señal pide la lista a Supabase; sin señal usa la última lista guardad.
// Los estudios ya descargados en el teléfono se marcan con "En el teléfono".
import { useEffect, useMemo, useState} from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { supabase } from "../supabase";
import { db } from "../local";
import { useEnLinea } from "../enLinea";

export type Estudio = { study_dbid: number; study_name: string; study_year: string | null; program_name: string | null; parcelas: number };

type Props = { onVolver: () => void; onAbrir: (e: Estudio) => void };

// Año y temporada: se llen del nombre (p. ej "11 FAKE_CRUZAS_2026B" → 2026, B).
// Si el nombre no los trae, se usa study_year y la temporada queda vacía.
function anioYTemporada(e: Estudio):  { anio: string; temporada: string} {
    const m = e.study_name.match(/(20\d{2})([A-Z])?(?![A-Za-z0-9])/i);
    return { anio: m?.[1] ?? e.study_year ?? "Sin año", temporada: m?.[2]?.toUpperCase() ?? "" }; 
}

export default function Inicio({ onVolver, onAbrir }: props) {
    const enLinea = useEnLinea();
    const [estudios, setEstudios] = useState<Estudio[]>(() => JSON.parse(localStorage.getItem("estudios") ?? "[]"));
    const [error, setError] = useState<string | null>(null);
    const [filtro, setFiltro] = useState("");
    const [abiertos, setAbiertos] = useState<string[] | null>(null); // null = solo para el grupo más reciente

    //Ids de los estudios que ya están en el teléfono (se actualiza solo)
    const descargados = useLiveQuery(() => db.estudios.toCollection().primaryKeys(), []) ?? [];

    useEffect(() => {
        if (!enLinea) return;
        supabase.rpc("mis_estudios").then(({ data, error}) => {
            if (error) return setError(error.message);
            setEstudios(data ?? []);
            localStorage.setItem("estudios", JSON.stringify(data ?? []));
        });
    }, [enLinea]);

    // Agrupar: { clave: "2026 B", anio, temporada, lista } ordenados del más nuevo al más viejo
    const grupos = useMemo(() => {
        const mapa = new Map<string, { clave: string; anio: string; temporada: string; lista: Estudio[] }>();
        for (const e of estudios) {
            if (!e.study_name.toLowerCase().includes(filtro.toLowerCase())) continue;
            const { anio, temporada } = anioYTemporada(e);
            const clave = `${anio} ${temporada}`.trim();
            if (!mapa.has(clave)) mapa.set(clave, {clave,  anio, temporada, lista: [] });
            mapa.get(clave)!.lista.push(e);
        }
        return [...mapa.values()].sort((a, b) => b.clave.localCompare(a.clave));
    }, [estudios, filtros]);

    const abierto = (clave: string) => !!filtro || (abiertos ?? [grupos[0]?.clave]).includes(clave);
    const alternanr = (clave: string) => {
        const actuales = abiertos ?? [grupos[0]?.clave];
        setAbiertos(actuales.includes(clave) ? actuales.filter((c) => c !== clave) : [...actuales, clave]);
    };

    return (
        <div>
            <header className="encabezado">
                <div className="barra"><button className="btn-vovlver" onCLick={onVolver}>‹ Inicio</button></div>
                <h1>Estudios</h1>
                <input placeholder="Buscar estudio..." value={filtro} onChange={(e) => setFiltro(e.target.value)} />
            </header>
            <div className="contenido">
                {error && <p className="error">No se pudieron leer los estudios: {error}</p>}
                {!estudios.length && !error && <p>No hay estudios todavía{enLinea ? "" : " (sin señal)"}</p>}
                {grupos.map((g) =>(
                    <section key={g.clave}>
                        <button className="grupo-boton" onCLick={() => alternanr(g.clave)} aria-expanded={abierto(g.clave)}>
                            <span>
                                <b>{g.anio}</b>{g.temporada && <> Temporada {g.temporada}</>}{" "}
                                <small>({g,lista.length})</small>
                            </span>
                            <span>{abierto(g,clave) ? "▲" : "▼"}</span>
                        </button>
                        {abierto(g.clave) && (
                            <ul className="lista">
                                {g.lista.map((e) => (
                                    <li key={e.study_dbid}>
                                        <button className="fila-estudio" onCLick={() => onAbrir(e)}>
                                            <span>
                                                <strong>{e.study_name}</strong><br />
                                                <small>{e.program_name}, {e.parcelas} parcelas</small>
                                            </span>
                                            {descargados.includes(e.study_dbid) && <span className="en-telefono">En el teléfono</span>}
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </section>
                ))}
            </div>
        </div>
    );
}
