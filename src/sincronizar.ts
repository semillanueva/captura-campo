// Sincronización: descarga estudios al teléfono y sube las capturas pendientes.
// Las capturas siempre se guardan primero en el teléfono; esta parte las sube
// cuando hay señal (al guardar, al recuperar conexión y cada 30 segundos).
import { supabase } from "./supabase";
import { db, type EstudioDescargado } from "./local";

const BUCKET_FOTOS = "fotos-campo";

// Descarga (o actualiza) la copia local de un estudio. Necesita señal.
export async function descargarEstudio(study_dbid: number, study_name: string): Promise<EstudioDescargado> {
  const [parcelas, variables, valores] = await Promise.all([
    supabase.rpc("parcelas_de_estudio", { p_study_dbid: study_dbid }),
    supabase.rpc("variables_de_estudio", { p_study_dbid: study_dbid }),
    supabase.rpc("ultimos_valores", { p_study_dbid: study_dbid }),
  ]);
  const error = parcelas.error || variables.error || valores.error;
  if (error) throw new Error(error.message);

  const estudio: EstudioDescargado = {
    study_dbid,
    study_name,
    parcelas: parcelas.data ?? [],
    variables: variables.data ?? [],
    valores: valores.data ?? [],
    descargado_at: new Date().toISOString(),
  };
  await db.estudios.put(estudio); // put = guarda o reemplaza
  return estudio;
}

// Sube todo lo pendiente: datos, notas y fotos. Devuelve cuántos subió.
let subiendo = false;
export async function subirPendientes(): Promise<number> {
  if (subiendo || !navigator.onLine) return 0;
  subiendo = true;
  try {
    return (await subirCapturas()) + (await subirNotas()) + (await subirFotos());
  } finally {
    subiendo = false;
  }
}

// 23505 = ese id ya existe en Supabase (se subió antes y se cortó la señal): cuenta como subido
const yaExiste = (error: { code?: string } | null) => !error || error.code === "23505";

async function subirCapturas(): Promise<number> {
  let subidas = 0;
  const pendientes = await db.capturas.where("estado").equals("pendiente").toArray();
  // Se suben de 200 en 200 para no mandar paquetes enormes
  for (let i = 0; i < pendientes.length; i += 200) {
    const lote = pendientes.slice(i, i + 200);
    const filas = lote.map((c) => ({
      id: c.id,
      obs_unit_id: c.obs_unit_id,
      variable_name: c.variable_name,
      value: c.value,
      device_id: c.device_id,
      client_captured_at: c.client_captured_at,
    }));
    const { error } = await supabase.from("observaciones").insert(filas);
    if (!error) {
      await db.capturas.bulkUpdate(lote.map((c) => ({ key: c.id, changes: { estado: "subida" as const, error: null } })));
      subidas += lote.length;
      continue;
    }
    // Si el lote falla, se intenta una por una para no trabar las demás.
    for (const [j, fila] of filas.entries()) {
      const r = await supabase.from("observaciones").insert(fila);
      if (yaExiste(r.error)) {
        await db.capturas.update(lote[j].id, { estado: "subida", error: null });
        subidas++;
      } else {
        await db.capturas.update(lote[j].id, { error: r.error!.message });
      }
    }
  }
  return subidas;
}

async function subirNotas(): Promise<number> {
  let subidas = 0;
  for (const n of await db.notas.where("estado").equals("pendiente").toArray()) {
    const { error } = await supabase.from("notas").insert({
      id: n.id, obs_unit_id: n.obs_unit_id, texto: n.texto,
      device_id: n.device_id, client_captured_at: n.client_captured_at,
    });
    if (yaExiste(error)) {
      await db.notas.update(n.id, { estado: "subida", error: null });
      subidas++;
    } else {
      await db.notas.update(n.id, { error: error!.message });
    }
  }
  return subidas;
}

// Cada foto: (1) se sube la imagen a Storage, (2) se registra en fieldbook.fotos,
// (3) se borra la imagen del teléfono para no llenar la memoria.
async function subirFotos(): Promise<number> {
  let subidas = 0;
  for (const f of await db.fotos.where("estado").equals("pendiente").toArray()) {
    if (!f.imagen) continue;
    const ruta = `${f.study_dbid}/${f.obs_unit_id}/${f.id}.jpg`;
    const subida = await supabase.storage.from(BUCKET_FOTOS).upload(ruta, f.imagen, { contentType: "image/jpeg" });
    // Si la imagen ya estaba (intento anterior cortado), se sigue con el registro
    if (subida.error && !/exists|duplicate/i.test(subida.error.message)) {
      await db.fotos.update(f.id, { error: subida.error.message });
      continue;
    }
    const { error } = await supabase.from("fotos").insert({
      id: f.id, obs_unit_id: f.obs_unit_id, bucket: BUCKET_FOTOS, storage_path: ruta,
      ancho: f.ancho, alto: f.alto, tamano_bytes: f.tamano_bytes, variable_name: f.variable_name ?? null,
      device_id: f.device_id, client_captured_at: f.client_captured_at,
    });
    if (yaExiste(error)) {
      await db.fotos.update(f.id, { estado: "subida", imagen: null, error: null });
      subidas++;
    } else {
      await db.fotos.update(f.id, { error: error!.message });
    }
  }
  return subidas;
}

// Arranca la subida automática. Se llama una vez al abrir la app.
export function iniciarSubidaAutomatica() {
  window.addEventListener("online", () => void subirPendientes());
  setInterval(() => void subirPendientes(), 30_000);
  void subirPendientes();
}
