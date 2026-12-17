//Modo sol (alto contraste). se guarda en el teléfono y se apliica poniendo
// la clase "sol" en <body>; estilos.css cambia los colores con esa clase.
import { useEffect, useState } from "react";

export function useModoSol(): [boolean, (v: boolean) => void] {
    const [sol, setSol] = useState(() => localStorage.getItem("modo_sol") === "1");
    useEffect(() => {
        document.body.classList.toggle("sol", sol);
        localStorage.setItem("modo_sol", sol ? "1" : "0");
    }, [sol]);
    return [sol, setSol];
}
