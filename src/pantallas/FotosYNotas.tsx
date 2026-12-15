// Fotos y notas de una parcela.
// Se guardan en el teléfono al momento y se suben solas cuando hay señal.
// La lista muestra lo tomado en ESTE teléfono (lo de otros técnicos queda en Supabase).
import { useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, deviceId } from "../local";
import { comprimirFoto } from "../fotos";
import { subirPendientes } from "../sincronizar";

export default function FotosYNotas({ study_dbid, obs_unit_id }: { study_dbid: number; obs_unit_id: string }) {
  const fotos = useLiveQuery(() => db.fotos.where("obs_unit_id").equals(obs_unit_id).sortBy("client_captured_at"), [obs_unit_id]) ?? [];
  const notas = useLiveQuery(() => db.notas.where("obs_unit_id").equals(obs_unit_id).sortBy("client_captured_at"), [obs_unit_id]) ?? [];
  const [texto, setTexto] = useState("");
  const [procesando, setProcesando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { setTexto(""); setError(null); }, [obs_unit_id]);

  async function agregarFoto(archivo: File | undefined) {
    if (!archivo) return;
    setProcesando(true);
    setError(null);
    try {
      const { imagen, ancho, alto } = await comprimirFoto(archivo);
      await db.fotos.add({
        id: crypto.randomUUID(), study_dbid, obs_unit_id, imagen, ancho, alto,
        tamano_bytes: imagen.size, device_id: deviceId(),
        client_captured_at: new Date().toISOString(), estado: "pendiente",
      });
      void subirPendientes();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    setProcesando(false);
  }

  async function agregarNota() {
    if (!texto.trim()) return;
    await db.notas.add({
      id: crypto.randomUUID(), study_dbid, obs_unit_id, texto: texto.trim(),
      device_id: deviceId(), client_captured_at: new Date().toISOString(), estado: "pendiente",
    });
    setTexto("");
    void subirPendientes();
  }

  return (
    <div className="tarjeta campo">
      <strong>Fotos y notas</strong>

      <div className="miniaturas">
        {fotos.map((f) => <Miniatura key={f.id} imagen={f.imagen} subida={f.estado === "subida"} />)}
        <label className="boton-foto">
          {procesando ? "…" : "📷 Foto"}
          {/* capture="environment" abre directo la cámara trasera en Android */}
          <input type="file" accept="image/*" capture="environment" hidden disabled={procesando}
            onChange={(e) => { void agregarFoto(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
      </div>

      {notas.map((n) => (
        <p key={n.id} className="nota">
          {n.texto} <small>{new Date(n.client_captured_at).toLocaleTimeString()}{n.estado === "pendiente" ? " · por subir" : ""}</small>
        </p>
      ))}
      <textarea rows={2} placeholder="Escribe una nota…" value={texto} onChange={(e) => setTexto(e.target.value)} />
      <button className="secundario chico" disabled={!texto.trim()} onClick={() => void agregarNota()}>Agregar nota</button>
      {error && <p className="error">{error}</p>}
    </div>
  );
}

// Muestra la foto mientras está en el teléfono; una vez subida, solo un ✓.
function Miniatura({ imagen, subida }: { imagen: Blob | null; subida: boolean }) {
  const url = useMemo(() => (imagen ? URL.createObjectURL(imagen) : null), [imagen]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  if (!url) return <div className="miniatura subida">✓ subida</div>;
  return <img className="miniatura" src={url} alt="foto de la parcela" style={{ opacity: subida ? 1 : 0.7 }} />;
}
