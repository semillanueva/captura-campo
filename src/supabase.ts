// Conexión única a Supabase para toda la app.
// db.schema = "fieldbook": las tablas y funciones (rpc) se buscan en ese esquema.
import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string;

if (!url || !key) {
  throw new Error("Faltan VITE_SUPABASE_URL o VITE_SUPABASE_PUBLISHABLE_KEY (revisa el archivo .env)");
}

export const supabase = createClient(url, key, {
  db: { schema: "fieldbook" },
  auth: { persistSession: true }, // la sesión queda guardada en el teléfono
});

// Datos del usuario que vienen de fieldbook.perfiles
export type Perfil = { user_id: string; nombre: string; es_admin: boolean; activo: boolean };
