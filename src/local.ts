// Base de datos LOCAL en el teléfono (IndexedDB, con la librería Dexie).
// Aquí vive todo lo necesario para trabajar sin señal:
//   - estudios:  copia descargada de cada estudio (parcelas, variables, últimos valores)
//   - capturas:  cada dato tomado en campo, con su estado de subida
//   - notas:     notas de texto por parcela
//   - fotos:     fotos por parcela (la imagen se borra del teléfono al subirse)
import Dexie, { type EntityTable } from "dexie";

export type Variable = {
  variable_name: string;
  data_type: string | null; // "Numeric", "Categorical", ...
  categories: { name: string; id: number }[] | null;
};

export type ParcelaInfo = {
  obs_unit_id: string;
  plot_no: number | null;
  plot_code: string | null;
  entry_no: number | null;
  entry_type: string | null;
  designation: string | null;
  fila: string | null;
  columna: string | null;
};

export type ValorServidor = { obs_unit_id: string; variable_name: string; value: string; client_captured_at: string | null };

export type EstudioDescargado = {
  study_dbid: number;
  study_name: string;
  parcelas: ParcelaInfo[];
  variables: Variable[];
  valores: ValorServidor[]; // lo que ya estaba en Supabase al descargar
  descargado_at: string;
};

export type Captura = {
  id: string; // uuid generado en el teléfono; el mismo id se usa en Supabase
  study_dbid: number;
  obs_unit_id: string;
  variable_name: string;
  value: string;
  device_id: string;
  client_captured_at: string;
  estado: "pendiente" | "subida";
  error?: string | null; // último error al intentar subir (si hubo)
};

export type Nota = {
  id: string;
  study_dbid: number;
  obs_unit_id: string;
  texto: string;
  device_id: string;
  client_captured_at: string;
  estado: "pendiente" | "subida";
  error?: string | null;
};

export type Foto = {
  id: string;
  study_dbid: number;
  obs_unit_id: string;
  imagen: Blob | null; // JPEG comprimido; null cuando ya se subió
  ancho: number;
  alto: number;
  tamano_bytes: number;
  variable_name?: string | null; // variable de foto elegida (null = foto general de la parcela)
  device_id: string;
  client_captured_at: string;
  estado: "pendiente" | "subida";
  error?: string | null;
};

export const db = new Dexie("captura-campo") as Dexie & {
  estudios: EntityTable<EstudioDescargado, "study_dbid">;
  capturas: EntityTable<Captura, "id">;
  notas: EntityTable<Nota, "id">;
  fotos: EntityTable<Foto, "id">;
};

// Versión 1 del esquema local. Los campos listados son los que se pueden buscar.
db.version(1).stores({
  estudios: "study_dbid",
  capturas: "id, study_dbid, estado, [study_dbid+obs_unit_id]",
});
// Versión 2: se agregan notas y fotos. Dexie actualiza el teléfono solo.
db.version(2).stores({
  notas: "id, estado, obs_unit_id",
  fotos: "id, estado, obs_unit_id",
});

// Identificador de este teléfono (se crea una sola vez y se queda guardado).
export function deviceId(): string {
  let id = localStorage.getItem("device_id");
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem("device_id", id);
  }
  return id;
}

export const esCategorica = (v: Variable) => !!v.categories?.length || /categ/i.test(v.data_type ?? "");
// Regla acordada con BMS: si el nombre lleva "foto" (sin importar mayúsculas), es variable de foto
export const esVariableFoto = (v: Variable) => /foto/i.test(v.variable_name);
export const esNumerica = (v: Variable) => /numer/i.test(v.data_type ?? "");
