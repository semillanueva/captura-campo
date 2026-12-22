// Una variable de FOTO dentro de la parcela (por ejemplo Foto_4_MZ).
// En lugar de una caja para escribir, muestra un botón de cámara.
// Cada foto queda guardada con el nombre de la variable, y así llega a BMS.
import { useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, deviceId, type Variable } from "../local";
import { comprimirFoto } from "../fotos";
import { subirPendientes } from "../sincronizar";

export default function FotoVariable({ study_dbid, obs_unit_id, variable }:
  { study_dbid: number; obs_unit_id: string; variable: Variable }) {
  // Fotos de ESTA parcela y ESTA variable tomadas en este teléfono
  const fotos = useLiveQuery(
    () => db.fotos.where("obs_unit_id").equals(obs_unit_id)
      .filter((f) => f.variable_name === variable.variable_name).toArray(),
    [obs_unit_id, variable.variable_name]) ?? [];
  const [procesando, setProcesando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => setError(null), [obs_unit_id]);

  async function agregarFoto(archivo: File | undefined) {
    if (!archivo) return;
    setProcesando(true);
    setError(null);
    try {
      const { imagen, ancho, alto } = await comprimirFoto(archivo);
      await db.fotos.add({
        id: crypto.randomUUID(), study_dbid, obs_unit_id, imagen, ancho, alto,
        tamano_bytes: imagen.size, variable_name: variable.variable_name, device_id: deviceId(),
        client_captured_at: new Date().toISOString(), estado: "pendiente",
      });
      void subirPendientes();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    setProcesando(false);
  }

  return (
    <div className="tarjeta campo">
      <div className="titulo">
        <strong>{variable.variable_name}</strong>
        <small>{fotos.length ? `${fotos.length} foto(s)` : "Sin foto"}</small>
      </div>
      <div className="miniaturas">
        {fotos.map((f) => <Miniatura key={f.id} imagen={f.imagen} subida={f.estado === "subida"} />)}
        <label className="boton-foto">
          {procesando ? "…" : "📷 Tomar foto"}
          <input type="file" accept="image/*" capture="environment" hidden disabled={procesando}
            onChange={(e) => { void agregarFoto(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
      </div>
      {error && <p className="error">{error}</p>}
    </div>
  );
}

// Muestra la foto mientras está en el teléfono; una vez subida, solo un ✓.
export function Miniatura({ imagen, subida }: { imagen: Blob | null; subida: boolean }) {
  const url = useMemo(() => (imagen ? URL.createObjectURL(imagen) : null), [imagen]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  if (!url) return <div className="miniatura subida">✓ subida</div>;
  return <img className="miniatura" src={url} alt="foto de la parcela" style={{ opacity: subida ? 1 : 0.7 }} />;
}
    
