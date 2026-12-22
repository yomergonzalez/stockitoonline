import React from "react";
import ReactDOM from "react-dom/client";
import ScanDemo from "./ScanDemo";
import "../index.css";
import { startAutoUpdate } from "../autoUpdate";

// Prototipo del escáner de cajas. Página aparte (/demo/), sin enlace desde la app.
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ScanDemo />
  </React.StrictMode>
);

// Siempre la última versión al volver a la página (nunca a mitad de una lectura)
startAutoUpdate();
