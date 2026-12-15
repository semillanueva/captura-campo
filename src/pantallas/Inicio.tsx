// Pantalla de inicio: lista de estudios.
// Con señal pide la lista a Supabase; sin señal usa la última lista guardada.
// Los estudios ya descargados en el teléfono se marcan con "✓ en el teléfono".
import { useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { supabase, type Perfil } from "../supabase";
import { db } from "../local";
import BarraEstado from "./BarraEstado";

export type Estudio = { study_dbid: number; study_name: string; study_year: string | null; program_name: string | null; parcelas: number };

type Props = { perfil: Perfil; onSalir: () => void; onAbrir: (e: Estudio) => void };

export default function Inicio({ perfil, onSalir, onAbrir }: Props) {
  const [estudios, setEstudios] = useState<Estudio[]>(() => JSON.parse(localStorage.getItem("estudios") ?? "[]"));
  const [error, setError] = useState<string | null>(null);
  const [filtro, setFiltro] = useState("");

  // Ids de los estudios que ya están guardados en el teléfono (se actualiza solo)
  const descargados = useLiveQuery(() => db.estudios.toCollection().primaryKeys(), []) ?? [];

  useEffect(() => {
    if (!navigator.onLine) return;
    supabase.rpc("mis_estudios").then(({ data, error }) => {
      if (error) return setError(error.message);
      setEstudios(data ?? []);
      localStorage.setItem("estudios", JSON.stringify(data ?? []));
    });
  }, []);

  const visibles = estudios.filter((e) => e.study_name.toLowerCase().includes(filtro.toLowerCase()));

  return (
    <div className="pagina">
      <header className="barra">
        <span>Hola, {perfil.nombre}{perfil.es_admin ? " (admin)" : ""}</span>
        <button className="secundario" onClick={onSalir}>Salir</button>
      </header>
      <BarraEstado />
      <h2>Estudios</h2>
      <input placeholder="Buscar estudio…" value={filtro} onChange={(e) => setFiltro(e.target.value)} />
      {error && <p className="error">No se pudieron leer los estudios: {error}</p>}
      {!estudios.length && !error && <p>No hay estudios todavía{navigator.onLine ? "" : " (sin señal)"}.</p>}
      <ul className="lista">
        {visibles.map((e) => (
          <li key={e.study_dbid} className="tarjeta tocable" onClick={() => onAbrir(e)}>
            <strong>{e.study_name}</strong>
            <small>
              {e.study_year} · {e.program_name} · {e.parcelas} parcelas
              {descargados.includes(e.study_dbid) && " · ✓ en el teléfono"}
            </small>
          </li>
        ))}
      </ul>
    </div>
  );
}
