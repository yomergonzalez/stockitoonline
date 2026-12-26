// @ts-nocheck
import React from "react";
import ReactDOM from "react-dom/client";
import "../index.css";
import { Pagina } from "./Pagina";
import { deviceInfo } from "../telefono";

const root = document.getElementById("root");
// si aun así el icono instalado abriera /instalar/, pasa al inicio
if (root.dataset.page === "instalar" && deviceInfo().installed) location.replace("../");
else ReactDOM.createRoot(root).render(<React.StrictMode><Pagina page={root.dataset.page} /></React.StrictMode>);
